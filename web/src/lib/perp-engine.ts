export type Side = "LONG" | "SHORT";
export type LeverageOption = 2 | 5 | 10 | 20;

export const STARTING_BALANCE = 10_000;
export const TAKER_FEE_RATE = 0.0005; // 0.05%
export const MAINTENANCE_MARGIN_RATIO = 0.015; // 1.5% buffer before liquidation

export interface OpenPosition {
  id: string;
  side: Side;
  entryPrice: number;
  entryTime: number;
  margin: number; // USD allocated
  leverage: LeverageOption;
  notional: number; // margin * leverage
  liquidationPrice: number;
}

export interface ClosedTrade {
  id: string;
  side: Side;
  entryPrice: number;
  exitPrice: number;
  entryTime: number;
  exitTime: number;
  margin: number;
  leverage: LeverageOption;
  realizedPnl: number;
  roePercent: number;
  liquidated: boolean;
}

export interface TraderState {
  balance: number; // free cash balance
  position: OpenPosition | null;
  trades: ClosedTrade[];
  peakEquity: number;
  maxDrawdownPercent: number;
  liquidations: number;
}

export function createInitialTraderState(): TraderState {
  return {
    balance: STARTING_BALANCE,
    position: null,
    trades: [],
    peakEquity: STARTING_BALANCE,
    maxDrawdownPercent: 0,
    liquidations: 0,
  };
}

export function computeLiquidationPrice(
  side: Side,
  entryPrice: number,
  leverage: LeverageOption
): number {
  // Position gets liquidated when loss approaches ~90% of margin (accounting for maintenance buffer)
  const moveFraction = Math.max(0.01, (1 - MAINTENANCE_MARGIN_RATIO * leverage) / leverage);
  if (side === "LONG") {
    return entryPrice * (1 - moveFraction);
  }
  return entryPrice * (1 + moveFraction);
}

export function computeUnrealizedPnl(
  position: OpenPosition | null,
  markPrice: number
): number {
  if (!position || markPrice <= 0) return 0;
  const priceDelta =
    position.side === "LONG"
      ? (markPrice - position.entryPrice) / position.entryPrice
      : (position.entryPrice - markPrice) / position.entryPrice;
  return position.notional * priceDelta;
}

export function computeEquity(state: TraderState, markPrice: number): number {
  if (!state.position) return state.balance;
  const unrealized = computeUnrealizedPnl(state.position, markPrice);
  return Math.max(0, state.balance + state.position.margin + unrealized);
}

export function openPosition(
  state: TraderState,
  side: Side,
  markPrice: number,
  leverage: LeverageOption,
  sizeFraction: number, // 0.25 | 0.5 | 1
  now = Date.now()
): TraderState {
  if (state.position || state.balance < 10) return state;

  const grossMargin = state.balance * Math.min(1, Math.max(0.1, sizeFraction));
  const notional = grossMargin * leverage;
  const fee = notional * TAKER_FEE_RATE;
  const netMargin = Math.max(1, grossMargin - fee);

  const pos: OpenPosition = {
    id: `pos-${now}-${Math.random().toString(36).slice(2, 6)}`,
    side,
    entryPrice: markPrice,
    entryTime: now,
    margin: netMargin,
    leverage,
    notional: netMargin * leverage,
    liquidationPrice: computeLiquidationPrice(side, markPrice, leverage),
  };

  return {
    ...state,
    balance: Math.max(0, state.balance - grossMargin),
    position: pos,
  };
}

export function closePosition(
  state: TraderState,
  markPrice: number,
  liquidated = false,
  now = Date.now()
): TraderState {
  if (!state.position) return state;

  const pos = state.position;
  const rawPnl = liquidated ? -pos.margin : computeUnrealizedPnl(pos, markPrice);
  const closeFee = liquidated ? 0 : pos.notional * TAKER_FEE_RATE;
  const realizedPnl = Math.max(-pos.margin, rawPnl - closeFee);
  const returnedCash = Math.max(0, pos.margin + realizedPnl);

  const trade: ClosedTrade = {
    id: pos.id,
    side: pos.side,
    entryPrice: pos.entryPrice,
    exitPrice: markPrice,
    entryTime: pos.entryTime,
    exitTime: now,
    margin: pos.margin,
    leverage: pos.leverage,
    realizedPnl,
    roePercent: pos.margin > 0 ? (realizedPnl / pos.margin) * 100 : 0,
    liquidated,
  };

  const nextBalance = state.balance + returnedCash;
  const nextPeak = Math.max(state.peakEquity, nextBalance);
  const dd = nextPeak > 0 ? ((nextPeak - nextBalance) / nextPeak) * 100 : 0;

  return {
    balance: nextBalance,
    position: null,
    trades: [trade, ...state.trades],
    peakEquity: nextPeak,
    maxDrawdownPercent: Math.max(state.maxDrawdownPercent, dd),
    liquidations: state.liquidations + (liquidated ? 1 : 0),
  };
}

export function tickTraderState(
  state: TraderState,
  markPrice: number,
  now = Date.now()
): TraderState {
  let next = state;

  // Check liquidation
  if (next.position) {
    const isLiq =
      (next.position.side === "LONG" && markPrice <= next.position.liquidationPrice) ||
      (next.position.side === "SHORT" && markPrice >= next.position.liquidationPrice);
    if (isLiq) {
      next = closePosition(next, markPrice, true, now);
    }
  }

  // Update peak equity and max drawdown
  const equity = computeEquity(next, markPrice);
  const peakEquity = Math.max(next.peakEquity, equity);
  const currentDd = peakEquity > 0 ? ((peakEquity - equity) / peakEquity) * 100 : 0;

  if (
    peakEquity !== next.peakEquity ||
    currentDd > next.maxDrawdownPercent
  ) {
    return {
      ...next,
      peakEquity,
      maxDrawdownPercent: Math.max(next.maxDrawdownPercent, currentDd),
    };
  }
  return next;
}

export interface ArenaScoreBreakdown {
  netPnlUsd: number;
  netPnlPercent: number;
  maxDrawdownPercent: number;
  survivalBonus: number;
  liquidationPenalty: number;
  totalScore: number;
}

/**
 * PRD Risk-Adjusted Scoring Formula:
 * Arena Score = (Net PnL % * 100) - (Max Drawdown % * 50) + Survival Bonus - Liquidation Penalty
 */
export function computeArenaScore(
  state: TraderState,
  markPrice: number
): ArenaScoreBreakdown {
  const equity = computeEquity(state, markPrice);
  const netPnlUsd = equity - STARTING_BALANCE;
  const netPnlPercent = (netPnlUsd / STARTING_BALANCE) * 100;
  const survivalBonus = state.liquidations === 0 ? 25 : 0;
  const liquidationPenalty = state.liquidations * 75;
  const totalScore = Math.round(
    netPnlPercent * 100 - state.maxDrawdownPercent * 50 + survivalBonus - liquidationPenalty
  );

  return {
    netPnlUsd,
    netPnlPercent,
    maxDrawdownPercent: state.maxDrawdownPercent,
    survivalBonus,
    liquidationPenalty,
    totalScore,
  };
}

export interface RankTier {
  name: string;
  minXp: number;
  nextXp: number | null;
  color: string;
}

export const RANK_TIERS: RankTier[] = [
  { name: "Rookie", minXp: 0, nextXp: 500, color: "#94A3B8" },
  { name: "Scout", minXp: 500, nextXp: 1500, color: "#38BDF8" },
  { name: "Analyst", minXp: 1500, nextXp: 3500, color: "#34D399" },
  { name: "Strategist", minXp: 3500, nextXp: 7000, color: "#A78BFA" },
  { name: "Veteran", minXp: 7000, nextXp: 12000, color: "#FBBF24" },
  { name: "Elite", minXp: 12000, nextXp: 20000, color: "#FB7185" },
  { name: "Grandmaster", minXp: 20000, nextXp: null, color: "#F59E0B" },
];

export function getRankForXp(xp: number): RankTier {
  let current = RANK_TIERS[0];
  for (const tier of RANK_TIERS) {
    if (xp >= tier.minXp) current = tier;
  }
  return current;
}

/**
 * Lightweight AI Ghost Trader that reacts to short-term momentum on the same live Pyth stream
 * so solo players and judges always get a competitive 1v1 match.
 */
export function stepGhostOpponent(
  state: TraderState,
  recentPrices: number[],
  now = Date.now()
): TraderState {
  if (recentPrices.length < 6) return state;
  const markPrice = recentPrices[recentPrices.length - 1];
  let next = tickTraderState(state, markPrice, now);

  const prevPrice = recentPrices[recentPrices.length - 6];
  const momentum = (markPrice - prevPrice) / prevPrice;

  if (next.position) {
    const unrealized = computeUnrealizedPnl(next.position, markPrice);
    const roe = unrealized / next.position.margin;
    const heldMs = now - next.position.entryTime;
    // Take profit at +6% ROE, stop loss at -5% ROE, or rotate after 22s
    if (roe >= 0.06 || roe <= -0.05 || (heldMs > 22_000 && Math.random() < 0.25)) {
      next = closePosition(next, markPrice, false, now);
    }
  } else if (Math.random() < 0.14 && next.balance > 250) {
    const side: Side = momentum >= 0 ? "LONG" : "SHORT";
    const leverage: LeverageOption = Math.abs(momentum) > 0.0005 ? 10 : 5;
    next = openPosition(next, side, markPrice, leverage, 0.5, now);
  }

  return next;
}

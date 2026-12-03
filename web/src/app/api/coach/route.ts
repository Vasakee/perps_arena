import { NextResponse } from "next/server";
import type { ClosedTrade, ArenaScoreBreakdown } from "@/lib/perp-engine";

interface CoachRequestBody {
  symbol: string;
  trades: ClosedTrade[];
  score: ArenaScoreBreakdown;
  opponentScore: number;
  won: boolean;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as CoachRequestBody;
    const { symbol, trades, score, opponentScore, won } = body;

    const totalTrades = trades.length;
    const wins = trades.filter((t) => t.realizedPnl > 0).length;
    const winRate = totalTrades > 0 ? Math.round((wins / totalTrades) * 100) : 0;
    const avgLev =
      totalTrades > 0
        ? (
            trades.reduce((acc, t) => acc + t.leverage, 0) / totalTrades
          ).toFixed(1)
        : "0";
    const liqCount = trades.filter((t) => t.liquidated).length;
    const bestTrade = trades.reduce<ClosedTrade | null>(
      (best, t) => (!best || t.realizedPnl > best.realizedPnl ? t : best),
      null
    );
    const worstTrade = trades.reduce<ClosedTrade | null>(
      (worst, t) => (!worst || t.realizedPnl < worst.realizedPnl ? t : worst),
      null
    );

    // Deterministic educational execution critique (zero external key dependency, instant response)
    const insights: string[] = [];

    if (totalTrades === 0) {
      insights.push(
        `You stayed flat on ${symbol} for the entire match. Preserving capital earns the +25 Survival Bonus, but taking selective 2x–5x entries on momentum shifts is needed to outscore active opponents.`
      );
    } else {
      insights.push(
        `You executed ${totalTrades} trade${totalTrades === 1 ? "" : "s"} on ${symbol} with a ${winRate}% win rate and ${avgLev}x average leverage, finishing with an Arena Score of ${score.totalScore} vs. opponent's ${opponentScore}.`
      );
    }

    if (liqCount > 0) {
      insights.push(
        `Risk Alert: You suffered ${liqCount} liquidation${liqCount > 1 ? "s" : ""} (-${score.liquidationPenalty} pts). Dropping leverage from 20x to 5x–10x widens your liquidation buffer dramatically during short-term volatility spikes.`
      );
    } else if (score.maxDrawdownPercent > 8) {
      insights.push(
        `Drawdown Control: Your max drawdown hit ${score.maxDrawdownPercent.toFixed(1)}%, costing ${Math.round(score.maxDrawdownPercent * 50)} risk points. Cutting losing positions earlier protects both margin and your Risk-Adjusted Score.`
      );
    } else {
      insights.push(
        `Strong Risk Discipline: Zero liquidations (+25 Survival Bonus) and a controlled ${score.maxDrawdownPercent.toFixed(1)}% max drawdown.`
      );
    }

    if (bestTrade && bestTrade.realizedPnl > 0) {
      insights.push(
        `Best Execution: ${bestTrade.side} ${bestTrade.leverage}x captured +$${bestTrade.realizedPnl.toFixed(2)} (+${bestTrade.roePercent.toFixed(1)}% ROE).`
      );
    }

    if (worstTrade && worstTrade.realizedPnl < 0) {
      insights.push(
        `Biggest Leak: ${worstTrade.side} ${worstTrade.leverage}x lost -$${Math.abs(worstTrade.realizedPnl).toFixed(2)} (${worstTrade.roePercent.toFixed(1)}% ROE). Consider scaling in with 25–50% size until trend confirms.`
      );
    }

    const grade =
      liqCount > 0
        ? "C"
        : won && score.maxDrawdownPercent < 5
          ? "S"
          : won
            ? "A"
            : score.netPnlPercent >= 0
              ? "B+"
              : "B-";

    return NextResponse.json({
      grade,
      headline: won
        ? "Victory — Disciplined Arena Execution"
        : "Match Complete — Review Your Risk Profile",
      summary: insights,
      metrics: {
        totalTrades,
        winRate,
        avgLeverage: avgLev,
        liquidations: liqCount,
      },
      disclaimer:
        "Educational match analysis based on simulated Arena mechanics. Not financial advice.",
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to analyze match" },
      { status: 400 }
    );
  }
}

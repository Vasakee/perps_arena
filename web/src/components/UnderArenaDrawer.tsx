"use client";

import React, { useState } from "react";
import {
  Activity,
  Bot,
  ExternalLink,
  Flame,
  RefreshCw,
  ShieldCheck,
  Swords,
  Trophy,
  UserPlus,
  Users,
} from "lucide-react";
import { LiveMarketTelemetry, MARKETS, MarketSymbol } from "@/lib/pyth";
import { ClosedTrade } from "@/lib/perp-engine";
import {
  OnChainMatch,
  PERPS_ARENA_PROGRAM_ID,
  explorerAddressUrl,
  explorerTxUrl,
  shortenAddress,
} from "@/lib/solana";

export interface CoachReport {
  grade: string;
  headline: string;
  summary: string[];
  metrics: {
    totalTrades: number;
    winRate: number;
    avgLeverage: string;
    liquidations: number;
  };
  disclaimer: string;
}

export interface LeaderboardEntry {
  rank: number;
  pda: string;
  handle: string;
  wallet: string;
  tier: string;
  elo: number;
  xp: number;
  wins: number;
  losses: number;
  winRate: number;
  streak: number;
  lastTx?: string;
}

interface UnderArenaDrawerProps {
  activeSymbol: MarketSymbol;
  liveMarkets: Partial<Record<MarketSymbol, LiveMarketTelemetry>>;
  onSelectSymbol: (s: MarketSymbol) => void;
  playerName: string;
  opponentName: string;
  playerScore: number;
  opponentScore: number;
  trades: ClosedTrade[];
  coachReport: CoachReport | null;
  coachLoading: boolean;
  onRequestCoach: () => void;
  leaderboard: LeaderboardEntry[];
  leaderboardLoading: boolean;
  onRefreshLeaderboard: () => void;
  onRegisterProfile: (username: string) => void;
  defaultHandle?: string;
  registerBusy: boolean;
  hasOnChainProfile: boolean;
  walletConnected: boolean;
  onPlaceSpectatorPick: (side: "PLAYER" | "OPPONENT", amountSol: number) => void;
  spectatorPool: {
    playerSol: number;
    opponentSol: number;
    userPick: "PLAYER" | "OPPONENT" | null;
    userAmount: number;
    txSig?: string | null;
  };
  spectatorBusy?: boolean;
  onChainMatchActive?: boolean;
  onChainMatchSettled?: boolean;
  onClaimSpectatorWinnings: () => void;
  claimBusy?: boolean;
  claimTxSig?: string | null;
  txError?: string | null;
  onChainMatches: OnChainMatch[];
  matchesLoading: boolean;
  onRefreshMatches: () => void;
  onJoinLobbyMatch: (match: OnChainMatch) => void;
  onSpectateLobbyMatch: (match: OnChainMatch) => void;
  onSettleLobbyMatch: (match: OnChainMatch) => void;
  onCancelLobbyMatch: (match: OnChainMatch) => void;
  connectedWallet: string | null;
  settleBusy?: boolean;
}

type DrawerTab = "lobby" | "leaderboard" | "pulse" | "spectator" | "coach";

function formatCompactUsd(val: number): string {
  if (!Number.isFinite(val) || val <= 0) return "$0";
  if (val >= 1_000_000_000) return `$${(val / 1_000_000_000).toFixed(2)}B`;
  if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(1)}M`;
  if (val >= 1_000) return `$${(val / 1_000).toFixed(1)}K`;
  return `$${val.toFixed(0)}`;
}

export function UnderArenaDrawer({
  activeSymbol,
  liveMarkets,
  onSelectSymbol,
  playerName,
  opponentName,
  playerScore,
  opponentScore,
  trades,
  coachReport,
  coachLoading,
  onRequestCoach,
  leaderboard,
  leaderboardLoading,
  onRefreshLeaderboard,
  onRegisterProfile,
  defaultHandle = "",
  registerBusy,
  hasOnChainProfile,
  walletConnected,
  onPlaceSpectatorPick,
  spectatorPool,
  spectatorBusy = false,
  onChainMatchActive = false,
  onChainMatchSettled = false,
  onClaimSpectatorWinnings,
  claimBusy = false,
  claimTxSig = null,
  txError = null,
  onChainMatches,
  matchesLoading,
  onRefreshMatches,
  onJoinLobbyMatch,
  onSpectateLobbyMatch,
  onSettleLobbyMatch,
  onCancelLobbyMatch,
  connectedWallet,
  settleBusy = false,
}: UnderArenaDrawerProps) {
  const [tab, setTab] = useState<DrawerTab>("lobby");
  const [betAmount, setBetAmount] = useState<number>(0.1);
  const [newUsername, setNewUsername] = useState<string>(defaultHandle);

  React.useEffect(() => {
    if (defaultHandle && !newUsername) {
      setNewUsername(defaultHandle);
    }
  }, [defaultHandle, newUsername]);

  const totalPool = spectatorPool.playerSol + spectatorPool.opponentSol;
  const playerPct =
    totalPool > 0 ? Math.round((spectatorPool.playerSol / totalPool) * 100) : 50;
  const opponentPct = totalPool > 0 ? 100 - playerPct : 50;
  const playerMult =
    spectatorPool.playerSol > 0
      ? (totalPool / spectatorPool.playerSol).toFixed(2)
      : "—";
  const opponentMult =
    spectatorPool.opponentSol > 0
      ? (totalPool / spectatorPool.opponentSol).toFixed(2)
      : "—";

  const tabs: {
    id: DrawerTab;
    label: string;
    icon: React.ReactNode;
    badge?: string;
  }[] = [
    {
      id: "lobby",
      label: "Live Devnet Lobby",
      icon: <Swords className="h-4 w-4" />,
      badge: `${onChainMatches.length}`,
    },
    {
      id: "leaderboard",
      label: "On-Chain Leaderboard",
      icon: <Trophy className="h-4 w-4" />,
      badge: `${leaderboard.length}`,
    },
    {
      id: "pulse",
      label: "Live Perps Pulse",
      icon: <Activity className="h-4 w-4" />,
      badge: "REAL DATA",
    },
    {
      id: "spectator",
      label: "Spectator Predictions",
      icon: <Users className="h-4 w-4" />,
      badge: `${totalPool.toFixed(2)} SOL`,
    },
    {
      id: "coach",
      label: "AI Match Coach",
      icon: <Bot className="h-4 w-4" />,
      badge: coachReport ? `Grade ${coachReport.grade}` : undefined,
    },
  ];

  return (
    <section className="mt-6 rounded-2xl border border-white/10 bg-[#111318] overflow-hidden">
      {/* Drawer Header / Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3 py-2.5 sm:px-4 sm:py-3 bg-[#0D0F14]">
        <div className="flex w-full sm:w-auto items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? "bg-white text-[#090A0D]"
                    : "text-slate-400 hover:bg-white/5 hover:text-white"
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
                {t.badge && (
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                      active
                        ? "bg-black/15 text-[#090A0D]"
                        : "bg-white/10 text-emerald-400"
                    }`}
                  >
                    {t.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <a
          href={explorerAddressUrl(PERPS_ARENA_PROGRAM_ID.toBase58(), "devnet")}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-400 hover:text-emerald-400 transition-colors"
        >
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
          <span>Program: {shortenAddress(PERPS_ARENA_PROGRAM_ID.toBase58())}</span>
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>

      {/* Tab Body */}
      <div className="p-5">
        {txError && (
          <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            <strong className="text-rose-300">Transaction Notice:</strong>{" "}
            {txError}
          </div>
        )}

        {tab === "lobby" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0B0D12] p-4">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Live Solana Devnet Match Escrows
                </h3>
                <p className="text-xs text-slate-400">
                  Real <code className="text-slate-200">MatchEscrow</code> PDAs
                  on Solana Devnet. Join an open 1v1 duel, spectate &amp; bet on
                  an active match, or settle completed rounds on-chain.
                </p>
              </div>
              <button
                onClick={onRefreshMatches}
                disabled={matchesLoading}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 text-xs font-semibold text-slate-200 hover:bg-white/10 cursor-pointer"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${matchesLoading ? "animate-spin" : ""}`}
                />
                Refresh Lobby
              </button>
            </div>

            {onChainMatches.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/15 bg-[#0B0D12] p-8 text-center">
                <Swords className="mx-auto h-7 w-7 text-emerald-400 mb-2" />
                <div className="text-sm font-bold text-white">
                  No On-Chain Matches Created Yet
                </div>
                <p className="mt-1 text-xs text-slate-400 max-w-md mx-auto">
                  Switch to <strong className="text-white">Staked (0.05 SOL)</strong>{" "}
                  above and click{" "}
                  <strong className="text-emerald-400">Stake 0.05 SOL &amp; Play</strong>{" "}
                  to open the first real on-chain Arena duel on Solana Devnet.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left font-mono text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-slate-400">
                      <th className="py-2 pr-4">Match</th>
                      <th className="py-2 pr-4">Asset</th>
                      <th className="py-2 pr-4">Stake</th>
                      <th className="py-2 pr-4">Players</th>
                      <th className="py-2 pr-4">Status</th>
                      <th className="py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {onChainMatches.map((m) => {
                      const isPlayerA =
                        connectedWallet !== null && connectedWallet === m.playerA;
                      const isAuthority =
                        connectedWallet !== null &&
                        connectedWallet === m.authority;
                      return (
                        <tr key={m.pda} className="hover:bg-white/[0.02]">
                          <td className="py-2.5 pr-4">
                            <a
                              href={explorerAddressUrl(m.pda, "devnet")}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 font-bold text-white hover:text-emerald-400"
                            >
                              #{m.matchId.toString().slice(-6)}
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          </td>
                          <td className="py-2.5 pr-4 font-bold text-slate-200">
                            {m.assetSymbol}
                          </td>
                          <td className="py-2.5 pr-4 text-amber-300">
                            {m.stakeSol.toFixed(2)} SOL
                          </td>
                          <td className="py-2.5 pr-4 text-[11px] text-slate-300">
                            <div>A: {shortenAddress(m.playerA)}</div>
                            <div className="text-slate-500">
                              B:{" "}
                              {m.status === "Open"
                                ? "Waiting..."
                                : shortenAddress(m.playerB)}
                            </div>
                          </td>
                          <td className="py-2.5 pr-4">
                            <span
                              className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                                m.status === "Open"
                                  ? "bg-amber-400/15 text-amber-300"
                                  : m.status === "Active"
                                    ? "bg-emerald-500/15 text-emerald-300"
                                    : "bg-white/10 text-slate-300"
                              }`}
                            >
                              {m.status}
                            </span>
                          </td>
                          <td className="py-2.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {m.status === "Open" && !isPlayerA && (
                                <button
                                  onClick={() => onJoinLobbyMatch(m)}
                                  className="rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-[#090A0D] hover:bg-emerald-400 cursor-pointer"
                                >
                                  Join ({m.stakeSol} SOL)
                                </button>
                              )}
                              {m.status === "Open" && isPlayerA && (
                                <button
                                  disabled={settleBusy}
                                  onClick={() => onCancelLobbyMatch(m)}
                                  className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-[11px] font-bold text-rose-300 hover:bg-rose-500/25 disabled:opacity-50 cursor-pointer"
                                >
                                  Cancel &amp; Refund
                                </button>
                              )}
                              {(m.status === "Open" ||
                                m.status === "Active") && (
                                <button
                                  onClick={() => {
                                    onSpectateLobbyMatch(m);
                                    setTab("spectator");
                                  }}
                                  className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-white/10 cursor-pointer"
                                >
                                  Bet
                                </button>
                              )}
                              {m.status === "Active" && isAuthority && (
                                <button
                                  disabled={settleBusy}
                                  onClick={() => onSettleLobbyMatch(m)}
                                  className="rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-[#090A0D] hover:bg-amber-300 disabled:opacity-50 cursor-pointer"
                                >
                                  {settleBusy ? "Settling..." : "Settle"}
                                </button>
                              )}
                              {m.status === "Settled" && m.winner && (
                                <div className="inline-flex items-center gap-2">
                                  <span className="text-[11px] text-emerald-400">
                                    Won by {shortenAddress(m.winner)}
                                  </span>
                                  <button
                                    onClick={() => {
                                      onSpectateLobbyMatch(m);
                                      setTab("spectator");
                                    }}
                                    className="rounded-lg border border-amber-400/40 bg-amber-400/15 px-2.5 py-1 text-[11px] font-bold text-amber-300 hover:bg-amber-400/25 cursor-pointer"
                                  >
                                    Claim
                                  </button>
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
        {tab === "leaderboard" && (
          <div className="space-y-4">
            {/* On-Chain Profile Registration Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0B0D12] p-4">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Live Solana Devnet Leaderboard (100% On-Chain PDAs)
                </h3>
                <p className="text-xs text-slate-400">
                  Every row below is decoded live from{" "}
                  <code className="text-slate-200">PlayerProfile</code> accounts
                  on Solana Devnet — zero placeholders.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {walletConnected && !hasOnChainProfile && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (newUsername.trim()) {
                        onRegisterProfile(newUsername.trim());
                      }
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="text"
                      maxLength={24}
                      placeholder="Choose handle..."
                      value={newUsername}
                      onChange={(e) => setNewUsername(e.target.value)}
                      className="h-9 rounded-lg border border-white/15 bg-[#111318] px-3 font-mono text-xs text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={registerBusy || !newUsername.trim()}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 text-xs font-bold text-[#090A0D] hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      {registerBusy ? "Minting PDA..." : "Register On-Chain"}
                    </button>
                  </form>
                )}

                <button
                  onClick={onRefreshLeaderboard}
                  disabled={leaderboardLoading}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 text-xs font-semibold text-slate-200 hover:bg-white/10 cursor-pointer"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${leaderboardLoading ? "animate-spin" : ""}`}
                  />
                  Refresh
                </button>
              </div>
            </div>

            {leaderboard.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/15 bg-[#0B0D12] p-8 text-center">
                <Trophy className="mx-auto h-7 w-7 text-amber-400 mb-2" />
                <div className="text-sm font-bold text-white">
                  No On-Chain Profiles Registered Yet
                </div>
                <p className="mt-1 text-xs text-slate-400 max-w-md mx-auto">
                  Connect Solflare or Phantom (Devnet) and register your player
                  handle above to become the #1 Founding Player stored on our
                  deployed Solana Anchor program.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left font-mono text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-slate-400">
                      <th className="py-2 pr-4">Rank</th>
                      <th className="py-2 pr-4">Player</th>
                      <th className="py-2 pr-4">Tier</th>
                      <th className="py-2 pr-4">ELO</th>
                      <th className="py-2 pr-4">W / L</th>
                      <th className="py-2 pr-4">Streak</th>
                      <th className="py-2 text-right">Solana PDA</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {leaderboard.map((row) => (
                      <tr key={row.pda} className="hover:bg-white/[0.02]">
                        <td className="py-2.5 pr-4 font-bold text-white">
                          #{row.rank}
                        </td>
                        <td className="py-2.5 pr-4">
                          <div className="font-semibold text-white">
                            {row.handle}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {shortenAddress(row.wallet)}
                          </div>
                        </td>
                        <td className="py-2.5 pr-4">
                          <span className="rounded bg-white/10 px-2 py-0.5 text-[11px] text-amber-300">
                            {row.tier}
                          </span>
                        </td>
                        <td className="py-2.5 pr-4 font-bold text-white">
                          {row.elo}
                        </td>
                        <td className="py-2.5 pr-4 text-emerald-400">
                          {row.wins}W - {row.losses}L
                        </td>
                        <td className="py-2.5 pr-4">
                          <span className="inline-flex items-center gap-1 text-amber-400">
                            <Flame className="h-3.5 w-3.5" /> {row.streak}
                          </span>
                        </td>
                        <td className="py-2.5 text-right">
                          <a
                            href={explorerAddressUrl(row.pda, "devnet")}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-emerald-400 hover:underline"
                          >
                            Inspect <ExternalLink className="h-3 w-3" />
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === "pulse" && (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Live Perpetuals Market Telemetry (Real-Time Feed)
                </h3>
                <p className="text-xs text-slate-400">
                  Real mark prices, 24h change, live hourly funding rates, and
                  open interest. Click any card to switch your Arena market.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <a
                  href="https://app.phoenix.trade/"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 font-semibold text-emerald-300 hover:bg-emerald-500/20"
                >
                  Phoenix Trade <ExternalLink className="h-3 w-3" />
                </a>
                <a
                  href="https://app.drift.trade/"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-slate-200 hover:bg-white/10"
                >
                  Drift Perps <ExternalLink className="h-3 w-3" />
                </a>
                <a
                  href="https://jup.ag/perps"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-slate-200 hover:bg-white/10"
                >
                  Jupiter Perps <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {(Object.keys(MARKETS) as MarketSymbol[]).map((sym) => {
                const m = MARKETS[sym];
                const live = liveMarkets[sym];
                const isSelected = sym === activeSymbol;
                const chg = live?.change24hPercent ?? 0;
                const fundingPct = live ? live.fundingRateHourly * 100 : null;

                return (
                  <button
                    key={sym}
                    onClick={() => onSelectSymbol(sym)}
                    className={`text-left rounded-xl border p-4 transition-all cursor-pointer ${
                      isSelected
                        ? "border-emerald-500/60 bg-emerald-500/5"
                        : "border-white/10 bg-[#0B0D12] hover:border-white/25"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-white">
                        {m.symbol}
                      </span>
                      {live ? (
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                            chg >= 0
                              ? "bg-emerald-500/15 text-emerald-400"
                              : "bg-rose-500/15 text-rose-400"
                          }`}
                        >
                          {chg >= 0 ? "+" : ""}
                          {chg.toFixed(2)}%
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-500">
                          Loading...
                        </span>
                      )}
                    </div>
                    <div className="mt-2 font-mono text-xl font-bold text-white tabular-nums">
                      {live ? `$${live.markPrice.toFixed(m.decimals)}` : "—"}
                    </div>
                    <div className="mt-2 space-y-1 text-[11px] font-mono text-slate-400">
                      <div className="flex items-center justify-between">
                        <span>1h Funding</span>
                        <span
                          className={
                            fundingPct !== null && fundingPct >= 0
                              ? "text-emerald-400"
                              : "text-rose-400"
                          }
                        >
                          {fundingPct !== null
                            ? `${fundingPct >= 0 ? "+" : ""}${fundingPct.toFixed(4)}%`
                            : "—"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span>Open Interest</span>
                        <span className="text-slate-200">
                          {live ? formatCompactUsd(live.openInterestUsd) : "—"}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {tab === "spectator" && (
          <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
            <div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-semibold text-white">
                  Live Match Prediction Pool (Real On-Chain PDA)
                </h3>
                <span className="font-mono text-xs text-slate-400">
                  Real Pool: {totalPool.toFixed(3)} SOL
                </span>
              </div>
              <p className="text-xs text-slate-400 mb-4">
                Back who finishes this 3-minute round with the higher
                Risk-Adjusted Arena Score. Pool totals are read live from the
                Solana Devnet <code className="text-slate-200">SpectatorPool</code>{" "}
                PDA.
              </p>

              {/* Odds Bar */}
              <div className="mb-2 flex items-center justify-between text-xs font-mono">
                <span className="text-emerald-400 font-semibold">
                  {playerName} ({totalPool > 0 ? `${playerPct}% · ${playerMult}x` : "0 SOL"})
                </span>
                <span className="text-rose-400 font-semibold">
                  {opponentName} ({totalPool > 0 ? `${opponentPct}% · ${opponentMult}x` : "0 SOL"})
                </span>
              </div>
              <div className="flex h-3 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="bg-emerald-500 transition-all duration-300"
                  style={{ width: `${playerPct}%` }}
                />
                <div
                  className="bg-rose-500 transition-all duration-300"
                  style={{ width: `${opponentPct}%` }}
                />
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 text-xs font-mono">
                <div className="rounded-xl border border-white/10 bg-[#0B0D12] p-3">
                  <div className="text-slate-400">Live Score · {playerName}</div>
                  <div className="mt-1 text-lg font-bold text-white">
                    {playerScore} pts
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#0B0D12] p-3">
                  <div className="text-slate-400">
                    Live Score · {opponentName}
                  </div>
                  <div className="mt-1 text-lg font-bold text-white">
                    {opponentScore} pts
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#0B0D12] p-4 flex flex-col justify-between">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                  Place On-Chain Spectator Bet
                </div>
                <div className="flex items-center gap-2 mb-4">
                  {[0.05, 0.1, 0.25, 0.5].map((amt) => (
                    <button
                      key={amt}
                      onClick={() => setBetAmount(amt)}
                      className={`flex-1 rounded-lg py-1.5 font-mono text-xs font-semibold border transition-colors cursor-pointer ${
                        betAmount === amt
                          ? "border-amber-400 bg-amber-400/15 text-amber-300"
                          : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
                      }`}
                    >
                      {amt} SOL
                    </button>
                  ))}
                </div>
              </div>

              {spectatorPool.userPick || onChainMatchSettled ? (
                <div className="space-y-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-300 font-mono">
                  {spectatorPool.userPick ? (
                    <div>
                      Active On-Chain Ticket: Backed{" "}
                      <strong>
                        {spectatorPool.userPick === "PLAYER"
                          ? playerName
                          : opponentName}
                      </strong>{" "}
                      with {spectatorPool.userAmount} SOL
                    </div>
                  ) : (
                    <div>
                      Match Settled On-Chain — if you backed the winning player,
                      claim your proportional payout from the SpectatorPool PDA.
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2.5">
                    {spectatorPool.txSig && (
                      <a
                        href={explorerTxUrl(spectatorPool.txSig, "devnet")}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-white underline hover:text-emerald-200"
                      >
                        Bet Verified <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    {onChainMatchSettled && !claimTxSig && (
                      <button
                        disabled={claimBusy}
                        onClick={onClaimSpectatorWinnings}
                        className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-bold text-[#090A0D] hover:bg-amber-300 disabled:opacity-50 cursor-pointer"
                      >
                        {claimBusy
                          ? "Claiming..."
                          : "Claim Spectator Winnings"}
                      </button>
                    )}
                    {claimTxSig && (
                      <a
                        href={explorerTxUrl(claimTxSig, "devnet")}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded bg-amber-400/20 px-2 py-1 text-[11px] font-bold text-amber-300 hover:underline"
                      >
                        Winnings Claimed <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      disabled={spectatorBusy || !onChainMatchActive}
                      onClick={() => onPlaceSpectatorPick("PLAYER", betAmount)}
                      className="rounded-lg bg-emerald-500/20 border border-emerald-500/40 py-2.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/30 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      {spectatorBusy ? "Signing..." : `Back ${playerName}`}
                    </button>
                    <button
                      disabled={spectatorBusy || !onChainMatchActive}
                      onClick={() =>
                        onPlaceSpectatorPick("OPPONENT", betAmount)
                      }
                      className="rounded-lg bg-rose-500/20 border border-rose-500/40 py-2.5 text-xs font-bold text-rose-300 hover:bg-rose-500/30 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      {spectatorBusy ? "Signing..." : `Back ${opponentName}`}
                    </button>
                  </div>
                  <p className="text-[10px] font-mono text-slate-500">
                    {onChainMatchActive
                      ? "On-chain match active: signing sends real Devnet SOL to the SpectatorPool PDA."
                      : "Start a Staked (0.05 SOL) match with your wallet first to initialize the on-chain SpectatorPool PDA."}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {tab === "coach" && (
          <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2.5">
                  <img
                    src="/mascot-vex.svg"
                    alt="VEX AI Coach"
                    className="h-9 w-9 rounded-xl border border-emerald-500/40"
                  />
                  <div>
                    <h3 className="text-sm font-semibold text-white">
                      VEX · AI Execution &amp; Risk Coach
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Instant post-match leverage &amp; drawdown review
                    </p>
                  </div>
                </div>
                <button
                  onClick={onRequestCoach}
                  disabled={coachLoading}
                  className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-[#090A0D] hover:bg-slate-200 disabled:opacity-50 cursor-pointer"
                >
                  {coachLoading ? "Analyzing..." : "Analyze Current Session"}
                </button>
              </div>

              {coachReport ? (
                <div className="space-y-3 rounded-xl border border-white/10 bg-[#0B0D12] p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-white">
                      {coachReport.headline}
                    </span>
                    <span className="rounded-lg bg-amber-400/15 border border-amber-400/40 px-2.5 py-1 font-mono text-xs font-bold text-amber-300">
                      GRADE {coachReport.grade}
                    </span>
                  </div>
                  <ul className="space-y-2 text-xs text-slate-300 leading-relaxed">
                    {coachReport.summary.map((line, i) => (
                      <li key={i} className="flex gap-2">
                        <span className="text-emerald-400">•</span>
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="pt-2 border-t border-white/10 text-[11px] text-slate-500">
                    {coachReport.disclaimer}
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-white/15 bg-[#0B0D12] p-6 text-center text-xs text-slate-400">
                  Complete a trade or finish a match, then click{" "}
                  <strong className="text-white">
                    Analyze Current Session
                  </strong>{" "}
                  for an instant breakdown of your real trades, leverage,
                  drawdown, and risk score.
                </div>
              )}
            </div>

            <div className="rounded-xl border border-white/10 bg-[#0B0D12] p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                Session Trade Tape ({trades.length})
              </div>
              {trades.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No closed trades yet in this match.
                </p>
              ) : (
                <div className="space-y-2 max-h-[210px] overflow-y-auto pr-1">
                  {trades.map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2 font-mono text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            t.side === "LONG"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-rose-500/20 text-rose-300"
                          }`}
                        >
                          {t.side} {t.leverage}x
                        </span>
                        {t.liquidated && (
                          <span className="text-[10px] text-rose-400 font-bold">
                            LIQ
                          </span>
                        )}
                      </div>
                      <span
                        className={
                          t.realizedPnl >= 0
                            ? "text-emerald-400"
                            : "text-rose-400"
                        }
                      >
                        {t.realizedPnl >= 0 ? "+" : ""}$
                        {t.realizedPnl.toFixed(2)} ({t.roePercent.toFixed(1)}%)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

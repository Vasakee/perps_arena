"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import {
  WalletMultiButton,
  useWalletModal,
} from "@solana/wallet-adapter-react-ui";
import { LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import {
  AlertTriangle,
  Award,
  Bell,
  Check,
  Copy,
  ExternalLink,
  Flame,
  HelpCircle,
  Play,
  RotateCcw,
  Shield,
  ShieldCheck,
  Swords,
  Timer,
  TrendingDown,
  TrendingUp,
  UserPlus,
  Volume2,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
import {
  LiveMarketTelemetry,
  MARKETS,
  MarketSymbol,
  PriceTick,
  fetchLiveCandles,
  fetchLiveMarkets,
} from "@/lib/pyth";
import {
  LeverageOption,
  STARTING_BALANCE,
  TraderState,
  closePosition,
  computeArenaScore,
  computeEquity,
  computeUnrealizedPnl,
  createInitialTraderState,
  getRankForXp,
  openPosition,
  stepGhostOpponent,
  tickTraderState,
} from "@/lib/perp-engine";
import {
  OnChainMatch,
  buildCancelMatchIx,
  buildClaimSpectatorWinningsIx,
  buildCreateMatchIx,
  buildInitProfileIx,
  buildJoinMatchIx,
  buildPlaceSpectatorBetIx,
  buildSettleMatchIx,
  explorerTxUrl,
  fetchOnChainMatches,
  fetchOnChainProfiles,
  fetchOnChainSpectatorPool,
  sendAndConfirmArenaTx,
  shortenAddress,
} from "@/lib/solana";
import { ArenaChart } from "./ArenaChart";
import { GuidedTour } from "./GuidedTour";
import { HowToPlayModal } from "./HowToPlayModal";
import { sfx } from "@/lib/sfx";
import {
  CoachReport,
  LeaderboardEntry,
  UnderArenaDrawer,
} from "./UnderArenaDrawer";

type MatchPhase = "IDLE" | "WAITING" | "LIVE" | "FINISHED";
type GameMode = "QUICK_MATCH" | "DAILY_CHALLENGE";

const MATCH_DURATION_SEC = 180; // 3-minute esports round

export function PerpsArenaApp() {
  const { connection } = useConnection();
  const { publicKey, connected, sendTransaction } = useWallet();
  const { setVisible: setWalletModalVisible } = useWalletModal();

  // Real live perpetuals market state (zero hardcoded prices or funding rates)
  const [symbol, setSymbol] = useState<MarketSymbol>("SOL-PERP");
  const [liveMarkets, setLiveMarkets] = useState<
    Partial<Record<MarketSymbol, LiveMarketTelemetry>>
  >({});
  const [ticks, setTicks] = useState<PriceTick[]>([]);
  const [wsConnected, setWsConnected] = useState<boolean>(false);

  // Player callsign (persisted in localStorage; overridden by on-chain handle if registered)
  const [customName, setCustomName] = useState<string>("");
  const [editingName, setEditingName] = useState<boolean>(false);

  // Onboarding & audio UI
  const [showGuide, setShowGuide] = useState<boolean>(false);
  const [showTour, setShowTour] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(false);
  const prevLiqCountRef = useRef<number>(0);

  // Arena match state
  const [gameMode, setGameMode] = useState<GameMode>("QUICK_MATCH");
  const [stakeMode, setStakeMode] = useState<"PRACTICE" | "STAKED">("PRACTICE");
  const [phase, setPhase] = useState<MatchPhase>("IDLE");
  const [secondsLeft, setSecondsLeft] = useState<number>(MATCH_DURATION_SEC);

  // Controls
  const [leverage, setLeverage] = useState<LeverageOption>(5);
  const [sizeFraction, setSizeFraction] = useState<number>(0.5);

  // Traders
  const [player, setPlayer] = useState<TraderState>(() =>
    createInitialTraderState()
  );
  const [opponent, setOpponent] = useState<TraderState>(() =>
    createInitialTraderState()
  );

  // Real On-Chain Leaderboard, Lobby & Profile State (zero placeholder entries)
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState<boolean>(false);
  const [onChainMatches, setOnChainMatches] = useState<OnChainMatch[]>([]);
  const [matchesLoading, setMatchesLoading] = useState<boolean>(false);
  const [settleBusy, setSettleBusy] = useState<boolean>(false);
  const [settleTxSig, setSettleTxSig] = useState<string | null>(null);
  const [registerBusy, setRegisterBusy] = useState<boolean>(false);
  const [sessionXpDelta, setSessionXpDelta] = useState<number>(0);
  const [sessionEloDelta, setSessionEloDelta] = useState<number>(0);
  const [sessionStreak, setSessionStreak] = useState<number | null>(null);
  const [showEloInfo, setShowEloInfo] = useState<boolean>(false);

  // On-chain match & tx state
  const [activeMatchId, setActiveMatchId] = useState<bigint | null>(null);
  const [matchTxSig, setMatchTxSig] = useState<string | null>(null);
  const [txBusy, setTxBusy] = useState<boolean>(false);
  const [txError, setTxError] = useState<string | null>(null);
  const [spectatorBusy, setSpectatorBusy] = useState<boolean>(false);
  const [claimBusy, setClaimBusy] = useState<boolean>(false);
  const [claimTxSig, setClaimTxSig] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState<boolean>(false);
  const [incomingChallenge, setIncomingChallenge] = useState<{
    matchId: bigint | null;
    roomId: string;
    asset: MarketSymbol;
    host: string;
    hostId?: string;
    staked: boolean;
  } | null>(null);

  // Real-time notification toast
  const [toast, setToast] = useState<{
    id: number;
    tone: "success" | "danger" | "info";
    message: string;
  } | null>(null);

  const pushToast = useCallback(
    (tone: "success" | "danger" | "info", message: string) => {
      const id = Date.now();
      setToast({ id, tone, message });
      setTimeout(() => {
        setToast((curr) => (curr?.id === id ? null : curr));
      }, 5000);
    },
    []
  );

  // Real 1v1 human-vs-human room sync state
  const [roomId, setRoomId] = useState<string | null>(null);
  const [isRoomHost, setIsRoomHost] = useState<boolean>(false);
  const [clientSessionId, setClientSessionId] = useState<string>("guest-local");
  const [copiedRoomLink, setCopiedRoomLink] = useState<boolean>(false);
  const lastRoomStatusRef = useRef<string | null>(null);
  const opponentLeftNotifiedRef = useRef<boolean>(false);
  const [remoteOpponent, setRemoteOpponent] = useState<{
    id: string;
    name: string;
    score: number;
    netPnlPercent: number;
    positionLabel: string;
    updatedAt?: number;
  } | null>(null);

  // Under-the-Arena state (real on-chain pool starts at 0.00 SOL)
  const [coachReport, setCoachReport] = useState<CoachReport | null>(null);
  const [coachLoading, setCoachLoading] = useState<boolean>(false);
  const [spectatorPool, setSpectatorPool] = useState<{
    playerSol: number;
    opponentSol: number;
    userPick: "PLAYER" | "OPPONENT" | null;
    userAmount: number;
    txSig?: string | null;
  }>({
    playerSol: 0,
    opponentSol: 0,
    userPick: null,
    userAmount: 0,
    txSig: null,
  });

  const market = MARKETS[symbol];
  const currentPrice =
    ticks[ticks.length - 1]?.price ?? liveMarkets[symbol]?.markPrice ?? 0;

  // Derive connected user's real on-chain profile if registered
  const myOnChainProfile = useMemo(() => {
    if (!publicKey) return null;
    const addr = publicKey.toBase58();
    return leaderboard.find((p) => p.wallet === addr) ?? null;
  }, [leaderboard, publicKey]);

  const xp = (myOnChainProfile?.xp ?? 0) + sessionXpDelta;
  const elo = Math.max(100, (myOnChainProfile?.elo ?? 1000) + sessionEloDelta);
  const streak =
    sessionStreak !== null ? sessionStreak : (myOnChainProfile?.streak ?? 0);
  const playerName = customName.trim()
    ? customName.trim()
    : myOnChainProfile?.handle ??
      (connected && publicKey
        ? shortenAddress(publicKey.toBase58(), 4)
        : "Rookie");
  const opponentName = remoteOpponent
    ? `${remoteOpponent.name} (${remoteOpponent.positionLabel})`
    : gameMode === "DAILY_CHALLENGE"
      ? "DAILY TARGET"
      : "GHOST-09 (AI)";

  const recentPricesRef = useRef<number[]>([]);
  recentPricesRef.current = ticks.slice(-20).map((t) => t.price);
  const symbolRef = useRef<MarketSymbol>(symbol);
  symbolRef.current = symbol;

  // 1. Check URL for incoming 1v1 challenge / room link, saved callsign & first-visit guide
  useEffect(() => {
    try {
      let stableId = window.localStorage.getItem("perps-arena-client-id");
      if (!stableId) {
        stableId = `p-${Math.random().toString(36).slice(2, 10)}`;
        window.localStorage.setItem("perps-arena-client-id", stableId);
      }
      setClientSessionId(stableId);

      const savedName = window.localStorage.getItem("perps-arena-callsign");
      if (savedName) setCustomName(savedName);

      const savedStats = window.localStorage.getItem("perps-arena-local-stats");
      if (savedStats) {
        const parsed = JSON.parse(savedStats) as {
          xpDelta?: number;
          eloDelta?: number;
          streak?: number;
        };
        if (typeof parsed.xpDelta === "number") setSessionXpDelta(parsed.xpDelta);
        if (typeof parsed.eloDelta === "number") setSessionEloDelta(parsed.eloDelta);
        if (typeof parsed.streak === "number") setSessionStreak(parsed.streak);
      }

      const params = new URLSearchParams(window.location.search);
      const matchParam = params.get("m") || params.get("match");
      const roomParam = params.get("r") || params.get("room");
      const assetParam = params.get("asset") as MarketSymbol | null;
      const hostParam = params.get("host");
      if (matchParam && /^\d+$/.test(matchParam)) {
        const validAsset: MarketSymbol =
          assetParam && assetParam in MARKETS ? assetParam : "SOL-PERP";
        const rId = `match-${matchParam}`;
        setIncomingChallenge({
          matchId: BigInt(matchParam),
          roomId: rId,
          asset: validAsset,
          host: hostParam || "Challenger",
          staked: true,
        });
        setSymbol(validAsset);
        setStakeMode("STAKED");
        // Hydrate real hostName & asset from room API for ultra-short /m/<id> links
        void fetch(`/api/rooms/${encodeURIComponent(rId)}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (!d?.room) return;
            const sym =
              d.room.asset in MARKETS
                ? (d.room.asset as MarketSymbol)
                : validAsset;
            setSymbol(sym);
            setIncomingChallenge((prev) =>
              prev
                ? {
                    ...prev,
                    host: d.room.hostName || prev.host,
                    hostId: d.room.hostId,
                    asset: sym,
                  }
                : prev
            );
          })
          .catch(() => {});
      } else if (roomParam) {
        const validAsset: MarketSymbol =
          assetParam && assetParam in MARKETS ? assetParam : "SOL-PERP";
        setIncomingChallenge({
          matchId: null,
          roomId: roomParam,
          asset: validAsset,
          host: hostParam || "Challenger",
          staked: false,
        });
        setSymbol(validAsset);
        // Hydrate real hostName & asset from room API for ultra-short /r/<code> links
        void fetch(`/api/rooms/${encodeURIComponent(roomParam)}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (!d?.room) return;
            const sym =
              d.room.asset in MARKETS
                ? (d.room.asset as MarketSymbol)
                : validAsset;
            setSymbol(sym);
            setIncomingChallenge((prev) =>
              prev
                ? {
                    ...prev,
                    host: d.room.hostName || prev.host,
                    hostId: d.room.hostId,
                    asset: sym,
                  }
                : prev
            );
          })
          .catch(() => {});
      }
      const seen = window.localStorage.getItem("perps-arena-seen-guide");
      if (!seen && !matchParam && !roomParam) {
        setShowGuide(true);
      }
    } catch {
      // ignore
    }
  }, []);

  const updateCustomName = (val: string) => {
    const cleaned = val.slice(0, 20);
    setCustomName(cleaned);
    try {
      window.localStorage.setItem("perps-arena-callsign", cleaned);
    } catch {
      // ignore
    }
  };

  const closeGuide = () => {
    setShowGuide(false);
    try {
      window.localStorage.setItem("perps-arena-seen-guide", "1");
    } catch {
      // ignore
    }
  };

  // 2. Fetch real on-chain PlayerProfile PDAs from Solana Devnet
  const refreshLeaderboard = useCallback(async () => {
    setLeaderboardLoading(true);
    try {
      const profiles = await fetchOnChainProfiles(connection);
      const rows: LeaderboardEntry[] = profiles.map((p, idx) => {
        const total = p.wins + p.losses;
        return {
          rank: idx + 1,
          pda: p.pda,
          handle: p.username,
          wallet: p.authority,
          tier: getRankForXp(p.xp).name,
          elo: p.elo,
          xp: p.xp,
          wins: p.wins,
          losses: p.losses,
          winRate: total > 0 ? Math.round((p.wins / total) * 100) : 0,
          streak: p.streak,
        };
      });
      setLeaderboard(rows);
    } catch {
      // keep existing state on transient RPC error
    } finally {
      setLeaderboardLoading(false);
    }
  }, [connection]);

  const refreshMatches = useCallback(async () => {
    setMatchesLoading(true);
    try {
      const list = await fetchOnChainMatches(connection);
      setOnChainMatches(list);
    } catch {
      // keep existing state on transient RPC error
    } finally {
      setMatchesLoading(false);
    }
  }, [connection]);

  useEffect(() => {
    void refreshLeaderboard();
    void refreshMatches();
  }, [refreshLeaderboard, refreshMatches]);

  // 3. Register real on-chain PlayerProfile PDA on Solana Devnet
  const handleRegisterProfile = async (username: string) => {
    setTxError(null);
    if (!connected || !publicKey) {
      setTxError("Connect Solflare or Phantom (Devnet) to register on-chain.");
      return;
    }
    setRegisterBusy(true);
    try {
      const ix = buildInitProfileIx(publicKey, username);
      await sendAndConfirmArenaTx(connection, publicKey, sendTransaction, ix, 0.005);
      await refreshLeaderboard();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Profile registration cancelled.";
      setTxError(msg);
    } finally {
      setRegisterBusy(false);
    }
  };

  // 4. Poll real live perp market telemetry (/api/markets) every 3s
  useEffect(() => {
    let active = true;
    const syncMarkets = async () => {
      const data = await fetchLiveMarkets();
      if (!active || Object.keys(data).length === 0) return;
      setLiveMarkets(data);
    };
    void syncMarkets();
    const id = setInterval(() => void syncMarkets(), 3000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, []);

  // 5. Load real historical 1m candles whenever active market changes
  useEffect(() => {
    let active = true;
    const loadCandles = async () => {
      const candles = await fetchLiveCandles(MARKETS[symbol].base);
      if (!active) return;
      if (candles.length > 0) {
        setTicks(candles);
      }
    };
    void loadCandles();
    return () => {
      active = false;
    };
  }, [symbol]);

  // 6. Subscribe to real live WebSocket price stream (wss://api.hyperliquid.xyz/ws allMids)
  useEffect(() => {
    let ws: WebSocket | null = null;
    let closed = false;

    const connect = () => {
      try {
        ws = new WebSocket("wss://api.hyperliquid.xyz/ws");
        ws.onopen = () => {
          setWsConnected(true);
          ws?.send(
            JSON.stringify({
              method: "subscribe",
              subscription: { type: "allMids" },
            })
          );
        };
        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data as string) as {
              channel?: string;
              data?: { mids?: Record<string, string> };
            };
            const mids = msg.data?.mids;
            if (!mids) return;
            const activeBase = MARKETS[symbolRef.current].base;
            const rawPx = mids[activeBase];
            if (!rawPx) return;
            const px = Number(rawPx);
            if (!Number.isFinite(px) || px <= 0) return;

            setTicks((prev) => {
              const last = prev[prev.length - 1];
              if (last && last.price === px && Date.now() - last.time < 500) {
                return prev;
              }
              return [
                ...prev.slice(-119),
                { time: Date.now(), price: px, source: "live" },
              ];
            });
          } catch {
            // ignore malformed ws frame
          }
        };
        ws.onclose = () => {
          setWsConnected(false);
          if (!closed) {
            setTimeout(connect, 2500);
          }
        };
        ws.onerror = () => {
          setWsConnected(false);
        };
      } catch {
        setWsConnected(false);
      }
    };

    connect();
    return () => {
      closed = true;
      ws?.close();
    };
  }, []);

  // 7. Poll real on-chain SpectatorPool PDA when an on-chain match is active
  useEffect(() => {
    if (activeMatchId === null) return;
    let active = true;
    const syncPool = async () => {
      const pool = await fetchOnChainSpectatorPool(connection, activeMatchId);
      if (!active || !pool) return;
      setSpectatorPool((prev) => ({
        ...prev,
        playerSol: pool.playerSol,
        opponentSol: pool.opponentSol,
      }));
    };
    void syncPool();
    const id = setInterval(() => void syncPool(), 5000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [activeMatchId, connection]);

  const handleSelectSymbol = useCallback(
    (nextSym: MarketSymbol) => {
      if (phase === "LIVE") return;
      setSymbol(nextSym);
      setTicks([]);
    },
    [phase]
  );

  // Step player liquidation/drawdown & AI ghost opponent on each REAL price tick
  useEffect(() => {
    if (phase !== "LIVE" || currentPrice <= 0) return;
    setPlayer((prev) => tickTraderState(prev, currentPrice));
    setOpponent((prev) => stepGhostOpponent(prev, recentPricesRef.current));
  }, [currentPrice, phase]);

  // Play liquidation sound if player gets liquidated
  useEffect(() => {
    if (player.liquidations > prevLiqCountRef.current) {
      sfx.liquidation(muted);
    }
    prevLiqCountRef.current = player.liquidations;
  }, [player.liquidations, muted]);

  // Final 10-second esports countdown ticks
  useEffect(() => {
    if (phase === "LIVE" && secondsLeft > 0 && secondsLeft <= 10) {
      sfx.countdownTick(muted);
    }
  }, [phase, secondsLeft, muted]);

  const playerScore = useMemo(
    () => computeArenaScore(player, currentPrice),
    [player, currentPrice]
  );
  const ghostOpponentScore = useMemo(
    () => computeArenaScore(opponent, currentPrice),
    [opponent, currentPrice]
  );
  const opponentScore = useMemo(() => {
    if (!remoteOpponent) return ghostOpponentScore;
    return {
      ...ghostOpponentScore,
      totalScore: remoteOpponent.score,
      netPnlPercent: remoteOpponent.netPnlPercent,
    };
  }, [remoteOpponent, ghostOpponentScore]);

  // 8. Real-time 1v1 human multiplayer room sync + Accept/Decline/Leave notifications
  const myRoomPlayerId = publicKey?.toBase58() ?? clientSessionId;

  const notifyRoomLeave = useCallback(
    (targetRoomId: string | null) => {
      if (!targetRoomId) return;
      const payload = JSON.stringify({
        asset: symbol,
        action: "leave",
        player: {
          id: myRoomPlayerId,
          name: playerName,
          score: playerScore.totalScore,
          netPnlPercent: playerScore.netPnlPercent,
          positionLabel: "FLAT",
          liquidations: player.liquidations,
        },
      });
      try {
        if (typeof navigator !== "undefined" && navigator.sendBeacon) {
          const blob = new Blob([payload], { type: "application/json" });
          navigator.sendBeacon(
            `/api/rooms/${encodeURIComponent(targetRoomId)}`,
            blob
          );
          return;
        }
      } catch {
        // fallback to fetch
      }
      void fetch(`/api/rooms/${encodeURIComponent(targetRoomId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
        keepalive: true,
      });
    },
    [
      symbol,
      myRoomPlayerId,
      playerName,
      playerScore.totalScore,
      playerScore.netPnlPercent,
      player.liquidations,
    ]
  );

  // Notify opponent if this user closes/refreshes their browser tab during a 1v1 room
  useEffect(() => {
    if (!roomId) return;
    const onBeforeUnload = () => notifyRoomLeave(roomId);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [roomId, notifyRoomLeave]);

  useEffect(() => {
    if (!roomId) {
      setRemoteOpponent(null);
      lastRoomStatusRef.current = null;
      opponentLeftNotifiedRef.current = false;
      return;
    }
    let active = true;

    const syncRoom = async () => {
      try {
        const positionLabel = player.position
          ? `${player.position.side} ${player.position.leverage}x`
          : "FLAT";
        const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            asset: symbol,
            action: "sync",
            player: {
              id: myRoomPlayerId,
              name: playerName,
              score: playerScore.totalScore,
              netPnlPercent: playerScore.netPnlPercent,
              positionLabel,
              liquidations: player.liquidations,
            },
          }),
        });
        if (!res.ok || !active) return;
        const data = (await res.json()) as {
          room?: {
            status: "WAITING" | "ACCEPTED" | "DECLINED" | "LEFT";
            startedAt: number | null;
            respondedBy: string | null;
            leftBy: string | null;
            players: Record<
              string,
              {
                id: string;
                name: string;
                score: number;
                netPnlPercent: number;
                positionLabel: string;
                updatedAt: number;
              }
            >;
          };
        };

        const rm = data.room;
        if (!rm) return;

        const prevStatus = lastRoomStatusRef.current;
        if (prevStatus !== rm.status) {
          lastRoomStatusRef.current = rm.status;

          if (rm.status === "ACCEPTED" && phase === "WAITING") {
            setPlayer(createInitialTraderState());
            setOpponent(createInitialTraderState());
            setSecondsLeft(MATCH_DURATION_SEC);
            setCoachReport(null);
            setPhase("LIVE");
            sfx.matchStart(muted);
            pushToast(
              "success",
              `${rm.respondedBy || "Opponent"} accepted your 1v1 challenge! Match is LIVE.`
            );
          } else if (rm.status === "DECLINED" && isRoomHost) {
            setPhase("IDLE");
            setRoomId(null);
            setIsRoomHost(false);
            sfx.closeLoss(muted);
            pushToast(
              "danger",
              `${rm.respondedBy || "Opponent"} declined your 1v1 challenge.`
            );
            return;
          } else if (
            rm.status === "LEFT" &&
            rm.leftBy &&
            rm.leftBy !== playerName &&
            !opponentLeftNotifiedRef.current
          ) {
            opponentLeftNotifiedRef.current = true;
            sfx.closeLoss(muted);
            pushToast(
              "danger",
              `${rm.leftBy} has left the 1v1 match.`
            );
          }
        }

        const players = rm.players ?? {};
        const other = Object.values(players).find(
          (p) => p.id !== myRoomPlayerId
        );
        if (other) {
          setRemoteOpponent(other);
          // Heartbeat timeout check: if opponent stops pinging for > 8s during LIVE match
          if (
            phase === "LIVE" &&
            !opponentLeftNotifiedRef.current &&
            Date.now() - other.updatedAt > 8000
          ) {
            opponentLeftNotifiedRef.current = true;
            sfx.closeLoss(muted);
            pushToast("danger", `${other.name} disconnected from the match.`);
          }
        }
      } catch {
        // ignore transient sync errors
      }
    };

    void syncRoom();
    const id = setInterval(() => void syncRoom(), 900);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [
    roomId,
    symbol,
    phase,
    isRoomHost,
    myRoomPlayerId,
    playerName,
    playerScore.totalScore,
    playerScore.netPnlPercent,
    player.position,
    player.liquidations,
    muted,
    pushToast,
  ]);

  const handleCreateFree1v1Room = async () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code = "";
    for (let i = 0; i < 5; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    setRoomId(code);
    setIsRoomHost(true);
    lastRoomStatusRef.current = "WAITING";
    opponentLeftNotifiedRef.current = false;
    setPhase("WAITING");

    // Initialize room on server immediately
    void fetch(`/api/rooms/${encodeURIComponent(code)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        asset: symbol,
        action: "create",
        player: {
          id: myRoomPlayerId,
          name: playerName,
          score: 25,
          netPnlPercent: 0,
          positionLabel: "FLAT",
          liquidations: 0,
        },
      }),
    });

    const shortUrl = `${window.location.origin}/r/${code}`;
    try {
      await navigator.clipboard.writeText(shortUrl);
      setCopiedRoomLink(true);
      pushToast(
        "info",
        `Short invite copied: ${shortUrl} — match starts when your opponent accepts!`
      );
      setTimeout(() => setCopiedRoomLink(false), 2500);
    } catch {
      pushToast("info", `1v1 room ${code} created. Share ${shortUrl}`);
    }
  };

  const requestCoach = useCallback(
    async (
      finalPlayer: TraderState,
      finalMark: number,
      finalOppScore: number
    ) => {
      setCoachLoading(true);
      try {
        const sc = computeArenaScore(finalPlayer, finalMark);
        const res = await fetch("/api/coach", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            symbol,
            trades: finalPlayer.trades,
            score: sc,
            opponentScore: finalOppScore,
            won: sc.totalScore >= finalOppScore,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as CoachReport;
          setCoachReport(data);
        }
      } finally {
        setCoachLoading(false);
      }
    },
    [symbol]
  );

  // Match countdown timer
  useEffect(() => {
    if (phase !== "LIVE") return;
    if (secondsLeft <= 0) {
      const closedPlayer = player.position
        ? closePosition(player, currentPrice)
        : player;
      const closedOpponent = opponent.position
        ? closePosition(opponent, currentPrice)
        : opponent;
      setPlayer(closedPlayer);
      setOpponent(closedOpponent);
      setPhase("FINISHED");

      const pScore = computeArenaScore(closedPlayer, currentPrice);
      const oScore = computeArenaScore(closedOpponent, currentPrice);
      const isDraw = pScore.totalScore === oScore.totalScore;
      const won = pScore.totalScore > oScore.totalScore;
      const nextXpDelta = sessionXpDelta + (won ? 150 : isDraw ? 60 : 40);
      const nextEloDelta = sessionEloDelta + (won ? 24 : isDraw ? 10 : -16);
      const nextStreak = won ? streak + 1 : isDraw ? streak : 0;

      setSessionXpDelta(nextXpDelta);
      setSessionEloDelta(nextEloDelta);
      setSessionStreak(nextStreak);
      try {
        window.localStorage.setItem(
          "perps-arena-local-stats",
          JSON.stringify({
            xpDelta: nextXpDelta,
            eloDelta: nextEloDelta,
            streak: nextStreak,
          })
        );
      } catch {
        // ignore storage errors
      }

      void requestCoach(closedPlayer, currentPrice, oScore.totalScore);
      return;
    }

    const id = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [phase, secondsLeft, player, opponent, currentPrice, requestCoach]);

  const startMatch = async () => {
    setTxError(null);

    if (stakeMode === "STAKED") {
      if (!connected || !publicKey) {
        setTxError(
          "Connect Solflare or Phantom (Devnet) first to lock your 0.05 SOL stake."
        );
        return;
      }

      setTxBusy(true);
      try {
        const matchId = BigInt(Date.now());
        const stakeLamports = BigInt(Math.round(0.05 * LAMPORTS_PER_SOL));
        const ix = buildCreateMatchIx(
          publicKey,
          publicKey,
          matchId,
          symbol,
          stakeLamports
        );
        const sig = await sendAndConfirmArenaTx(
          connection,
          publicKey,
          sendTransaction,
          ix,
          0.06
        );
        setActiveMatchId(matchId);
        const stakedRoom = `match-${matchId.toString()}`;
        setRoomId(stakedRoom);
        setIsRoomHost(true);
        lastRoomStatusRef.current = "WAITING";
        setMatchTxSig(sig);
        setSettleTxSig(null);
        void refreshMatches();
        // Wait for Player B to accept & join on-chain before starting the 3:00 clock
        setPlayer(createInitialTraderState());
        setOpponent(createInitialTraderState());
        setSecondsLeft(MATCH_DURATION_SEC);
        setCoachReport(null);
        setPhase("WAITING");
        pushToast(
          "info",
          "0.05 SOL escrowed! Share your 1v1 invite link — the match starts as soon as your opponent accepts."
        );
        return;
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Transaction cancelled or failed.";
        setTxError(msg);
        setTxBusy(false);
        return;
      } finally {
        setTxBusy(false);
      }
    } else {
      setActiveMatchId(null);
      setMatchTxSig(null);
    }

    setPlayer(createInitialTraderState());
    setOpponent(createInitialTraderState());
    setSecondsLeft(MATCH_DURATION_SEC);
    setCoachReport(null);
    setSpectatorPool({
      playerSol: 0,
      opponentSol: 0,
      userPick: null,
      userAmount: 0,
      txSig: null,
    });
    setPhase("LIVE");
    sfx.matchStart(muted);
  };

  const handleOpen = useCallback(
    (side: "LONG" | "SHORT") => {
      if (phase !== "LIVE" || currentPrice <= 0) return;
      if (side === "LONG") sfx.openLong(muted);
      else sfx.openShort(muted);
      setPlayer((prev) =>
        openPosition(prev, side, currentPrice, leverage, sizeFraction)
      );
    },
    [phase, currentPrice, leverage, sizeFraction, muted]
  );

  const handleClose = useCallback(() => {
    if (phase !== "LIVE" || currentPrice <= 0) return;
    setPlayer((prev) => {
      if (!prev.position) return prev;
      const pnl = computeUnrealizedPnl(prev.position, currentPrice);
      if (pnl >= 0) sfx.closeWin(muted);
      else sfx.closeLoss(muted);
      return closePosition(prev, currentPrice);
    });
  }, [phase, currentPrice, muted]);

  // Esports keyboard hotkeys while match is LIVE: L = Long, S = Short, Space = Close
  useEffect(() => {
    if (phase !== "LIVE") return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      const key = e.key.toLowerCase();
      if (key === "l" && !player.position) {
        e.preventDefault();
        handleOpen("LONG");
      } else if (key === "s" && !player.position) {
        e.preventDefault();
        handleOpen("SHORT");
      } else if (e.code === "Space" && player.position) {
        e.preventDefault();
        handleClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [phase, player.position, handleOpen, handleClose]);

  const handleCopyInvite = async () => {
    if (activeMatchId === null) return;
    const shortUrl = `${window.location.origin}/m/${activeMatchId.toString()}`;
    try {
      await navigator.clipboard.writeText(shortUrl);
      setCopiedInvite(true);
      pushToast("info", `Short invite copied: ${shortUrl}`);
      setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleJoinChallenge = async () => {
    if (!incomingChallenge) return;
    setTxError(null);

    if (
      incomingChallenge.hostId &&
      incomingChallenge.hostId === myRoomPlayerId
    ) {
      const msg =
        "You cannot join your own 1v1 invite link. Share it with a friend or switch to a different wallet.";
      setTxError(msg);
      pushToast("danger", msg);
      return;
    }

    if (incomingChallenge.staked && incomingChallenge.matchId !== null) {
      if (!connected || !publicKey) {
        setTxError(
          "Connect Solflare or Phantom (Devnet) to accept this 0.05 SOL 1v1 challenge."
        );
        return;
      }

      setTxBusy(true);
      try {
        const ix = buildJoinMatchIx(publicKey, incomingChallenge.matchId);
        const sig = await sendAndConfirmArenaTx(
          connection,
          publicKey,
          sendTransaction,
          ix,
          0.06
        );
        setActiveMatchId(incomingChallenge.matchId);
        setMatchTxSig(sig);
        setSettleTxSig(null);
        void refreshMatches();
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : "Could not join on-chain match (ensure you use a different wallet than Player A).";
        setTxError(msg);
        setTxBusy(false);
        return;
      } finally {
        setTxBusy(false);
      }
    }

    // Notify host in real time that challenge was accepted
    const acceptRes = await fetch(
      `/api/rooms/${encodeURIComponent(incomingChallenge.roomId)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          asset: incomingChallenge.asset,
          action: "accept",
          player: {
            id: myRoomPlayerId,
            name: playerName,
            score: 25,
            netPnlPercent: 0,
            positionLabel: "FLAT",
            liquidations: 0,
          },
        }),
      }
    );

    if (!acceptRes.ok) {
      const errData = (await acceptRes.json().catch(() => ({}))) as {
        error?: string;
      };
      const msg =
        errData.error || "Unable to join this 1v1 challenge.";
      setTxError(msg);
      pushToast("danger", msg);
      return;
    }

    setRoomId(incomingChallenge.roomId);
    setIsRoomHost(false);
    lastRoomStatusRef.current = "ACCEPTED";
    setIncomingChallenge(null);

    setPlayer(createInitialTraderState());
    setOpponent(createInitialTraderState());
    setSecondsLeft(MATCH_DURATION_SEC);
    setCoachReport(null);
    setPhase("LIVE");
    sfx.matchStart(muted);
    pushToast(
      "success",
      `Challenge accepted! Live 1v1 match vs ${incomingChallenge.host} started.`
    );
  };

  const handleDeclineChallenge = async () => {
    if (!incomingChallenge) return;
    try {
      await fetch(`/api/rooms/${encodeURIComponent(incomingChallenge.roomId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          asset: incomingChallenge.asset,
          action: "decline",
          player: {
            id: myRoomPlayerId,
            name: playerName,
            score: 0,
            netPnlPercent: 0,
            positionLabel: "FLAT",
            liquidations: 0,
          },
        }),
      });
    } catch {
      // ignore
    }
    pushToast(
      "info",
      `You declined ${incomingChallenge.host}'s 1v1 challenge.`
    );
    setIncomingChallenge(null);
  };

  const handleSpectatorPick = async (
    pick: "PLAYER" | "OPPONENT",
    amountSol: number
  ) => {
    setTxError(null);
    if (!connected || !publicKey || activeMatchId === null) {
      setTxError(
        "Start a Staked (0.05 SOL) on-chain match with your wallet to place real Devnet spectator bets."
      );
      return;
    }

    setSpectatorBusy(true);
    try {
      const lamports = BigInt(Math.round(amountSol * LAMPORTS_PER_SOL));
      const ix = buildPlaceSpectatorBetIx(
        publicKey,
        activeMatchId,
        pick === "PLAYER",
        lamports
      );
      const sig = await sendAndConfirmArenaTx(
        connection,
        publicKey,
        sendTransaction,
        ix,
        amountSol + 0.005
      );

      const updatedPool = await fetchOnChainSpectatorPool(
        connection,
        activeMatchId
      );
      setSpectatorPool({
        playerSol:
          updatedPool?.playerSol ??
          spectatorPool.playerSol + (pick === "PLAYER" ? amountSol : 0),
        opponentSol:
          updatedPool?.opponentSol ??
          spectatorPool.opponentSol + (pick === "OPPONENT" ? amountSol : 0),
        userPick: pick,
        userAmount: amountSol,
        txSig: sig,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Spectator prediction tx cancelled.";
      setTxError(msg);
    } finally {
      setSpectatorBusy(false);
    }
  };

  const handleJoinLobbyMatch = async (m: OnChainMatch) => {
    setTxError(null);
    if (!connected || !publicKey) {
      setTxError("Connect Solflare or Phantom (Devnet) to join this on-chain match.");
      return;
    }
    setTxBusy(true);
    try {
      const ix = buildJoinMatchIx(publicKey, m.matchId);
      const sig = await sendAndConfirmArenaTx(
        connection,
        publicKey,
        sendTransaction,
        ix,
        m.stakeSol + 0.01
      );
      setActiveMatchId(m.matchId);
      setMatchTxSig(sig);
      setSettleTxSig(null);
      if (m.assetSymbol in MARKETS) {
        setSymbol(m.assetSymbol as MarketSymbol);
      }
      setPlayer(createInitialTraderState());
      setOpponent(createInitialTraderState());
      setSecondsLeft(MATCH_DURATION_SEC);
      setCoachReport(null);
      setPhase("LIVE");
      void refreshMatches();
    } catch (err) {
      setTxError(
        err instanceof Error ? err.message : "Failed to join on-chain match."
      );
    } finally {
      setTxBusy(false);
    }
  };

  const handleSpectateLobbyMatch = (m: OnChainMatch) => {
    setActiveMatchId(m.matchId);
    setClaimTxSig(null);
    setTxError(null);
  };

  const handleClaimSpectatorWinnings = async () => {
    setTxError(null);
    if (!connected || !publicKey || activeMatchId === null) {
      setTxError(
        "Connect the wallet that placed the winning spectator bet first."
      );
      return;
    }
    setClaimBusy(true);
    try {
      const ix = buildClaimSpectatorWinningsIx(publicKey, activeMatchId);
      const sig = await sendAndConfirmArenaTx(
        connection,
        publicKey,
        sendTransaction,
        ix,
        0.002
      );
      setClaimTxSig(sig);
    } catch (err) {
      setTxError(
        err instanceof Error
          ? err.message
          : "Could not claim spectator winnings (requires a winning unclaimed ticket on a settled match)."
      );
    } finally {
      setClaimBusy(false);
    }
  };

  const handleSettleOnChainMatch = async (m: OnChainMatch) => {
    setTxError(null);
    if (!connected || !publicKey) {
      setTxError("Connect the match authority wallet to settle on Solana Devnet.");
      return;
    }
    setSettleBusy(true);
    try {
      const playerAPub = new PublicKey(m.playerA);
      const playerBPub = new PublicKey(m.playerB);
      const pScore = BigInt(playerScore.totalScore);
      const oScore = BigInt(opponentScore.totalScore);
      const winnerPub = pScore >= oScore ? playerAPub : playerBPub;

      const ix = await buildSettleMatchIx(
        connection,
        publicKey,
        m.matchId,
        playerAPub,
        playerBPub,
        winnerPub,
        pScore,
        oScore
      );
      const sig = await sendAndConfirmArenaTx(
        connection,
        publicKey,
        sendTransaction,
        ix,
        0.005
      );
      setSettleTxSig(sig);
      sfx.closeWin(muted);
      pushToast(
        "success",
        `Match settled on Solana Devnet! ${(m.stakeSol * 2).toFixed(2)} SOL transferred to winner.`
      );
      await Promise.all([refreshMatches(), refreshLeaderboard()]);
    } catch (err) {
      setTxError(
        err instanceof Error
          ? err.message
          : "On-chain settlement failed (match must be Active with Player B joined)."
      );
    } finally {
      setSettleBusy(false);
    }
  };

  const handleCancelOnChainMatch = async (m: OnChainMatch) => {
    setTxError(null);
    if (!connected || !publicKey) {
      setTxError("Connect Player A's wallet to cancel and reclaim your SOL.");
      return;
    }
    setSettleBusy(true);
    try {
      const ix = buildCancelMatchIx(publicKey, m.matchId);
      await sendAndConfirmArenaTx(
        connection,
        publicKey,
        sendTransaction,
        ix,
        0.002
      );
      if (activeMatchId === m.matchId) {
        setActiveMatchId(null);
        setMatchTxSig(null);
      }
      await refreshMatches();
    } catch (err) {
      setTxError(
        err instanceof Error
          ? err.message
          : "Could not cancel match (only Open matches with 0 spectator bets can be refunded)."
      );
    } finally {
      setSettleBusy(false);
    }
  };

  const activeOnChainMatch = useMemo(() => {
    if (activeMatchId === null) return null;
    return onChainMatches.find((m) => m.matchId === activeMatchId) ?? null;
  }, [onChainMatches, activeMatchId]);

  const rankTier = getRankForXp(xp);
  const playerEquity = computeEquity(player, currentPrice);
  const unrealized = computeUnrealizedPnl(player.position, currentPrice);
  const unrealizedRoe = player.position
    ? (unrealized / player.position.margin) * 100
    : 0;

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");

  const scoreDiff = playerScore.totalScore - opponentScore.totalScore;
  const playerBarPct = Math.min(85, Math.max(15, 50 + scoreDiff * 0.25));

  return (
    <div className="min-h-screen bg-[#090A0D] text-slate-100 selection:bg-emerald-500/30">
      {/* Top Broadcast Header */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#090A0D]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1380px] items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          {/* Left: Brand */}
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-400">
              <Swords className="h-4 w-4" />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm sm:text-base font-bold tracking-tight text-white">
                PERPS ARENA
              </span>
              <span className="hidden sm:inline-flex items-center gap-1 rounded bg-emerald-500/10 border border-emerald-500/25 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-400">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${wsConnected ? "bg-emerald-400" : "bg-amber-400"}`}
                />
                DEVNET
              </span>
            </div>
          </div>

          {/* Center: Market Switcher */}
          <div className="hidden items-center gap-1 rounded-xl border border-white/10 bg-[#111318] p-1 md:flex">
            {(Object.keys(MARKETS) as MarketSymbol[]).map((sym) => {
              const active = sym === symbol;
              return (
                <button
                  key={sym}
                  disabled={phase === "LIVE"}
                  onClick={() => handleSelectSymbol(sym)}
                  className={`rounded-lg px-3 py-1 font-mono text-xs font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed ${
                    active
                      ? "bg-white text-[#090A0D]"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {MARKETS[sym].base}
                </button>
              );
            })}
          </div>

          {/* Right: Compact Player Pill + Icon Controls + Wallet */}
          <div className="flex items-center gap-2">
            <div className="hidden lg:flex items-center gap-2 rounded-xl border border-white/10 bg-[#111318] px-3 py-1.5 font-mono text-xs">
              {editingName && !myOnChainProfile ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setEditingName(false);
                  }}
                >
                  <input
                    autoFocus
                    type="text"
                    maxLength={20}
                    value={customName}
                    onChange={(e) => updateCustomName(e.target.value)}
                    onBlur={() => setEditingName(false)}
                    placeholder="Callsign..."
                    className="w-24 bg-transparent text-xs font-bold text-white outline-none border-b border-emerald-400"
                  />
                </form>
              ) : (
                <button
                  type="button"
                  title={
                    myOnChainProfile
                      ? "On-chain registered handle"
                      : "Click to edit callsign"
                  }
                  onClick={() => {
                    if (!myOnChainProfile) setEditingName(true);
                  }}
                  className="font-bold text-white hover:text-emerald-300 transition-colors cursor-pointer"
                >
                  {playerName}
                </button>
              )}
              <span className="text-slate-600">·</span>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowEloInfo((v) => !v)}
                  onMouseEnter={() => setShowEloInfo(true)}
                  onMouseLeave={() => setShowEloInfo(false)}
                  className="inline-flex items-center gap-1 text-amber-400 font-semibold hover:text-amber-300 cursor-pointer"
                >
                  <span>{elo} ELO</span>
                  <HelpCircle className="h-3 w-3 opacity-70" />
                </button>
                {showEloInfo && (
                  <div className="absolute right-0 top-8 z-50 w-64 rounded-xl border border-white/15 bg-[#111318] p-3.5 text-left font-sans text-xs text-slate-300 shadow-2xl">
                    <div className="font-bold text-white mb-1">
                      What is ELO Rating?
                    </div>
                    <p className="text-[11px] leading-relaxed text-slate-400">
                      Your competitive trading skill score (starts at{" "}
                      <strong className="text-white">1000</strong>).
                    </p>
                    <div className="mt-2 space-y-1 font-mono text-[11px]">
                      <div className="flex justify-between">
                        <span className="text-slate-400">Win Match</span>
                        <span className="text-emerald-400 font-bold">
                          +24 ELO · +150 XP
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Draw (Tie)</span>
                        <span className="text-amber-300 font-bold">
                          +10 ELO · +60 XP
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Lose Match</span>
                        <span className="text-rose-400 font-bold">
                          -16 ELO · +40 XP
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Rank Tier</span>
                        <span className="text-amber-300 font-bold">
                          {rankTier.name} ({xp} XP)
                        </span>
                      </div>
                    </div>
                    <p className="mt-2 pt-2 border-t border-white/10 text-[10px] text-slate-500">
                      Settle Staked Devnet matches to lock your ELO permanently
                      on the Solana Leaderboard.
                    </p>
                  </div>
                )}
              </div>
              {streak > 0 && (
                <>
                  <span className="text-slate-600">·</span>
                  <span className="inline-flex items-center gap-0.5 text-amber-400">
                    <Flame className="h-3 w-3" />
                    {streak}
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center rounded-xl border border-white/10 bg-[#111318] p-0.5">
              <button
                onClick={() => setMuted((m) => !m)}
                title={muted ? "Unmute SFX" : "Mute SFX"}
                aria-label={muted ? "Unmute SFX" : "Mute SFX"}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-white/5 hover:text-white transition-colors cursor-pointer"
              >
                {muted ? (
                  <VolumeX className="h-3.5 w-3.5 text-slate-500" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
                )}
              </button>
              <button
                onClick={() => setShowGuide(true)}
                title="How to Play & Demo Tour"
                aria-label="How to Play & Demo Tour"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-white/5 hover:text-white transition-colors cursor-pointer"
              >
                <HelpCircle className="h-3.5 w-3.5" />
              </button>
            </div>

            <WalletMultiButton className="arena-wallet-btn" />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-[1380px] px-4 py-5 sm:px-6">
        {/* Incoming 1v1 Challenge Banner (Free or Staked) */}
        {incomingChallenge && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-400/50 bg-emerald-500/10 px-4 py-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
                <Swords className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-white">
                  1v1 Challenge from {incomingChallenge.host}
                </div>
                <div className="font-mono text-xs text-emerald-300">
                  {incomingChallenge.staked && incomingChallenge.matchId !== null
                    ? `Match #${incomingChallenge.matchId.toString().slice(-6)} · ${incomingChallenge.asset} · 0.05 SOL Devnet Escrow`
                    : `Room ${incomingChallenge.roomId} · ${incomingChallenge.asset} · Free 1v1 Duel`}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => void handleDeclineChallenge()}
                className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2 text-xs font-bold text-rose-300 hover:bg-rose-500/25 cursor-pointer"
              >
                Decline
              </button>
              <button
                disabled={txBusy}
                onClick={() => void handleJoinChallenge()}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-[#090A0D] hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                {txBusy
                  ? "Joining..."
                  : incomingChallenge.staked
                    ? "Accept & Stake 0.05 SOL"
                    : "Accept 1v1 Challenge"}
              </button>
            </div>
          </div>
        )}

        {/* Mobile Market Switcher (visible < md) */}
        <div className="mb-3 grid grid-cols-4 gap-1.5 rounded-xl border border-white/10 bg-[#111318] p-1 md:hidden">
          {(Object.keys(MARKETS) as MarketSymbol[]).map((sym) => {
            const active = sym === symbol;
            return (
              <button
                key={sym}
                disabled={phase === "LIVE"}
                onClick={() => handleSelectSymbol(sym)}
                className={`rounded-lg py-1.5 font-mono text-xs font-bold transition-colors cursor-pointer disabled:cursor-not-allowed ${
                  active
                    ? "bg-white text-[#090A0D]"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {MARKETS[sym].base}
              </button>
            );
          })}
        </div>

        {/* Mode Bar & Match Status */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              disabled={phase === "LIVE"}
              onClick={() => setGameMode("QUICK_MATCH")}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                gameMode === "QUICK_MATCH"
                  ? "border-white/30 bg-white/10 text-white"
                  : "border-white/10 text-slate-400 hover:text-white"
              }`}
            >
              <Swords className="h-3.5 w-3.5 text-emerald-400" />
              1v1 Quick Match
            </button>
            <button
              disabled={phase === "LIVE"}
              onClick={() => setGameMode("DAILY_CHALLENGE")}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                gameMode === "DAILY_CHALLENGE"
                  ? "border-amber-400/50 bg-amber-400/10 text-amber-300"
                  : "border-white/10 text-slate-400 hover:text-white"
              }`}
            >
              <Award className="h-3.5 w-3.5 text-amber-400" />
              Daily Challenge
            </button>
          </div>

          {gameMode === "DAILY_CHALLENGE" && (
            <div className="rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-1.5 text-xs text-amber-200">
              <strong>Today&apos;s Mission:</strong> Finish positive on{" "}
              {symbol} with &lt;5% max drawdown &amp; 0 liquidations (+250 XP).
            </div>
          )}

          {/* Live Match Timer */}
          <div className="flex items-center gap-3">
            <div
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-1.5 font-mono text-sm font-bold tabular-nums ${
                phase === "LIVE" && secondsLeft <= 20
                  ? "border-rose-500/60 bg-rose-500/15 text-rose-300 animate-pulse"
                  : "border-white/10 bg-[#111318] text-white"
              }`}
            >
              <Timer className="h-4 w-4 text-emerald-400" />
              <span>
                {mins}:{secs}
              </span>
            </div>

            {phase !== "LIVE" ? (
              <button
                disabled={txBusy || currentPrice <= 0}
                onClick={() => void startMatch()}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-[#090A0D] shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Play className="h-4 w-4 fill-current" />
                {txBusy
                  ? "Escrowing 0.05 SOL..."
                  : phase === "FINISHED"
                    ? "Play Rematch"
                    : stakeMode === "STAKED"
                      ? "Stake 0.05 SOL & Play"
                      : "Start 3:00 Match"}
              </button>
            ) : (
              <button
                onClick={() => {
                  if (roomId) notifyRoomLeave(roomId);
                  setSecondsLeft(0);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/10 cursor-pointer"
              >
                Finish Early
              </button>
            )}
          </div>
        </div>

        {/* ABOVE THE FOLD: THE ARENA STAGE */}
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
          {/* Left Column: Opponent Race Bar + Live Chart + Active Position Strip */}
          <div className="flex min-w-0 flex-col gap-4">
            {/* Esports Opponent Race Bar */}
            <div
              data-tour="race-bar"
              className="rounded-xl border border-white/10 bg-[#111318] p-3.5"
            >
              <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs font-mono mb-2">
                <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400" />
                  <span className="truncate font-bold text-white">{playerName}</span>
                  <span className="shrink-0 text-emerald-400 font-bold">
                    {playerScore.totalScore} pts
                  </span>
                  <span className="hidden sm:inline text-slate-400">
                    ({playerScore.netPnlPercent >= 0 ? "+" : ""}
                    {playerScore.netPnlPercent.toFixed(2)}%)
                  </span>
                </div>
                <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                  <span className="hidden sm:inline text-slate-400">
                    ({opponentScore.netPnlPercent >= 0 ? "+" : ""}
                    {opponentScore.netPnlPercent.toFixed(2)}%)
                  </span>
                  <span className="shrink-0 text-rose-400 font-bold">
                    {opponentScore.totalScore} pts
                  </span>
                  <span className="truncate font-bold text-white">{opponentName}</span>
                  <span className="h-2 w-2 shrink-0 rounded-full bg-rose-400" />
                </div>
              </div>
              <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="absolute inset-y-0 left-0 bg-gradient-to-r from-emerald-500 to-emerald-400 transition-all duration-300"
                  style={{ width: `${playerBarPct}%` }}
                />
                <div
                  className="absolute inset-y-0 right-0 bg-gradient-to-l from-rose-500 to-rose-400 transition-all duration-300"
                  style={{ width: `${100 - playerBarPct}%` }}
                />
                <div className="absolute inset-y-0 left-1/2 w-0.5 bg-white/70" />
              </div>
            </div>

            {/* Live Chart */}
            <div data-tour="chart" className="relative">
              <ArenaChart
                ticks={ticks}
                position={player.position}
                trades={player.trades}
                decimals={market.decimals}
                symbol={symbol}
              />

              {phase === "IDLE" && (
                <div className="absolute inset-0 flex flex-col items-center justify-center rounded-xl bg-[#090A0D]/75 backdrop-blur-sm p-6 text-center">
                  <img
                    src="/mascot-vex.svg"
                    alt="VEX — Perps Arena Mascot"
                    className="mb-2.5 h-14 w-14 rounded-2xl border border-emerald-500/40 shadow-lg shadow-emerald-500/20"
                  />
                  <div className="mb-1.5 inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 font-mono text-xs text-emerald-300">
                    <Zap className="h-3.5 w-3.5" />
                    {currentPrice > 0
                      ? `LIVE ${symbol} @ $${currentPrice.toFixed(market.decimals)}`
                      : "CONNECTING TO LIVE PERPS FEED..."}
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                    {customName.trim() || myOnChainProfile
                      ? `Ready, ${playerName}?`
                      : "Ready to Enter the Arena?"}
                  </h1>
                  <p className="mt-1.5 font-mono text-xs text-slate-400">
                    3 minutes · $10,000 margin · Outscore {opponentName}
                  </p>
                  <div className="mt-4 flex flex-col items-center gap-1.5">
                    <label
                      htmlFor="arena-start-name"
                      className="font-mono text-[10px] uppercase tracking-wider text-slate-400"
                    >
                      Your Arena Callsign
                    </label>
                    <input
                      id="arena-start-name"
                      type="text"
                      maxLength={20}
                      value={customName || myOnChainProfile?.handle || ""}
                      onChange={(e) => updateCustomName(e.target.value)}
                      placeholder="Enter your player name..."
                      className="h-10 w-60 rounded-xl border border-emerald-400/40 bg-[#111318]/95 px-3.5 text-center font-mono text-xs font-semibold text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                    />
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      disabled={txBusy || currentPrice <= 0}
                      onClick={() => void startMatch()}
                      className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs sm:text-sm font-bold text-[#090A0D] shadow-lg shadow-emerald-500/25 hover:bg-emerald-400 transition-all cursor-pointer disabled:opacity-50"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      {stakeMode === "STAKED"
                        ? "Stake 0.05 SOL & Invite"
                        : gameMode === "DAILY_CHALLENGE"
                          ? "Start Daily Challenge"
                          : "Play vs AI (GHOST-09)"}
                    </button>
                    {gameMode === "QUICK_MATCH" && stakeMode === "PRACTICE" && (
                      <button
                        disabled={txBusy || currentPrice <= 0}
                        onClick={() => void handleCreateFree1v1Room()}
                        className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/45 bg-emerald-500/10 px-4 py-2.5 text-xs sm:text-sm font-bold text-emerald-300 hover:bg-emerald-500/20 transition-all cursor-pointer disabled:opacity-50"
                      >
                        {copiedRoomLink ? (
                          <>
                            <Check className="h-4 w-4" />
                            <span>Invite Link Copied!</span>
                          </>
                        ) : (
                          <>
                            <UserPlus className="h-4 w-4" />
                            <span>Invite a Friend</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {phase === "WAITING" && (
                <div className="absolute inset-0 flex flex-col items-center justify-center rounded-xl bg-[#090A0D]/82 backdrop-blur-md p-6 text-center">
                  <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/10 px-3 py-1 font-mono text-xs text-amber-300 animate-pulse">
                    <Bell className="h-3.5 w-3.5" />
                    WAITING FOR OPPONENT TO ACCEPT ({roomId})
                  </div>
                  <h2 className="text-xl sm:text-2xl font-bold text-white">
                    1v1 Challenge Sent
                  </h2>
                  <p className="mt-1.5 max-w-md text-xs text-slate-300">
                    The 3:00 timer is paused until your opponent clicks{" "}
                    <strong className="text-emerald-300">Accept</strong>. You&apos;ll
                    get a real-time notification the second they accept or
                    decline.
                  </p>
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      onClick={() => {
                        if (activeMatchId !== null) {
                          void handleCopyInvite();
                        } else if (roomId) {
                          const shortUrl = `${window.location.origin}/r/${roomId}`;
                          void navigator.clipboard.writeText(shortUrl);
                          pushToast("info", `Short invite copied: ${shortUrl}`);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-[#090A0D] hover:bg-emerald-400 cursor-pointer"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Copy Invite Link
                    </button>
                    <button
                      onClick={() => {
                        setPhase("IDLE");
                        setRoomId(null);
                        setIsRoomHost(false);
                      }}
                      className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-white/10 cursor-pointer"
                    >
                      Cancel Wait
                    </button>
                  </div>
                </div>
              )}

              {phase === "FINISHED" && (
                <div className="absolute inset-0 flex flex-col items-center justify-center rounded-xl bg-[#090A0D]/85 backdrop-blur-md p-6 text-center">
                  <span
                    className={`rounded-full px-3 py-1 font-mono text-xs font-bold ${
                      playerScore.totalScore > opponentScore.totalScore
                        ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                        : playerScore.totalScore === opponentScore.totalScore
                          ? "bg-amber-400/20 text-amber-300 border border-amber-400/40"
                          : "bg-rose-500/20 text-rose-300 border border-rose-500/40"
                    }`}
                  >
                    {playerScore.totalScore > opponentScore.totalScore
                      ? "VICTORY · +24 ELO · +150 XP"
                      : playerScore.totalScore === opponentScore.totalScore
                        ? "DRAW (TIE) · +10 ELO · +60 XP"
                        : "DEFEAT · -16 ELO · +40 XP"}
                  </span>
                  <h2 className="mt-2 text-2xl font-bold text-white">
                    {playerScore.totalScore > opponentScore.totalScore
                      ? `Well played, ${playerName}!`
                      : playerScore.totalScore === opponentScore.totalScore
                        ? `Dead even, ${playerName}!`
                        : `Tough round, ${playerName}`}{" "}
                    ({playerScore.totalScore} vs {opponentScore.totalScore})
                  </h2>
                  <p className="mt-1 font-mono text-xs text-slate-300">
                    Net PnL: {playerScore.netPnlUsd >= 0 ? "+" : ""}$
                    {playerScore.netPnlUsd.toFixed(2)} · Max Drawdown:{" "}
                    {playerScore.maxDrawdownPercent.toFixed(1)}% · Liquidations:{" "}
                    {player.liquidations}
                  </p>

                  {/* Publish Score On-Chain CTA */}
                  {!connected ? (
                    <div className="mt-4 flex flex-col items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3">
                      <p className="text-xs text-emerald-100">
                        Connect your Solana wallet to publish your profile &amp;
                        score on-chain!
                      </p>
                      <button
                        onClick={() => setWalletModalVisible(true)}
                        className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-xs font-bold text-[#090A0D] hover:bg-slate-200 cursor-pointer"
                      >
                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                        Connect Wallet to Publish On-Chain
                      </button>
                    </div>
                  ) : !myOnChainProfile ? (
                    <div className="mt-4 flex flex-col items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3">
                      <p className="text-xs text-emerald-100">
                        Wallet connected! Publish{" "}
                        <strong className="text-white">{playerName}</strong> to
                        the Solana Devnet Leaderboard.
                      </p>
                      <button
                        disabled={registerBusy}
                        onClick={() => void handleRegisterProfile(playerName)}
                        className="inline-flex items-center gap-2 rounded-lg bg-emerald-400 px-4 py-2 text-xs font-bold text-[#090A0D] hover:bg-emerald-300 disabled:opacity-50 cursor-pointer"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        {registerBusy
                          ? "Publishing On-Chain..."
                          : `Publish "${playerName}" On-Chain`}
                      </button>
                    </div>
                  ) : null}

                  <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                    {activeOnChainMatch &&
                      activeOnChainMatch.status === "Active" &&
                      publicKey?.toBase58() === activeOnChainMatch.authority &&
                      !settleTxSig && (
                        <button
                          disabled={settleBusy}
                          onClick={() =>
                            void handleSettleOnChainMatch(activeOnChainMatch)
                          }
                          className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-xs font-bold text-[#090A0D] hover:bg-amber-300 disabled:opacity-50 cursor-pointer"
                        >
                          <ShieldCheck className="h-4 w-4" />
                          {settleBusy
                            ? "Settling On-Chain..."
                            : "Settle On-Chain & Claim Pot"}
                        </button>
                      )}
                    {settleTxSig && (
                      <a
                        href={explorerTxUrl(settleTxSig, "devnet")}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-4 py-2.5 font-mono text-xs font-bold text-emerald-300 hover:bg-emerald-500/25"
                      >
                        Pot Settled On-Chain <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                    <button
                      onClick={() => void startMatch()}
                      className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-bold text-[#090A0D] hover:bg-emerald-400 cursor-pointer"
                    >
                      <RotateCcw className="h-4 w-4" />
                      Play Rematch
                    </button>
                    <a
                      href={`https://x.com/intent/tweet?text=${encodeURIComponent(
                        `Just scored ${playerScore.totalScore} pts (${playerScore.netPnlPercent >= 0 ? "+" : ""}${playerScore.netPnlPercent.toFixed(2)}% PnL, ${player.liquidations} liquidations) on Perps Arena! Think you can beat my score on @solana?`
                      )}&url=${encodeURIComponent("https://web-nu-six-0kxg1dmt07.vercel.app/")}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/15"
                    >
                      Share Score on X <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              )}
            </div>

            {/* Active Position Telemetry Strip */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-white/10 bg-[#111318] p-3">
                <div className="text-[11px] text-slate-400">Arena Equity</div>
                <div className="mt-0.5 font-mono text-base font-bold text-white tabular-nums">
                  ${playerEquity.toFixed(2)}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#111318] p-3">
                <div className="text-[11px] text-slate-400">Open Position</div>
                <div className="mt-0.5 font-mono text-base font-bold tabular-nums">
                  {player.position ? (
                    <span
                      className={
                        player.position.side === "LONG"
                          ? "text-emerald-400"
                          : "text-rose-400"
                      }
                    >
                      {player.position.side} {player.position.leverage}x
                    </span>
                  ) : (
                    <span className="text-slate-500">FLAT</span>
                  )}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#111318] p-3">
                <div className="text-[11px] text-slate-400">Unrealized PnL</div>
                <div
                  className={`mt-0.5 font-mono text-base font-bold tabular-nums ${
                    unrealized >= 0 ? "text-emerald-400" : "text-rose-400"
                  }`}
                >
                  {player.position
                    ? `${unrealized >= 0 ? "+" : ""}$${unrealized.toFixed(2)} (${unrealizedRoe.toFixed(1)}%)`
                    : "$0.00"}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#111318] p-3">
                <div className="text-[11px] text-slate-400">Max Drawdown</div>
                <div className="mt-0.5 font-mono text-base font-bold text-amber-400 tabular-nums">
                  {playerScore.maxDrawdownPercent.toFixed(2)}%
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Tactile Arcade Execution Panel */}
          <aside className="flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-[#111318] p-4">
            <div data-tour="controls" className="space-y-4">
              {/* Stake Toggle */}
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#090A0D] p-1 border border-white/10">
                <button
                  onClick={() => setStakeMode("PRACTICE")}
                  className={`rounded-lg py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                    stakeMode === "PRACTICE"
                      ? "bg-white text-[#090A0D]"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  Free Practice
                </button>
                <button
                  onClick={() => setStakeMode("STAKED")}
                  className={`rounded-lg py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                    stakeMode === "STAKED"
                      ? "bg-emerald-500 text-[#090A0D]"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  Staked (0.05 SOL)
                </button>
              </div>

              {stakeMode === "STAKED" && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-xs text-amber-200">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    <strong>Solana Devnet Mode:</strong> Stakes use real{" "}
                    <strong>Devnet SOL</strong> (free test SOL, zero real money
                    at risk) and settle on-chain in ~1s.{" "}
                    {!connected && "Connect Solflare/Phantom on Devnet. "}
                    <a
                      href="https://faucet.solana.com/"
                      target="_blank"
                      rel="noreferrer"
                      className="underline text-amber-100 hover:text-white"
                    >
                      Need Devnet SOL?
                    </a>
                  </span>
                </div>
              )}

              {matchTxSig && (
                <div className="space-y-2">
                  <a
                    href={explorerTxUrl(matchTxSig, "devnet")}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-mono text-emerald-300 hover:bg-emerald-500/15"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="h-4 w-4" />
                      0.05 SOL Escrowed On-Chain
                    </span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  {activeMatchId !== null && (
                    <button
                      onClick={() => void handleCopyInvite()}
                      className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-white hover:bg-white/10 transition-colors cursor-pointer"
                    >
                      {copiedInvite ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                          <span>1v1 Invite Link Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5 text-slate-300" />
                          <span>Copy 1v1 On-Chain Invite Link</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              )}

              {txError && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-300">
                  {txError}
                </div>
              )}

              {/* Live Price Display */}
              <div className="flex items-baseline justify-between border-b border-white/10 pb-3">
                <div>
                  <div className="font-mono text-xs text-slate-400">
                    {symbol} MARK
                  </div>
                  <div className="font-mono text-2xl font-bold text-white tabular-nums">
                    {currentPrice > 0
                      ? `$${currentPrice.toFixed(market.decimals)}`
                      : "—"}
                  </div>
                </div>
                <div className="text-right font-mono text-xs">
                  <div className="text-slate-400">Free Margin</div>
                  <div className="font-bold text-white">
                    ${player.balance.toFixed(0)} / $
                    {STARTING_BALANCE.toLocaleString()}
                  </div>
                </div>
              </div>

              {/* Leverage Selector */}
              <div>
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="font-semibold text-slate-300">Leverage</span>
                  <span className="font-mono text-amber-400 font-bold">
                    {leverage}x
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {([2, 5, 10, 20] as LeverageOption[]).map((lev) => (
                    <button
                      key={lev}
                      disabled={Boolean(player.position)}
                      onClick={() => setLeverage(lev)}
                      className={`rounded-lg border py-2 font-mono text-xs font-bold transition-colors cursor-pointer disabled:opacity-40 ${
                        leverage === lev
                          ? "border-amber-400 bg-amber-400/15 text-amber-300"
                          : "border-white/10 bg-[#090A0D] text-slate-300 hover:border-white/25"
                      }`}
                    >
                      {lev}x
                    </button>
                  ))}
                </div>
              </div>

              {/* Position Size Selector */}
              <div>
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="font-semibold text-slate-300">
                    Margin Allocation
                  </span>
                  <span className="font-mono text-slate-400">
                    {Math.round(sizeFraction * 100)}%
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {[0.25, 0.5, 1].map((frac) => (
                    <button
                      key={frac}
                      disabled={Boolean(player.position)}
                      onClick={() => setSizeFraction(frac)}
                      className={`rounded-lg border py-2 font-mono text-xs font-bold transition-colors cursor-pointer disabled:opacity-40 ${
                        sizeFraction === frac
                          ? "border-white bg-white/15 text-white"
                          : "border-white/10 bg-[#090A0D] text-slate-400 hover:text-white"
                      }`}
                    >
                      {Math.round(frac * 100)}%
                    </button>
                  ))}
                </div>
              </div>

              {/* Primary Execution Buttons */}
              {!player.position ? (
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <button
                    disabled={phase !== "LIVE" || currentPrice <= 0}
                    onClick={() => handleOpen("LONG")}
                    className="flex flex-col items-center justify-center gap-1 rounded-xl bg-emerald-500 py-4 text-sm font-black text-[#090A0D] shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 active:scale-[0.98] transition-all disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <TrendingUp className="h-5 w-5" />
                    <span>LONG {leverage}x</span>
                    <span className="hidden sm:inline font-mono text-[10px] opacity-70">[L]</span>
                  </button>
                  <button
                    disabled={phase !== "LIVE" || currentPrice <= 0}
                    onClick={() => handleOpen("SHORT")}
                    className="flex flex-col items-center justify-center gap-1 rounded-xl bg-rose-500 py-4 text-sm font-black text-white shadow-lg shadow-rose-500/20 hover:bg-rose-400 active:scale-[0.98] transition-all disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <TrendingDown className="h-5 w-5" />
                    <span>SHORT {leverage}x</span>
                    <span className="hidden sm:inline font-mono text-[10px] opacity-80">[S]</span>
                  </button>
                </div>
              ) : (
                <button
                  disabled={phase !== "LIVE"}
                  onClick={handleClose}
                  className={`w-full rounded-xl py-4 font-mono text-sm font-black transition-all active:scale-[0.98] cursor-pointer ${
                    unrealized >= 0
                      ? "bg-emerald-500 text-[#090A0D] hover:bg-emerald-400"
                      : "bg-rose-500 text-white hover:bg-rose-400"
                  }`}
                >
                  CLOSE {player.position.side} ({unrealized >= 0 ? "+" : ""}$
                  {unrealized.toFixed(2)}){" "}
                  <span className="hidden sm:inline opacity-75">[SPACE]</span>
                </button>
              )}
            </div>

            {/* Live Risk-Adjusted Score Card */}
            <div
              data-tour="risk-score"
              className="rounded-xl border border-white/10 bg-[#090A0D] p-3.5 font-mono text-xs"
            >
              <div className="flex items-center justify-between mb-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                  <Shield className="h-3.5 w-3.5 text-emerald-400" />
                  Risk-Adjusted Score
                </span>
                <span className="text-base font-bold text-emerald-400">
                  {playerScore.totalScore} pts
                </span>
              </div>
              <div className="space-y-1 text-[11px] text-slate-400">
                <div className="flex justify-between">
                  <span>PnL Contribution</span>
                  <span className="text-slate-200">
                    {Math.round(playerScore.netPnlPercent * 100)} pts
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Drawdown Penalty</span>
                  <span className="text-rose-400">
                    -{Math.round(playerScore.maxDrawdownPercent * 50)} pts
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Zero-Liq Survival Bonus</span>
                  <span className="text-emerald-400">
                    +{playerScore.survivalBonus} pts
                  </span>
                </div>
              </div>
            </div>
          </aside>
        </div>

        {/* BELOW THE FOLD: UNDER THE ARENA (Extra DeFi & Pro Features) */}
        <div data-tour="under-arena">
          <UnderArenaDrawer
            activeSymbol={symbol}
            liveMarkets={liveMarkets}
            onSelectSymbol={handleSelectSymbol}
            playerName={playerName}
            opponentName={opponentName}
            playerScore={playerScore.totalScore}
            opponentScore={opponentScore.totalScore}
            trades={player.trades}
            coachReport={coachReport}
            coachLoading={coachLoading}
            onRequestCoach={() =>
              void requestCoach(player, currentPrice, opponentScore.totalScore)
            }
            leaderboard={leaderboard}
            leaderboardLoading={leaderboardLoading}
            onRefreshLeaderboard={() => void refreshLeaderboard()}
            onRegisterProfile={(handle) => void handleRegisterProfile(handle)}
            defaultHandle={customName}
            registerBusy={registerBusy}
            hasOnChainProfile={Boolean(myOnChainProfile)}
            walletConnected={connected}
            onPlaceSpectatorPick={(side, amt) =>
              void handleSpectatorPick(side, amt)
            }
            spectatorPool={spectatorPool}
            spectatorBusy={spectatorBusy}
            onChainMatchActive={activeMatchId !== null}
            onChainMatchSettled={activeOnChainMatch?.status === "Settled"}
            onClaimSpectatorWinnings={() => void handleClaimSpectatorWinnings()}
            claimBusy={claimBusy}
            claimTxSig={claimTxSig}
            txError={txError}
            onChainMatches={onChainMatches}
            matchesLoading={matchesLoading}
            onRefreshMatches={() => void refreshMatches()}
            onJoinLobbyMatch={(m) => void handleJoinLobbyMatch(m)}
            onSpectateLobbyMatch={handleSpectateLobbyMatch}
            onSettleLobbyMatch={(m) => void handleSettleOnChainMatch(m)}
            onCancelLobbyMatch={(m) => void handleCancelOnChainMatch(m)}
            connectedWallet={publicKey?.toBase58() ?? null}
            settleBusy={settleBusy}
          />
        </div>
      </main>

      <HowToPlayModal
        open={showGuide}
        onClose={closeGuide}
        onStartMatch={() => void startMatch()}
        onStartTour={() => setShowTour(true)}
        playerName={customName || myOnChainProfile?.handle || ""}
        onChangePlayerName={updateCustomName}
      />

      <GuidedTour
        active={showTour}
        onClose={() => setShowTour(false)}
        onFinishAndPlay={() => void startMatch()}
      />

      {/* Real-Time Challenge Notification Toast */}
      {toast && (
        <div
          role="status"
          className={`fixed right-4 top-20 z-50 flex max-w-sm items-start gap-3 rounded-2xl border px-4 py-3 shadow-2xl backdrop-blur-md transition-all ${
            toast.tone === "success"
              ? "border-emerald-400/50 bg-[#0B2219]/95 text-emerald-100"
              : toast.tone === "danger"
                ? "border-rose-500/50 bg-[#260D13]/95 text-rose-100"
                : "border-amber-400/40 bg-[#181611]/95 text-amber-100"
          }`}
        >
          <Bell className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="text-xs font-semibold leading-relaxed">
            {toast.message}
          </p>
          <button
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="rounded p-0.5 opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

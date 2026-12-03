# PERPS ARENA — Product Requirements Document (PRD)

**Product:** Perps Arena  
**Tagline:** *Trade like an esports pro. Settle on Solana.*  
**Category:** Consumer Fintech Gaming / Competitive Perps & Prediction Arena  
**Platform:** Web application (mobile-first, responsive)  
**Target Event:** Solana Perps & Prediction Markets Hackathon (Submissions close Dec 8, 2026)  
**Stack:** Next.js (TypeScript) · Anchor (Rust / Solana) · Pyth Hermes Live Feeds · OrbitFlare / Helius RPC · AI Match Coach  

---

## 1. Executive Summary

**Perps Arena** turns perpetual futures trading into a fast, interactive, head-to-head esports game on Solana—with real on-chain settlement and pro DeFi tools built cleanly underneath the game.

Instead of dropping users into an intimidating order-book terminal, Perps Arena drops them straight into a **3-minute live Quick Match** driven by real-time Solana Pyth price feeds (`SOL`, `BTC`, `ETH`, `WIF`). Players go Long, Short, or Flat with controlled leverage while racing an opponent's live PnL bar and managing a glowing on-chart liquidation line.

Beneath the arcade-clean game HUD sits the **"Under the Arena"** DeFi layer:
- **On-Chain Escrowed Stakes & Settlement** (Solana Anchor program)
- **Live Spectator Predictions** (bet on which player wins an active match)
- **Live Solana Perps Pulse** (real funding rates, volatility, and 1-click bridge to live Solana perps)
- **AI Match Coach** (instant post-match breakdown of entries, exits, and risk discipline)

**Core Philosophy:** *Play in 5 seconds. Compete on real Solana market data. Settle on-chain.*

---

## 2. Problem & Opportunity

1. **Perps UX is hostile to everyday consumers:** Order books, funding math, and margin ratios scare away 95% of Solana wallet users.
2. **Paper-trading apps have no stakes or excitement:** Pure simulators lack real-time competition, social adrenaline, or on-chain proof of skill.
3. **Why Solana:** Sub-second finality, sub-cent transaction fees, live Pyth oracle feeds, and seamless wallet UX (Solflare/Phantom) make 3-minute micro-staked trading duels and live spectator predictions economically viable only on Solana.

---

## 3. Two-Layer Product Architecture ("Game on Top, DeFi Underneath")

### Layer 1: Above the Fold — The Arena (Interactive Game HUD)
Zero clutter, instant comprehension:
- **Live 60fps Price Chart** powered by Pyth Hermes real-time ticks (`SOL/USD`, `BTC/USD`, `ETH/USD`).
- **Visual Liquidation Line** rendered directly on the chart so leverage risk is immediately tangible.
- **Tactile Arcade Controls:** Big `LONG` / `SHORT` / `CLOSE` buttons + Leverage selector (`2x`, `5x`, `10x`, `20x`) + Quick Size (`25%`, `50%`, `100%`).
- **Esports Broadcast Header:** `03:00` match countdown, Live Opponent PnL Race Bar, Player Rank badge, and real-time **Risk-Adjusted Arena Score**.
- **5-Second Onboarding:**
  - **Instant Practice Mode:** Zero wallet funding needed; play immediately against a live opponent or an AI Ghost Trader (ensuring solo players & judges *always* get an instant match).
  - **On-Chain Staked Arena (Devnet/Mainnet):** Connect Solflare/Phantom → lock micro-stake into the Solana Anchor Escrow PDA → winner takes the pot automatically on settlement.

### Layer 2: Below the Fold — "Under the Arena" (Extra DeFi & Pro Features)
Clean tabbed drawer directly below the live game canvas:
1. **Spectator Predictions:** Live match odds where spectators back Player A or Player B to win the round (backed by on-chain pool / `$PREDICT` pm-AMM compatible design).
2. **Live Solana Perps Pulse:** Real-time SOL/BTC/ETH perpetual market telemetry (24h change, funding rate, volatility regime) + 1-click **"Mirror on Live Perps"** handoff.
3. **AI Match Coach & Trade Replay:** Post-match timeline of every entry/exit with an AI-generated risk & execution critique (*no financial advice—purely educational execution & risk feedback*).
4. **On-Chain Proof & Global Leaderboard:** Verified match hashes (clickable Solana Explorer links), ELO ratings, daily streaks, and seasonal ranks.

---

## 4. Core Gameplay & Risk-Adjusted Scoring

### Match Rules (Quick Match — 3 Minutes)
- Both players start with `$10,000` virtual arena margin for the 3-minute session.
- Both trade the exact same live Pyth price stream simultaneously.
- Real perpetual mechanics apply: entry price, unrealized/realized PnL, dynamic liquidation price based on leverage, and simulated taker fee (`0.05%`) to prevent spam-clicking.
- If a position hits its liquidation line, it is force-closed with a liquidation penalty.

### Transparent Scoring Formula
Designed to reward **skill and risk management**, not reckless 100x coin-flipping:

$$\text{Arena Score} = (\text{Net PnL \%} \times 100) - (\text{Max Drawdown \%} \times 50) + \text{Survival Bonus}$$

- **Survival Bonus:** `+25 pts` for completing the match with zero liquidations.
- **Liquidation Penalty:** `-75 pts` per liquidation event.
- **XP & ELO:** Winners earn `+150 XP` + ELO gain; losers still earn `+40 XP` for completing a match with positive risk discipline.

### Rank Progression
1. **Rookie** (`0 – 499 XP`)
2. **Scout** (`500 – 1,499 XP`)
3. **Analyst** (`1,500 – 3,499 XP`)
4. **Strategist** (`3,500 – 6,999 XP`)
5. **Veteran** (`7,000 – 11,999 XP`)
6. **Elite** (`12,000 – 19,999 XP`)
7. **Grandmaster** (`20,000+ XP`)

---

## 5. Solana On-Chain Architecture (Anchor / Rust)

Program: `perps_arena` (Solana Devnet for Hackathon Demo)

### Accounts
1. **`PlayerProfile` (PDA: `["profile", wallet]`)**
   - `authority: Pubkey`
   - `username: String`
   - `elo: u32` (starts at `1000`)
   - `xp: u64`
   - `wins: u32`, `losses: u32`, `streak: u16`
2. **`MatchEscrow` (PDA: `["match", match_id]`)**
   - `match_id: u64`
   - `asset_symbol: String` (e.g. `"SOL-PERP"`)
   - `player_a: Pubkey`, `player_b: Pubkey`
   - `stake_lamports: u64`
   - `status: MatchStatus` (`Open`, `Active`, `Settled`, `Cancelled`)
   - `winner: Option<Pubkey>`
   - `score_a: i64`, `score_b: i64`
   - `settled_at: i64`
3. **`SpectatorPool` (PDA: `["spectator", match_id]`)**
   - Tracks total lamports backed on `player_a` vs. `player_b` and allows proportional winner claims after `MatchEscrow` settles.

### Core Instructions
- `init_profile(username)` — Creates on-chain player identity.
- `create_match(match_id, asset_symbol, stake_lamports)` — Player A creates & funds match escrow.
- `join_match(match_id)` — Player B matches stake; match transitions to `Active`.
- `place_spectator_bet(match_id, pick_player_a, amount)` — Spectators back a player during the match.
- `settle_match(match_id, winner, score_a, score_b)` — Authority settles match, transfers escrow pot to winner, updates both players' on-chain `elo`, `xp`, `wins/losses`, and unlocks spectator payouts.
- `claim_spectator_winnings(match_id)` — Winning spectators claim their share of the spectator pool.

---

## 6. Visual & UX Direction

**Theme:** Modern Esports Broadcast HUD (inspired by FACEIT / Valorant HUD meets Phoenix Trade)
- **Background:** Matte Obsidian (`#090A0D`), Elevated Card (`#111318`), Subtle `1px` Hairline Borders (`rgba(255,255,255,0.08)`).
- **Signal Colors:**
  - Long / Profit / Win: Acid Emerald (`#22C55E`)
  - Short / Loss / Liquidation: Signal Coral (`#F43F5E`)
  - Rank / Streak / XP: Warm Amber (`#F59E0B`)
  - Primary Accent: Crisp Ice White (`#F8FAFC`)
- **Typography:** Clean geometric sans (`Space Grotesk` / `Inter`) + tabular monospace (`JetBrains Mono`) for all live prices, countdowns, and PnL ticks.

---

## 7. Hackathon MVP Scope (Dec 3 – Dec 8, 2026)

### In Scope (Must Ship & Work End-to-End)
1. **Landing → Instant Play Flow:** 1-click "Play Practice Match" or "Connect Wallet & Stake" (Solflare/Phantom via Solana Wallet Adapter).
2. **Live 3-Minute Quick Match Arena:** Real-time Pyth price stream (`SOL/USD`, `BTC/USD`, `ETH/USD`), Long/Short/Close, leverage slider, live liquidation line, PnL & Risk-Adjusted Score, AI Ghost opponent fallback + 1v1 lobby support.
3. **Daily Challenge Mode:** Fixed-objective daily scenario (e.g., *"Finish positive on SOL-PERP with <5% max drawdown"*).
4. **Solana Anchor Program (Devnet):** Deployed `perps_arena` program with real `init_profile`, `create_match`, `join_match`, `settle_match`, and `place_spectator_bet` transactions verifiable on Solana Explorer.
5. **"Under the Arena" Drawer:**
   - Live Spectator Prediction panel
   - Live Solana Perps Telemetry bar
   - **AI Post-Match Coach** (analyzes your actual match trades)
   - Global Leaderboard & On-Chain Match History
6. **Deployed Live Demo + Public GitHub + 2-Minute Demo Video.**

### Phase 2 (Post-Hackathon Roadmap)
- Dedicated Rust/Axum high-frequency matchmaking cluster
- Team Arena & 16-player Knockout Championships
- Compressed NFT (cNFT) seasonal trophies
- Direct 1-click execution routing to Drift / Jupiter Perps / `$PREDICT` pm-AMM on Mainnet

---

## 8. 5-Day Execution Plan

- **Day 1 (Dec 3):** Scaffold Next.js + Anchor workspace, build live Pyth price feed hook, build core Perp Simulation Engine & Risk-Adjusted Scoring math.
- **Day 2 (Dec 4):** Build the Esports Arena UI (60fps live canvas chart with entry & liquidation lines, Long/Short/Close controls, opponent race bar, AI Ghost opponent, post-match results modal).
- **Day 3 (Dec 5):** Write, test, and deploy Solana Anchor `perps_arena` program to Devnet (escrow, settlement, profiles, spectator bets) + wire Solflare/Phantom Wallet Adapter.
- **Day 4 (Dec 6):** Build the "Under the Arena" tabs (Spectator Predictions, Live Solana Perps Pulse, AI Match Coach API, Daily Challenge, Global Leaderboard).
- **Day 5 (Dec 7–8):** Polish animations/sound/mobile responsiveness, deploy to Vercel, test end-to-end on Devnet, record 2-minute demo video, submit before **Dec 8, 4:00 PM ET**.

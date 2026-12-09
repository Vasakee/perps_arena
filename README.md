# Perps Arena

**Trade like an esports pro. Settle on Solana.**

> **Live Demo:** https://web-nu-six-0kxg1dmt07.vercel.app/  
> **Solana Perps & Prediction Markets Hackathon Submission**  
> A consumer-first, 3-minute head-to-head perpetual futures esports game on Solana—featuring capped-risk on-chain staked duels, live spectator prediction pools, real-time perpetuals market feeds, and an AI execution coach built cleanly underneath the game.

---

## Live Solana Devnet Deployment

| Artifact | Address / Signature | Explorer |
| :--- | :--- | :--- |
| **Anchor Program ID** | `9jWzcHiJP3Bx85V35zAxFedNtPgegb4pg5MqfxoSGLuC` | [View Program on Solana Explorer](https://explorer.solana.com/address/9jWzcHiJP3Bx85V35zAxFedNtPgegb4pg5MqfxoSGLuC?cluster=devnet) |
| **Devnet Deploy Tx** | `5Cfxms6kbuZ78ygsCamJVJCoRL41KqGmCzjgPzCQAsTCECm5RVSqLdYHoKu9sjyypzVgSNCgWNjtc9PY3LqS1JLC` | [View Deploy Tx](https://explorer.solana.com/tx/5Cfxms6kbuZ78ygsCamJVJCoRL41KqGmCzjgPzCQAsTCECm5RVSqLdYHoKu9sjyypzVgSNCgWNjtc9PY3LqS1JLC?cluster=devnet) |
| **Verified `settle_match` Tx** | `3DusisQjZ3SX4mcuocKd5CBL16RUfSRAEprHFHo24anKATj6jDgokK9EPYsAaRSoM2JFtZSpgQ6wCYLcoreSGhK5` | [View Settlement Payout Tx](https://explorer.solana.com/tx/3DusisQjZ3SX4mcuocKd5CBL16RUfSRAEprHFHo24anKATj6jDgokK9EPYsAaRSoM2JFtZSpgQ6wCYLcoreSGhK5?cluster=devnet) |
| **Verified `place_spectator_bet` Tx** | `4jXpnVr2LfHLdETrvngmYutUXP6uQMSAJsZGE95wqZkVPZXjRwj2hm95Ws4MnNNygAq3LwT6aJ3S7DsiVYzAbVDa` | [View Spectator Bet Tx](https://explorer.solana.com/tx/4jXpnVr2LfHLdETrvngmYutUXP6uQMSAJsZGE95wqZkVPZXjRwj2hm95Ws4MnNNygAq3LwT6aJ3S7DsiVYzAbVDa?cluster=devnet) |
| **Verified `claim_spectator_winnings` Tx** | `2ZDnYxvXzc1SRgoHbSNP4cBBKRxtUdeEwCUh8Wy2pK3YoKzye5WmtuDUbjHyMAqDCtPPmDEo9hUuiYN5Yxy5SjCv` | [View Spectator Claim Tx](https://explorer.solana.com/tx/2ZDnYxvXzc1SRgoHbSNP4cBBKRxtUdeEwCUh8Wy2pK3YoKzye5WmtuDUbjHyMAqDCtPPmDEo9hUuiYN5Yxy5SjCv?cluster=devnet) |
| **Latest Settled Match (`SOL-PERP`, `0xn3n` vs `pyper`)** | `46qK4QQ1DQWW1xWktnoFYEPunqDoP7Krt5jogkByUGJ5hgfi9tFD5LPqag91KEBFEvPnBHvW3Vumx7bYEEuJiFsA` | [View Settlement Tx](https://explorer.solana.com/tx/46qK4QQ1DQWW1xWktnoFYEPunqDoP7Krt5jogkByUGJ5hgfi9tFD5LPqag91KEBFEvPnBHvW3Vumx7bYEEuJiFsA?cluster=devnet) |
| **Latest Settled Match (`ETH-PERP`, `pyper` vs `Clade`)** | `5aLdGJhnf943vkeZdkd8t7B3yCoysr6WYbYvLW5YCNdvUW9r9fyB2YUPnC5Ehk35NSdMci3FwT4dBUX9y3p4URwk` | [View Settlement Tx](https://explorer.solana.com/tx/5aLdGJhnf943vkeZdkd8t7B3yCoysr6WYbYvLW5YCNdvUW9r9fyB2YUPnC5Ehk35NSdMci3FwT4dBUX9y3p4URwk?cluster=devnet) |
| **Latest Settled Match (`BTC-PERP`, `Clade` vs `0xn3n`)** | `5yGGcCK9qbm6WqYrW3wfmCuRDjHc8zcNy5DaL4Q3AyDrs8yFV4WYrcnVjGMgwSy6zbw8o7JjrVEFR59qrxPRMgNh` | [View Settlement Tx](https://explorer.solana.com/tx/5yGGcCK9qbm6WqYrW3wfmCuRDjHc8zcNy5DaL4Q3AyDrs8yFV4WYrcnVjGMgwSy6zbw8o7JjrVEFR59qrxPRMgNh?cluster=devnet) |
| **Live Devnet State** | **9** unique `PlayerProfile` wallets · **10** `MatchEscrow` PDAs (**8 Settled**, **2 Open**) | Live in **Devnet Lobby** & **Leaderboard** |
| **Cluster** | Solana Devnet (`4.5.0-rc.1`, SBPF `v3`) | — |

---

## 1. The Problem & Our Solution

### Why Most Solana Users Never Touch Perps
- **Hostile UX for Everyday Consumers:** Order books, funding rate math, and margin ratios intimidate 95% of wallet users.
- **Expensive Learning Curve:** Beginners routinely lose hundreds of dollars on their first leveraged trade because they don't intuitively feel how fast 10x–20x leverage hits a liquidation price.
- **Slow Prediction Markets:** Traditional prediction markets often lock capital for days or weeks on slow-resolving events.

### The Perps Arena Solution (Perps + Prediction Markets in One Loop)
Perps Arena wraps real perpetuals mechanics inside a **3-minute competitive PvP game** settled on Solana:
1. **Capped-Risk Perps PvP:** Players compete on real-time perpetuals price feeds (`SOL-PERP`, `BTC-PERP`, `ETH-PERP`, `WIF-PERP`) in either **Free Practice** or **0.05 SOL Staked On-Chain Matches**. Your maximum financial exposure is strictly capped at your match stake (`0.05 SOL`), while you build real muscle memory managing leverage, drawdown, and a glowing red on-chart liquidation line.
2. **Skill-Based Risk Scoring:** Reckless 20x gambling is penalized via drawdown and liquidation deductions; disciplined trading earns a Survival Bonus.
3. **3-Minute Live Spectator Prediction Markets:** Every on-chain duel automatically initializes a `SpectatorPool` PDA on Solana Devnet, letting spectators bet SOL on which trader will win the 3-minute round.
4. **Verifiable On-Chain Track Record:** Player profiles, ELO ratings, XP, win/loss records, streaks, and match escrows live transparently on Solana Devnet.

---

## 2. Two-Layer Product Design ("Game on Top, DeFi Underneath")

### Above the Fold — The Esports Arena HUD
- **60fps High-DPI Canvas Chart (`ArenaChart.tsx`):** Driven by live WebSocket perpetuals ticks and real 1-minute historical candles—zero `Math.random()` price simulation.
- **Live Visual Risk Lines:** Dashed white **Entry Price** badge and pulsing coral **Liquidation (LIQ)** line rendered directly on the chart.
- **Trade Timeline Markers:** Upward emerald triangles for `LONG` entries, downward coral triangles for `SHORT` entries, and color-coded exit rings (profit / loss / liquidation).
- **Opponent Race Bar:** Live tug-of-war bar comparing your Risk-Adjusted Arena Score and Net PnL % against your opponent in real time.
- **Esports Controls & Hotkeys:** Tactile `LONG` (`L`), `SHORT` (`S`), and `CLOSE` (`Space`) execution with selectable leverage (`2x`, `5x`, `10x`, `20x`) and margin allocation (`25%`, `50%`, `100%`).
- **Arcade Audio & Onboarding:** Zero-dependency Web Audio API sound effects (with a navbar mute toggle), a **How to Play Guide**, and a **5-step Interactive Spotlight Demo Tour**.

### Below the Fold — "Under the Arena" (5 Live Tabs)
1. **Live Devnet Lobby:** Decodes real `MatchEscrow` PDAs from Solana Devnet (`Open`, `Active`, `Settled`) with 1-click **Join (`join_match`)**, **Bet**, **Settle (`settle_match`)**, and Solana Explorer links.
2. **On-Chain Leaderboard:** Decodes real `PlayerProfile` PDAs from Solana Devnet (zero placeholder rows) + built-in **`Register On-Chain`** (`init_profile`) form.
3. **Live Perps Pulse:** Real-time mark prices, 24h % change, live 1h funding rates, and USD Open Interest for `SOL`, `BTC`, `ETH`, and `WIF`, plus direct links to Drift Perps and Jupiter Perps.
4. **Spectator Predictions:** Live odds bar read directly from the active match's `SpectatorPool` PDA on Devnet, with real wallet signing for `place_spectator_bet`.
5. **AI Match Coach (`/api/coach`):** Post-match execution and risk analysis grading your leverage discipline, win rate, drawdown, best trade, and biggest leak.

---

## 3. Scoring Formula & Rank Progression

### Transparent Risk-Adjusted Arena Score
Every match starts both traders with `$10,000` in arena margin and applies a `0.05%` taker fee + dynamic maintenance-margin liquidation thresholds:

```text
Arena Score = (Net PnL % × 100) − (Max Drawdown % × 50) + Survival Bonus − Liquidation Penalty
```

- **Survival Bonus:** `+25 pts` for finishing the match with zero liquidations.
- **Liquidation Penalty:** `−75 pts` per liquidation event.
- **On-Chain Progression (`settle_match`):**
  - **Winner:** `+24 ELO`, `+150 XP`, `+1 Win`, `+1 Streak`
  - **Loser:** `−16 ELO` (floor `100`), `+40 XP`, `+1 Loss`, Streak reset to `0`

### Rank Tiers
| Tier | XP Threshold |
| :--- | :--- |
| **Rookie** | `0 – 499 XP` |
| **Scout** | `500 – 1,499 XP` |
| **Analyst** | `1,500 – 3,499 XP` |
| **Strategist** | `3,500 – 6,999 XP` |
| **Veteran** | `7,000 – 11,999 XP` |
| **Elite** | `12,000 – 19,999 XP` |
| **Grandmaster** | `20,000+ XP` |

---

## 4. Architecture & Solana Anchor Program

```mermaid
flowchart LR
    U["Player / Spectator (Solflare / Phantom)"] --> W["Next.js 16 Web App (TypeScript + Canvas HUD)"]
    W -->|"Live WebSocket (allMids)"| M["Real-Time Perpetuals Feed"]
    W -->|"REST (/api/markets & /candles)"| M
    W -->|"POST /api/coach"| C["AI Execution & Risk Coach"]
    W -->|"Signed Devnet Txs + PDA Reads"| S["Solana Devnet: perps_arena Anchor Program"]
    S --> P["PlayerProfile PDA (ELO, XP, W/L, Streak)"]
    S --> E["MatchEscrow PDA (1v1 Lamport Stake Pot)"]
    S --> B["SpectatorPool & Ticket PDAs (Prediction Market)"]
```

### On-Chain Accounts (`anchor/programs/perps_arena/src/lib.rs`)

| Account | PDA Seeds | Stored Fields |
| :--- | :--- | :--- |
| **`PlayerProfile`** | `["profile", authority]` | `authority`, `username`, `elo`, `xp`, `wins`, `losses`, `streak`, `bump` |
| **`MatchEscrow`** | `["match", match_id_le_bytes]` | `match_id`, `authority`, `asset_symbol`, `player_a`, `player_b`, `stake_lamports`, `status`, `winner`, `score_a`, `score_b`, `created_at`, `settled_at`, `bump` |
| **`SpectatorPool`** | `["spectator", match_id_le_bytes]` | `match_id`, `total_a`, `total_b`, `bump` |
| **`SpectatorTicket`** | `["ticket", match_id_le_bytes, spectator]` | `match_id`, `spectator`, `pick_player_a`, `amount`, `claimed`, `bump` |

### Instructions
- **`init_profile(username)`** — Creates a player's verifiable on-chain identity starting at `1000 ELO` and `0 XP`.
- **`create_match(match_id, asset_symbol, stake_lamports)`** — Player A escrows SOL into `MatchEscrow` and initializes `SpectatorPool`.
- **`join_match(match_id)`** — Player B deposits matching stake; transitions match from `Open` → `Active`.
- **`place_spectator_bet(match_id, pick_player_a, amount)`** — Spectators lock SOL into `SpectatorPool` and receive a `SpectatorTicket` PDA.
- **`settle_match(match_id, winner, score_a, score_b)`** — Transfers `2 × stake_lamports` from escrow to the winner, records final scores, and updates both players' on-chain `PlayerProfile` PDAs (if registered).
- **`claim_spectator_winnings(match_id)`** — Winning spectators claim their proportional share of the `SpectatorPool` once the match is settled.

---

## 5. Zero Simulated Data Guarantee

Every figure displayed in Perps Arena is backed by live external or on-chain sources:
- **Prices & Candles:** Streamed live via WebSocket (`wss://api.hyperliquid.xyz/ws` `allMids`) and `/api/markets/candles` (no synthetic random-walk generators).
- **Funding Rates & Open Interest:** Fetched live from `/api/markets` every 3 seconds.
- **Leaderboard:** Decoded directly from Solana Devnet `PlayerProfile` PDAs via `getProgramAccounts` + native browser `DataView`.
- **Match Lobby & Spectator Pool:** Decoded directly from Solana Devnet `MatchEscrow` and `SpectatorPool` PDAs.

---

## 6. Repository Structure

```text
perps-arena/
├── PRD.md                                  # Hackathon Product Requirements Document
├── README.md                               # Project documentation
├── anchor/                                 # Solana Anchor (Rust) workspace
│   ├── Anchor.toml                         # Devnet & localnet configuration
│   └── programs/perps_arena/src/lib.rs     # Escrow, Profiles, Spectator Pool & Settlement
└── web/                                    # Next.js 16 (App Router + TypeScript + Tailwind v4)
    └── src/
        ├── app/
        │   ├── layout.tsx                  # WalletContextProvider + Space Grotesk / JetBrains Mono
        │   ├── page.tsx                    # Main Arena entry
        │   ├── icon.svg                    # Custom crossed-swords SVG favicon
        │   └── api/
        │       ├── coach/route.ts          # AI Execution & Risk Coach API
        │       └── markets/                # Live perpetuals telemetry & 1m candle endpoints
        ├── components/
        │   ├── PerpsArenaApp.tsx           # Full esports HUD, match engine & Devnet tx flows
        │   ├── ArenaChart.tsx              # 60fps Canvas chart with LIQ line & trade markers
        │   ├── UnderArenaDrawer.tsx        # 5-tab Pro & DeFi layer below the game
        │   ├── GuidedTour.tsx              # 5-step interactive spotlight walkthrough
        │   ├── HowToPlayModal.tsx          # First-visit quick-start guide
        │   └── WalletContextProvider.tsx   # Solana Wallet Adapter (Solflare & Phantom)
        └── lib/
            ├── perp-engine.ts              # Leverage, liquidation, scoring & ghost opponent math
            ├── pyth.ts                     # Live market & candle client helpers
            ├── sfx.ts                      # Zero-dependency Web Audio arcade SFX engine
            └── solana.ts                   # Anchor instruction builders & DataView PDA decoders
```

---

## 7. Local Development & Deployment

### Prerequisites
- Node.js `v20+` and `pnpm`
- *(Optional, for Anchor contract changes)* Rust, Solana CLI `4.0+`, Anchor CLI `0.31+`

### Run the Web App Locally
```bash
cd web
pnpm install
pnpm dev
```
Open `http://localhost:3000`.

### Environment Variables (`web/.env.local`)
```bash
# Optional: plug in a dedicated Helius or OrbitFlare Solana Devnet RPC
NEXT_PUBLIC_SOLANA_RPC_URL=https://api.devnet.solana.com
```

### Build & Deploy the Anchor Program (Solana Devnet)
```bash
cd anchor
cargo-build-sbf --manifest-path programs/perps_arena/Cargo.toml --sbf-out-dir target/deploy --arch v3
solana program deploy --url devnet --program-id target/deploy/perps_arena-keypair.json target/deploy/perps_arena.so
```

---

## 8. Judge Testing Walkthrough (2 Minutes)

1. **Interactive Onboarding:** Click **`Demo Tour`** in the top header for a 5-step guided spotlight tour of the HUD.
2. **Instant Free Practice:** Click **`Start 3:00 Match`**, select `5x` or `10x` leverage, press **`L`** (Long) or **`S`** (Short), watch the glowing **Entry** and red **LIQ** lines appear on the live chart, then press **`Space`** to close and plot your trade markers.
3. **Register On-Chain (Solana Devnet):** Connect **Solflare** or **Phantom** (switched to Devnet), open **On-Chain Leaderboard**, enter a handle, and click **`Register On-Chain`** → inspect your minted `PlayerProfile` PDA on Solana Explorer.
4. **Create & Share a Staked 1v1 Match:** Switch to **`Staked (0.05 SOL)`** → click **`Stake 0.05 SOL & Play`** → sign `create_match` → copy the **1v1 Invite Link** (or view the match immediately in **Live Devnet Lobby**).
5. **Spectator Bet & AI Coach:** Open **Spectator Predictions** to place an on-chain `place_spectator_bet` tx, finish the round, and click **AI Match Coach** for your execution grade and risk breakdown.

---

## 9. Post-Hackathon Roadmap

- Dedicated Rust/Axum high-frequency WebSocket matchmaking cluster for 16-player knockout tournaments
- Direct 1-click live order routing into Drift Perps, Jupiter Perps, and `$PREDICT` pm-AMM on Solana Mainnet
- Compressed NFT (cNFT) seasonal trophies and verified social share cards (Solana Blinks)

# Perps Arena

**Trade like an esports pro. Settle on Solana.**

Built for the **Solana Perps & Prediction Markets Hackathon**, Perps Arena turns perpetual futures into fast, capped-risk 3-minute PvP duels powered by live **Pyth Network** price feeds—with an on-chain **Spectator Prediction Market** and pro Solana DeFi tools built cleanly underneath the game.

---

## Live Solana Devnet Deployment

- **Program ID:** [`9jWzcHiJP3Bx85V35zAxFedNtPgegb4pg5MqfxoSGLuC`](https://explorer.solana.com/address/9jWzcHiJP3Bx85V35zAxFedNtPgegb4pg5MqfxoSGLuC?cluster=devnet)
- **Deploy Signature:** [`5Cfxms6kbuZ78ygsCamJVJCoRL41KqGmCzjgPzCQAsTCECm5RVSqLdYHoKu9sjyypzVgSNCgWNjtc9PY3LqS1JLC`](https://explorer.solana.com/tx/5Cfxms6kbuZ78ygsCamJVJCoRL41KqGmCzjgPzCQAsTCECm5RVSqLdYHoKu9sjyypzVgSNCgWNjtc9PY3LqS1JLC?cluster=devnet)

---

## Why Perps Arena?

1. **Capped-Risk Perps Onboarding:** 95% of Solana wallet users avoid perpetual DEXs because order books and liquidation math are intimidating. Perps Arena lets anyone build real trading muscle memory in **Free Practice** or **0.05 SOL Staked 1v1 Matches** with a visible on-chart red Liquidation Line.
2. **Skill Over Degen Gambling:** Matches are scored using a transparent **Risk-Adjusted Arena Score**:
   `Arena Score = (Net PnL % × 100) − (Max Drawdown % × 50) + Survival Bonus (+25) − Liquidation Penalty (−75)`
3. **Perps + Prediction Markets in One Loop:** Every active 3-minute duel spawns an on-chain `SpectatorPool` PDA so spectators can bet SOL on which trader wins the round.
4. **"Under the Arena" Pro Layer:** Right below the esports HUD sit 4 tabs:
   - **Spectator Predictions** (live pool odds + Devnet `place_spectator_bet`)
   - **Solana Perps Pulse** (live Pyth feeds for `SOL`, `BTC`, `ETH`, `WIF` + direct Drift/Jupiter Perps links)
   - **AI Match Coach** (`/api/coach` execution & risk grade after every match)
   - **On-Chain Leaderboard** (ELO, win streaks, and clickable Solana Explorer proofs)

---

## Architecture

- **`anchor/`** — Solana Anchor (Rust) smart contract (`perps_arena`)
  - `init_profile` — On-chain player ELO, XP, wins/losses, streak
  - `create_match` & `join_match` — 1v1 lamport escrow PDAs + shareable `?match=` invite links
  - `place_spectator_bet` & `claim_spectator_winnings` — On-chain spectator prediction pool
  - `settle_match` — Authoritative pot payout & on-chain ELO/XP update
- **`web/`** — Next.js 16 (TypeScript + Tailwind v4) + Solana Wallet Adapter (Solflare & Phantom) + Pyth Hermes live price feeds + 60fps Canvas HUD with keyboard hotkeys (`L`, `S`, `Space`) & interactive 5-step Guided Tour.

---

## Run Locally

```bash
cd web
pnpm install
pnpm dev
```

Open `http://localhost:3000`, click **Demo Tour** for the 5-step interactive walkthrough, or connect **Solflare / Phantom (Devnet)** to stake `0.05 SOL` and share a 1v1 invite link.

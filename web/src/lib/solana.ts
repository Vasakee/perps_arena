import {
  Connection,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import type { SendTransactionOptions } from "@solana/wallet-adapter-base";
import bs58 from "bs58";

export const PERPS_ARENA_PROGRAM_ID = new PublicKey(
  "9jWzcHiJP3Bx85V35zAxFedNtPgegb4pg5MqfxoSGLuC"
);

export const SOLANA_RPC_ENDPOINT =
  process.env.NEXT_PUBLIC_SOLANA_RPC_URL || "https://api.devnet.solana.com";

// Exact 8-byte Anchor instruction discriminators from target/idl/perps_arena.json
const DISC = {
  init_profile: Uint8Array.from([210, 162, 212, 95, 95, 186, 89, 119]),
  create_match: Uint8Array.from([107, 2, 184, 145, 70, 142, 17, 165]),
  join_match: Uint8Array.from([244, 8, 47, 130, 192, 59, 179, 44]),
  place_spectator_bet: Uint8Array.from([55, 208, 18, 231, 14, 163, 75, 83]),
  settle_match: Uint8Array.from([71, 124, 117, 96, 191, 217, 116, 24]),
  cancel_match: Uint8Array.from([142, 136, 247, 45, 92, 112, 180, 83]),
  claim_spectator_winnings: Uint8Array.from([
    133, 219, 38, 53, 215, 4, 146, 8,
  ]),
} as const;

// Exact 8-byte Anchor account discriminators from target/idl/perps_arena.json
const ACCOUNT_DISC = {
  PlayerProfile: Uint8Array.from([82, 226, 99, 87, 164, 130, 181, 80]),
  MatchEscrow: Uint8Array.from([41, 253, 245, 149, 7, 243, 203, 139]),
  SpectatorPool: Uint8Array.from([8, 229, 168, 64, 124, 207, 105, 6]),
} as const;

function encodeU64LE(value: bigint): Buffer {
  const bytes = new Uint8Array(8);
  new DataView(bytes.buffer).setBigUint64(0, value, true);
  return Buffer.from(bytes);
}

function encodeI64LE(value: bigint): Buffer {
  const bytes = new Uint8Array(8);
  new DataView(bytes.buffer).setBigInt64(0, value, true);
  return Buffer.from(bytes);
}

function encodeString(value: string): Buffer {
  const strBytes = new TextEncoder().encode(value);
  const out = new Uint8Array(4 + strBytes.length);
  new DataView(out.buffer).setUint32(0, strBytes.length, true);
  out.set(strBytes, 4);
  return Buffer.from(out);
}

export function deriveProfilePda(authority: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("profile"), authority.toBuffer()],
    PERPS_ARENA_PROGRAM_ID
  );
}

export function deriveMatchEscrowPda(matchId: bigint): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("match"), encodeU64LE(matchId)],
    PERPS_ARENA_PROGRAM_ID
  );
}

export function deriveSpectatorPoolPda(matchId: bigint): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("spectator"), encodeU64LE(matchId)],
    PERPS_ARENA_PROGRAM_ID
  );
}

export function deriveSpectatorTicketPda(
  matchId: bigint,
  spectator: PublicKey
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("ticket"), encodeU64LE(matchId), spectator.toBuffer()],
    PERPS_ARENA_PROGRAM_ID
  );
}

export function buildInitProfileIx(
  authority: PublicKey,
  username: string
): TransactionInstruction {
  const [profile] = deriveProfilePda(authority);
  const data = Buffer.concat([
    Buffer.from(DISC.init_profile),
    encodeString(username),
  ]);

  return new TransactionInstruction({
    programId: PERPS_ARENA_PROGRAM_ID,
    keys: [
      { pubkey: authority, isSigner: true, isWritable: true },
      { pubkey: profile, isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data,
  });
}

export function buildCreateMatchIx(
  playerA: PublicKey,
  authority: PublicKey,
  matchId: bigint,
  assetSymbol: string,
  stakeLamports: bigint
): TransactionInstruction {
  const [matchEscrow] = deriveMatchEscrowPda(matchId);
  const [spectatorPool] = deriveSpectatorPoolPda(matchId);
  const data = Buffer.concat([
    Buffer.from(DISC.create_match),
    encodeU64LE(matchId),
    encodeString(assetSymbol),
    encodeU64LE(stakeLamports),
  ]);

  return new TransactionInstruction({
    programId: PERPS_ARENA_PROGRAM_ID,
    keys: [
      { pubkey: playerA, isSigner: true, isWritable: true },
      { pubkey: authority, isSigner: false, isWritable: false },
      { pubkey: matchEscrow, isSigner: false, isWritable: true },
      { pubkey: spectatorPool, isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data,
  });
}

export function buildJoinMatchIx(
  playerB: PublicKey,
  matchId: bigint
): TransactionInstruction {
  const [matchEscrow] = deriveMatchEscrowPda(matchId);
  const data = Buffer.concat([
    Buffer.from(DISC.join_match),
    encodeU64LE(matchId),
  ]);

  return new TransactionInstruction({
    programId: PERPS_ARENA_PROGRAM_ID,
    keys: [
      { pubkey: playerB, isSigner: true, isWritable: true },
      { pubkey: matchEscrow, isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data,
  });
}

export function buildCancelMatchIx(
  playerA: PublicKey,
  matchId: bigint
): TransactionInstruction {
  const [matchEscrow] = deriveMatchEscrowPda(matchId);
  const [spectatorPool] = deriveSpectatorPoolPda(matchId);
  const data = Buffer.concat([
    Buffer.from(DISC.cancel_match),
    encodeU64LE(matchId),
  ]);

  return new TransactionInstruction({
    programId: PERPS_ARENA_PROGRAM_ID,
    keys: [
      { pubkey: playerA, isSigner: true, isWritable: true },
      { pubkey: matchEscrow, isSigner: false, isWritable: true },
      { pubkey: spectatorPool, isSigner: false, isWritable: false },
    ],
    data,
  });
}

export function buildPlaceSpectatorBetIx(
  spectator: PublicKey,
  matchId: bigint,
  pickPlayerA: boolean,
  amountLamports: bigint
): TransactionInstruction {
  const [matchEscrow] = deriveMatchEscrowPda(matchId);
  const [spectatorPool] = deriveSpectatorPoolPda(matchId);
  const [spectatorTicket] = deriveSpectatorTicketPda(matchId, spectator);

  const data = Buffer.concat([
    Buffer.from(DISC.place_spectator_bet),
    encodeU64LE(matchId),
    Buffer.from([pickPlayerA ? 1 : 0]),
    encodeU64LE(amountLamports),
  ]);

  return new TransactionInstruction({
    programId: PERPS_ARENA_PROGRAM_ID,
    keys: [
      { pubkey: spectator, isSigner: true, isWritable: true },
      { pubkey: matchEscrow, isSigner: false, isWritable: false },
      { pubkey: spectatorPool, isSigner: false, isWritable: true },
      { pubkey: spectatorTicket, isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data,
  });
}

export function buildClaimSpectatorWinningsIx(
  spectator: PublicKey,
  matchId: bigint
): TransactionInstruction {
  const [matchEscrow] = deriveMatchEscrowPda(matchId);
  const [spectatorPool] = deriveSpectatorPoolPda(matchId);
  const [spectatorTicket] = deriveSpectatorTicketPda(matchId, spectator);

  const data = Buffer.concat([
    Buffer.from(DISC.claim_spectator_winnings),
    encodeU64LE(matchId),
  ]);

  return new TransactionInstruction({
    programId: PERPS_ARENA_PROGRAM_ID,
    keys: [
      { pubkey: spectator, isSigner: true, isWritable: true },
      { pubkey: matchEscrow, isSigner: false, isWritable: false },
      { pubkey: spectatorPool, isSigner: false, isWritable: true },
      { pubkey: spectatorTicket, isSigner: false, isWritable: true },
    ],
    data,
  });
}

export async function buildSettleMatchIx(
  connection: Connection,
  authority: PublicKey,
  matchId: bigint,
  playerA: PublicKey,
  playerB: PublicKey,
  winner: PublicKey,
  scoreA: bigint,
  scoreB: bigint
): Promise<TransactionInstruction> {
  const [matchEscrow] = deriveMatchEscrowPda(matchId);
  const [profileAPda] = deriveProfilePda(playerA);
  const [profileBPda] = deriveProfilePda(playerB);

  const [infoA, infoB] = await Promise.all([
    connection.getAccountInfo(profileAPda),
    connection.getAccountInfo(profileBPda),
  ]);

  const data = Buffer.concat([
    Buffer.from(DISC.settle_match),
    encodeU64LE(matchId),
    winner.toBuffer(),
    encodeI64LE(scoreA),
    encodeI64LE(scoreB),
  ]);

  return new TransactionInstruction({
    programId: PERPS_ARENA_PROGRAM_ID,
    keys: [
      { pubkey: authority, isSigner: true, isWritable: false },
      { pubkey: matchEscrow, isSigner: false, isWritable: true },
      { pubkey: winner, isSigner: false, isWritable: true },
      // Anchor Option<Account>: pass programId when account doesn't exist
      {
        pubkey: infoA ? profileAPda : PERPS_ARENA_PROGRAM_ID,
        isSigner: false,
        isWritable: Boolean(infoA),
      },
      {
        pubkey: infoB ? profileBPda : PERPS_ARENA_PROGRAM_ID,
        isSigner: false,
        isWritable: Boolean(infoB),
      },
    ],
    data,
  });
}

export interface OnChainMatch {
  pda: string;
  matchId: bigint;
  authority: string;
  assetSymbol: string;
  playerA: string;
  playerB: string;
  stakeSol: number;
  status: "Open" | "Active" | "Settled" | "Cancelled";
  winner: string | null;
  scoreA: number;
  scoreB: number;
  createdAt: number;
}

const MATCH_STATUS_MAP: OnChainMatch["status"][] = [
  "Open",
  "Active",
  "Settled",
  "Cancelled",
];

/**
 * Fetches all real MatchEscrow PDAs directly from our deployed Solana Devnet program.
 */
export async function fetchOnChainMatches(
  connection: Connection
): Promise<OnChainMatch[]> {
  const accounts = await connection.getProgramAccounts(PERPS_ARENA_PROGRAM_ID, {
    filters: [
      {
        memcmp: {
          offset: 0,
          bytes: bs58.encode(ACCOUNT_DISC.MatchEscrow),
        },
      },
    ],
  });

  const decoder = new TextDecoder();
  const matches: OnChainMatch[] = [];

  for (const { pubkey, account } of accounts) {
    try {
      const u8 = new Uint8Array(account.data);
      const view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
      let offset = 8; // skip discriminator
      const matchId = view.getBigUint64(offset, true);
      offset += 8;
      const authority = new PublicKey(u8.subarray(offset, offset + 32)).toBase58();
      offset += 32;
      const strLen = view.getUint32(offset, true);
      offset += 4;
      const assetSymbol = decoder.decode(u8.subarray(offset, offset + strLen));
      offset += strLen;
      const playerA = new PublicKey(u8.subarray(offset, offset + 32)).toBase58();
      offset += 32;
      const playerB = new PublicKey(u8.subarray(offset, offset + 32)).toBase58();
      offset += 32;
      const stakeLamports = Number(view.getBigUint64(offset, true));
      offset += 8;
      const statusIdx = u8[offset] ?? 0;
      offset += 1;
      const hasWinner = u8[offset] === 1;
      offset += 1;
      let winner: string | null = null;
      if (hasWinner) {
        winner = new PublicKey(u8.subarray(offset, offset + 32)).toBase58();
        offset += 32;
      }
      const scoreA = Number(view.getBigInt64(offset, true));
      offset += 8;
      const scoreB = Number(view.getBigInt64(offset, true));
      offset += 8;
      const createdAt = Number(view.getBigInt64(offset, true));

      matches.push({
        pda: pubkey.toBase58(),
        matchId,
        authority,
        assetSymbol,
        playerA,
        playerB,
        stakeSol: stakeLamports / LAMPORTS_PER_SOL,
        status: MATCH_STATUS_MAP[statusIdx] ?? "Open",
        winner,
        scoreA,
        scoreB,
        createdAt,
      });
    } catch (err) {
      console.error("Failed to decode MatchEscrow:", err);
    }
  }

  return matches.sort((a, b) => b.createdAt - a.createdAt);
}

export interface OnChainProfile {
  pda: string;
  authority: string;
  username: string;
  elo: number;
  xp: number;
  wins: number;
  losses: number;
  streak: number;
}

/**
 * Fetches all real PlayerProfile PDAs directly from our deployed Solana Devnet program.
 */
export async function fetchOnChainProfiles(
  connection: Connection
): Promise<OnChainProfile[]> {
  const accounts = await connection.getProgramAccounts(PERPS_ARENA_PROGRAM_ID, {
    filters: [
      {
        memcmp: {
          offset: 0,
          bytes: bs58.encode(ACCOUNT_DISC.PlayerProfile),
        },
      },
    ],
  });

  const profiles: OnChainProfile[] = [];
  const decoder = new TextDecoder();
  for (const { pubkey, account } of accounts) {
    try {
      const u8 = new Uint8Array(account.data);
      const view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
      let offset = 8; // skip Anchor 8-byte discriminator
      const authority = new PublicKey(u8.subarray(offset, offset + 32)).toBase58();
      offset += 32;
      const strLen = view.getUint32(offset, true);
      offset += 4;
      const username = decoder.decode(u8.subarray(offset, offset + strLen));
      offset += strLen;
      const elo = view.getUint32(offset, true);
      offset += 4;
      const xp = Number(view.getBigUint64(offset, true));
      offset += 8;
      const wins = view.getUint32(offset, true);
      offset += 4;
      const losses = view.getUint32(offset, true);
      offset += 4;
      const streak = view.getUint16(offset, true);

      profiles.push({
        pda: pubkey.toBase58(),
        authority,
        username,
        elo,
        xp,
        wins,
        losses,
        streak,
      });
    } catch (err) {
      console.error("Failed to decode PlayerProfile:", err);
    }
  }

  return profiles.sort((a, b) => b.elo - a.elo || b.xp - a.xp);
}

/**
 * Reads the real on-chain SpectatorPool PDA balances for an active Devnet match.
 */
export async function fetchOnChainSpectatorPool(
  connection: Connection,
  matchId: bigint
): Promise<{ playerSol: number; opponentSol: number } | null> {
  try {
    const [poolPda] = deriveSpectatorPoolPda(matchId);
    const info = await connection.getAccountInfo(poolPda);
    if (!info || info.data.length < 32) return null;
    const u8 = new Uint8Array(info.data);
    const view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    // 8 (disc) + 8 (match_id) + 8 (total_a) + 8 (total_b)
    const totalA = Number(view.getBigUint64(16, true)) / LAMPORTS_PER_SOL;
    const totalB = Number(view.getBigUint64(24, true)) / LAMPORTS_PER_SOL;
    return { playerSol: totalA, opponentSol: totalB };
  } catch {
    return null;
  }
}

/**
 * Safely prepares blockhash + feePayer, checks Devnet SOL balance,
 * sends via Wallet Adapter, and confirms on Solana Devnet.
 */
export async function sendAndConfirmArenaTx(
  connection: Connection,
  publicKey: PublicKey,
  sendTransaction: (
    tx: Transaction,
    connection: Connection,
    options?: SendTransactionOptions
  ) => Promise<string>,
  instruction: TransactionInstruction,
  minSolRequired = 0.005
): Promise<string> {
  const balanceLamports = await connection.getBalance(publicKey, "confirmed");
  const balanceSol = balanceLamports / LAMPORTS_PER_SOL;
  if (balanceSol < minSolRequired) {
    throw new Error(
      `Insufficient Devnet SOL (${balanceSol.toFixed(4)} SOL). Make sure your wallet is switched to Solana Devnet and claim free test SOL at faucet.solana.com.`
    );
  }

  const { blockhash, lastValidBlockHeight } =
    await connection.getLatestBlockhash("confirmed");

  const tx = new Transaction({
    feePayer: publicKey,
    blockhash,
    lastValidBlockHeight,
  }).add(instruction);

  // Pre-simulate to surface clear on-chain Anchor errors instead of opaque WalletSendTransactionError
  const sim = await connection.simulateTransaction(tx);
  if (sim.value.err) {
    const logs = sim.value.logs?.slice(-3).join(" | ") || "";
    throw new Error(
      `On-chain simulation failed: ${JSON.stringify(sim.value.err)}${logs ? ` — ${logs}` : ""}`
    );
  }

  const signature = await sendTransaction(tx, connection, {
    skipPreflight: false,
    preflightCommitment: "confirmed",
  });

  await connection.confirmTransaction(
    { signature, blockhash, lastValidBlockHeight },
    "confirmed"
  );

  return signature;
}

export function explorerTxUrl(signature: string, cluster = "devnet"): string {
  return `https://explorer.solana.com/tx/${signature}?cluster=${cluster}`;
}

export function explorerAddressUrl(address: string, cluster = "devnet"): string {
  return `https://explorer.solana.com/address/${address}?cluster=${cluster}`;
}

export function shortenAddress(addr: string, chars = 4): string {
  if (!addr || addr.length <= chars * 2 + 2) return addr;
  return `${addr.slice(0, chars)}…${addr.slice(-chars)}`;
}

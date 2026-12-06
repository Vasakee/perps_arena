import { NextResponse } from "next/server";

export interface RoomPlayerSnapshot {
  id: string;
  name: string;
  score: number;
  netPnlPercent: number;
  positionLabel: string; // e.g. "LONG 10x" | "SHORT 5x" | "FLAT"
  liquidations: number;
  updatedAt: number;
}

export interface ArenaRoomState {
  roomId: string;
  asset: string;
  startedAt: number | null;
  players: Record<string, RoomPlayerSnapshot>;
  updatedAt: number;
}

// Persist across Next.js HMR reloads in dev
const globalStore = globalThis as unknown as {
  __perpsArenaRooms?: Map<string, ArenaRoomState>;
};
const rooms = globalStore.__perpsArenaRooms ?? new Map<string, ArenaRoomState>();
globalStore.__perpsArenaRooms = rooms;

function pruneOldRooms() {
  const cutoff = Date.now() - 30 * 60 * 1000; // 30 minutes
  for (const [id, room] of rooms.entries()) {
    if (room.updatedAt < cutoff) {
      rooms.delete(id);
    }
  }
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ matchId: string }> }
) {
  pruneOldRooms();
  const { matchId } = await context.params;
  const room = rooms.get(matchId);
  if (!room) {
    return NextResponse.json({ room: null });
  }
  return NextResponse.json({ room });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ matchId: string }> }
) {
  pruneOldRooms();
  const { matchId } = await context.params;

  try {
    const body = (await req.json()) as {
      asset?: string;
      startNow?: boolean;
      player: Omit<RoomPlayerSnapshot, "updatedAt">;
    };

    const now = Date.now();
    let room = rooms.get(matchId);
    if (!room) {
      room = {
        roomId: matchId,
        asset: body.asset || "SOL-PERP",
        startedAt: body.startNow ? now : null,
        players: {},
        updatedAt: now,
      };
      rooms.set(matchId, room);
    }

    if (body.startNow && !room.startedAt) {
      room.startedAt = now;
    }
    if (body.asset) {
      room.asset = body.asset;
    }

    room.players[body.player.id] = {
      ...body.player,
      updatedAt: now,
    };
    room.updatedAt = now;

    return NextResponse.json({ room });
  } catch {
    return NextResponse.json(
      { error: "Invalid room update payload" },
      { status: 400 }
    );
  }
}

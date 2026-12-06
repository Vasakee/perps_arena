import { NextResponse } from "next/server";

export type RoomStatus = "WAITING" | "ACCEPTED" | "DECLINED" | "LEFT";

export interface RoomPlayerSnapshot {
  id: string;
  name: string;
  score: number;
  netPnlPercent: number;
  positionLabel: string;
  liquidations: number;
  updatedAt: number;
}

export interface ArenaRoomState {
  roomId: string;
  asset: string;
  hostId: string;
  hostName: string;
  status: RoomStatus;
  startedAt: number | null;
  respondedBy: string | null;
  leftBy: string | null;
  players: Record<string, RoomPlayerSnapshot>;
  updatedAt: number;
}

const globalStore = globalThis as unknown as {
  __perpsArenaRooms?: Map<string, ArenaRoomState>;
};
const rooms = globalStore.__perpsArenaRooms ?? new Map<string, ArenaRoomState>();
globalStore.__perpsArenaRooms = rooms;

function pruneOldRooms() {
  const cutoff = Date.now() - 30 * 60 * 1000;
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
      action?: "create" | "accept" | "decline" | "leave" | "sync";
      player: Omit<RoomPlayerSnapshot, "updatedAt">;
    };

    const now = Date.now();
    let room = rooms.get(matchId);

    if (!room) {
      room = {
        roomId: matchId,
        asset: body.asset || "SOL-PERP",
        hostId: body.player.id,
        hostName: body.player.name,
        status: "WAITING",
        startedAt: null,
        respondedBy: null,
        leftBy: null,
        players: {},
        updatedAt: now,
      };
      rooms.set(matchId, room);
    }

    if (body.asset) {
      room.asset = body.asset;
    }

    if (body.action === "accept") {
      if (room.hostId === body.player.id) {
        return NextResponse.json(
          {
            error:
              "You cannot join your own 1v1 invite link. Share this link with a friend or open it with a different wallet.",
          },
          { status: 400 }
        );
      }
      room.status = "ACCEPTED";
      room.startedAt = room.startedAt ?? now;
      room.respondedBy = body.player.name;
    } else if (body.action === "decline") {
      room.status = "DECLINED";
      room.respondedBy = body.player.name;
    } else if (body.action === "leave") {
      room.status = "LEFT";
      room.leftBy = body.player.name;
    }

    // Only register/update player snapshot when not declining or leaving
    if (body.action !== "decline" && body.action !== "leave") {
      room.players[body.player.id] = {
        ...body.player,
        updatedAt: now,
      };
    }

    room.updatedAt = now;
    return NextResponse.json({ room });
  } catch {
    return NextResponse.json(
      { error: "Invalid room update payload" },
      { status: 400 }
    );
  }
}

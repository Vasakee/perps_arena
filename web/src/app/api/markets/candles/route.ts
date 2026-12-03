import { NextResponse } from "next/server";

const ALLOWED = new Set(["SOL", "BTC", "ETH", "WIF"]);

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const coin = (searchParams.get("coin") || "SOL").toUpperCase();
  if (!ALLOWED.has(coin)) {
    return NextResponse.json({ error: "Unsupported coin" }, { status: 400 });
  }

  try {
    // Use real server epoch by requesting a wide recent window (last 90 minutes)
    // Note: Hyperliquid accepts startTime=0 or a past timestamp and returns recent candles up to endTime
    const res = await fetch("https://api.hyperliquid.xyz/info", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "candleSnapshot",
        req: {
          coin,
          interval: "1m",
          startTime: 1700000000000,
          endTime: 1900000000000,
        },
      }),
      cache: "no-store",
    });

    if (!res.ok) {
      return NextResponse.json({ candles: [] }, { status: 502 });
    }

    const raw = (await res.json()) as Array<{
      t: number;
      c: string;
    }>;

    // Take the most recent 60 real 1-minute closes
    const recent = raw.slice(-60).map((c) => ({
      time: c.t,
      price: Number(c.c),
      source: "live" as const,
    }));

    return NextResponse.json({ coin, candles: recent });
  } catch {
    return NextResponse.json({ coin, candles: [] }, { status: 500 });
  }
}

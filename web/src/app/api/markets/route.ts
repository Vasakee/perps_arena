import { NextResponse } from "next/server";

export interface LivePerpMarket {
  symbol: "SOL-PERP" | "BTC-PERP" | "ETH-PERP" | "WIF-PERP";
  base: "SOL" | "BTC" | "ETH" | "WIF";
  name: string;
  markPrice: number;
  oraclePrice: number;
  prevDayPrice: number;
  change24hPercent: number;
  fundingRateHourly: number; // decimal, e.g. 0.0000125 = 0.00125%/hr
  openInterestBase: number;
  openInterestUsd: number;
  dayVolumeUsd: number;
  decimals: number;
}

const META_MAP: Record<
  "SOL" | "BTC" | "ETH" | "WIF",
  { symbol: LivePerpMarket["symbol"]; name: string; decimals: number }
> = {
  SOL: { symbol: "SOL-PERP", name: "Solana", decimals: 3 },
  BTC: { symbol: "BTC-PERP", name: "Bitcoin", decimals: 2 },
  ETH: { symbol: "ETH-PERP", name: "Ethereum", decimals: 2 },
  WIF: { symbol: "WIF-PERP", name: "dogwifhat", decimals: 5 },
};

export async function GET() {
  try {
    const res = await fetch("https://api.hyperliquid.xyz/info", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "metaAndAssetCtxs" }),
      cache: "no-store",
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: "Upstream market feed unavailable" },
        { status: 502 }
      );
    }

    const data = (await res.json()) as [
      { universe: Array<{ name: string }> },
      Array<{
        markPx: string;
        oraclePx: string;
        funding: string;
        openInterest: string;
        prevDayPx: string;
        dayNtlVlm: string;
      }>,
    ];

    const universe = data[0]?.universe ?? [];
    const ctxs = data[1] ?? [];
    const markets: Partial<Record<LivePerpMarket["symbol"], LivePerpMarket>> = {};

    for (let i = 0; i < universe.length; i++) {
      const name = universe[i]?.name as keyof typeof META_MAP;
      const meta = META_MAP[name];
      const ctx = ctxs[i];
      if (!meta || !ctx) continue;

      const markPrice = Number(ctx.markPx);
      const oraclePrice = Number(ctx.oraclePx);
      const prevDayPrice = Number(ctx.prevDayPx);
      const fundingRateHourly = Number(ctx.funding);
      const openInterestBase = Number(ctx.openInterest);
      const dayVolumeUsd = Number(ctx.dayNtlVlm);
      const change24hPercent =
        prevDayPrice > 0 ? ((markPrice - prevDayPrice) / prevDayPrice) * 100 : 0;

      markets[meta.symbol] = {
        symbol: meta.symbol,
        base: name,
        name: meta.name,
        markPrice,
        oraclePrice,
        prevDayPrice,
        change24hPercent,
        fundingRateHourly,
        openInterestBase,
        openInterestUsd: openInterestBase * markPrice,
        dayVolumeUsd,
        decimals: meta.decimals,
      };
    }

    return NextResponse.json({
      source: "hyperliquid-live-perps",
      timestamp: Date.now(),
      markets,
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to fetch live perp markets" },
      { status: 500 }
    );
  }
}

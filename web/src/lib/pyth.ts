export type MarketSymbol = "SOL-PERP" | "BTC-PERP" | "ETH-PERP" | "WIF-PERP";

export interface MarketConfig {
  symbol: MarketSymbol;
  name: string;
  base: "SOL" | "BTC" | "ETH" | "WIF";
  decimals: number;
}

export const MARKETS: Record<MarketSymbol, MarketConfig> = {
  "SOL-PERP": {
    symbol: "SOL-PERP",
    name: "Solana",
    base: "SOL",
    decimals: 3,
  },
  "BTC-PERP": {
    symbol: "BTC-PERP",
    name: "Bitcoin",
    base: "BTC",
    decimals: 2,
  },
  "ETH-PERP": {
    symbol: "ETH-PERP",
    name: "Ethereum",
    base: "ETH",
    decimals: 2,
  },
  "WIF-PERP": {
    symbol: "WIF-PERP",
    name: "dogwifhat",
    base: "WIF",
    decimals: 5,
  },
};

export interface LiveMarketTelemetry {
  symbol: MarketSymbol;
  base: "SOL" | "BTC" | "ETH" | "WIF";
  name: string;
  markPrice: number;
  oraclePrice: number;
  prevDayPrice: number;
  change24hPercent: number;
  fundingRateHourly: number;
  openInterestBase: number;
  openInterestUsd: number;
  dayVolumeUsd: number;
  decimals: number;
}

export interface PriceTick {
  time: number; // unix ms
  price: number;
  source: "live";
}

export async function fetchLiveMarkets(): Promise<
  Partial<Record<MarketSymbol, LiveMarketTelemetry>>
> {
  try {
    const res = await fetch("/api/markets", { cache: "no-store" });
    if (!res.ok) return {};
    const data = (await res.json()) as {
      markets?: Partial<Record<MarketSymbol, LiveMarketTelemetry>>;
    };
    return data.markets ?? {};
  } catch {
    return {};
  }
}

export async function fetchLiveCandles(
  coin: "SOL" | "BTC" | "ETH" | "WIF"
): Promise<PriceTick[]> {
  try {
    const res = await fetch(`/api/markets/candles?coin=${coin}`, {
      cache: "no-store",
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { candles?: PriceTick[] };
    return data.candles ?? [];
  } catch {
    return [];
  }
}

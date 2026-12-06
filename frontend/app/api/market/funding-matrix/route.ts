import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const TTL_MS = 30_000; // 30s memory cache

export interface FundingMatrixItem {
  symbol: string;
  markPrice: number;
  indexPrice: number;
  basisPct: number;
  fundingRatePct: number; // e.g. 0.01 means +0.01% per 8h
  annualizedPct: number; // fundingRatePct * 3 * 365
  nextFundingTime: number;
  change24h: number;
  quoteVolume24h: number;
  bias: "SHORT_SQUEEZE" | "OVERHEATED_LONG" | "NEUTRAL";
}

export interface FundingMatrixPayload {
  items: FundingMatrixItem[];
  avgFundingPct: number;
  negativeCount: number;
  shortSqueezeCount: number;
  overheatedLongCount: number;
  nextFundingTime: number;
  generatedAt: number;
}

interface PremiumIndexRaw {
  symbol: string;
  markPrice: string;
  indexPrice: string;
  lastFundingRate: string;
  nextFundingTime: number;
}

interface FuturesTickerRaw {
  symbol: string;
  priceChangePercent: string;
  quoteVolume: string;
}

let cache: { at: number; data: FundingMatrixPayload } | null = null;

export async function GET() {
  const now = Date.now();
  if (cache && now - cache.at < TTL_MS) {
    return NextResponse.json(cache.data);
  }

  try {
    const [premRes, tickRes] = await Promise.all([
      fetch("https://fapi.binance.com/fapi/v1/premiumIndex", { cache: "no-store" }),
      fetch("https://fapi.binance.com/fapi/v1/ticker/24hr", { cache: "no-store" }),
    ]);

    if (!premRes.ok || !tickRes.ok) {
      if (cache) return NextResponse.json(cache.data);
      return NextResponse.json({ error: "Binance Futures verisi alınamadı" }, { status: 503 });
    }

    const premRows = (await premRes.json()) as PremiumIndexRaw[];
    const tickRows = (await tickRes.json()) as FuturesTickerRaw[];

    const tickMap = new Map<string, { change24h: number; vol: number }>();
    for (const t of tickRows) {
      if (!t.symbol.endsWith("USDT")) continue;
      tickMap.set(t.symbol, {
        change24h: parseFloat(t.priceChangePercent) || 0,
        vol: parseFloat(t.quoteVolume) || 0,
      });
    }

    const combined: FundingMatrixItem[] = [];
    for (const p of premRows) {
      if (!p.symbol.endsWith("USDT")) continue;
      const tick = tickMap.get(p.symbol);
      if (!tick || tick.vol < 5_000_000) continue; // filter dead/illiquid contracts

      const markPrice = parseFloat(p.markPrice) || 0;
      const indexPrice = parseFloat(p.indexPrice) || markPrice;
      const fundingRatePct = (parseFloat(p.lastFundingRate) || 0) * 100;
      const basisPct = indexPrice > 0 ? ((markPrice - indexPrice) / indexPrice) * 100 : 0;
      const annualizedPct = fundingRatePct * 3 * 365;

      const bias: FundingMatrixItem["bias"] =
        fundingRatePct <= -0.015
          ? "SHORT_SQUEEZE"
          : fundingRatePct >= 0.03
          ? "OVERHEATED_LONG"
          : "NEUTRAL";

      combined.push({
        symbol: p.symbol,
        markPrice,
        indexPrice,
        basisPct,
        fundingRatePct,
        annualizedPct,
        nextFundingTime: p.nextFundingTime,
        change24h: tick.change24h,
        quoteVolume24h: tick.vol,
        bias,
      });
    }

    // Keep top 48 most liquid futures contracts
    const items = combined.sort((a, b) => b.quoteVolume24h - a.quoteVolume24h).slice(0, 48);

    const avgFundingPct =
      items.length > 0 ? items.reduce((s, i) => s + i.fundingRatePct, 0) / items.length : 0;
    const negativeCount = items.filter((i) => i.fundingRatePct < 0).length;
    const shortSqueezeCount = items.filter((i) => i.bias === "SHORT_SQUEEZE").length;
    const overheatedLongCount = items.filter((i) => i.bias === "OVERHEATED_LONG").length;
    const nextFundingTime = items[0]?.nextFundingTime ?? 0;

    const payload: FundingMatrixPayload = {
      items,
      avgFundingPct,
      negativeCount,
      shortSqueezeCount,
      overheatedLongCount,
      nextFundingTime,
      generatedAt: now,
    };

    cache = { at: now, data: payload };
    return NextResponse.json(payload);
  } catch {
    if (cache) return NextResponse.json(cache.data);
    return NextResponse.json({ error: "Futures bağlantı hatası" }, { status: 503 });
  }
}

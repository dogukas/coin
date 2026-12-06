import { NextResponse } from "next/server";

// Binance + MEXC spot fiyatları için izole sunucu tarafı proxy + bellek içi TTL cache.
// Önce Binance kanalından okur; Binance'te olmayan semboller için izole MEXC kanalına bakar.

export const dynamic = "force-dynamic";

const TTL_MS = 5_000;
const MAX_SYMBOLS = 60;
const SYMBOL_RE = /^[A-Z0-9]{2,20}$/;

interface ExchangePriceRow {
  symbol: string;
  price: string;
}

let binanceCache: { at: number; map: Record<string, number> } | null = null;
let mexcCache: { at: number; map: Record<string, number> } | null = null;

async function loadBinancePrices(): Promise<Record<string, number> | null> {
  const endpoints = [
    "https://data-api.binance.vision/api/v3/ticker/price",
    "https://api.binance.com/api/v3/ticker/price",
  ];
  for (const url of endpoints) {
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) continue;
      const rows = (await res.json()) as ExchangePriceRow[];
      if (!Array.isArray(rows)) continue;
      const map: Record<string, number> = {};
      for (const r of rows) {
        const p = parseFloat(r.price);
        if (Number.isFinite(p) && p > 0) map[r.symbol] = p;
      }
      if (Object.keys(map).length > 0) return map;
    } catch {
      // sıradaki endpoint
    }
  }
  return null;
}

async function loadMexcPrices(): Promise<Record<string, number> | null> {
  try {
    const res = await fetch("https://api.mexc.com/api/v3/ticker/price", {
      cache: "no-store",
      headers: {
        Accept: "application/json",
        "User-Agent": "crypto-bot-mexc/1.0",
      },
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as ExchangePriceRow[];
    if (!Array.isArray(rows)) return null;
    const map: Record<string, number> = {};
    for (const r of rows) {
      const p = parseFloat(r.price);
      if (Number.isFinite(p) && p > 0) map[r.symbol] = p;
    }
    return Object.keys(map).length > 0 ? map : null;
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const symbols = (searchParams.get("symbols") ?? "")
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter((s) => SYMBOL_RE.test(s))
    .slice(0, MAX_SYMBOLS);

  if (symbols.length === 0) {
    return NextResponse.json({ prices: {}, sources: {}, stale: false });
  }

  const now = Date.now();
  let stale = false;
  if (!binanceCache || now - binanceCache.at > TTL_MS) {
    const fresh = await loadBinancePrices();
    if (fresh) {
      binanceCache = { at: now, map: fresh };
    } else if (binanceCache) {
      stale = true;
    }
  }

  const prices: Record<string, number> = {};
  const sources: Record<string, "BINANCE" | "MEXC"> = {};
  const missing: string[] = [];

  for (const s of symbols) {
    const bp = binanceCache?.map[s];
    if (bp !== undefined) {
      prices[s] = bp;
      sources[s] = "BINANCE";
    } else {
      missing.push(s);
    }
  }

  // Binance'te bulunmayan coinler için izole MEXC kanalından fiyat çek
  if (missing.length > 0) {
    if (!mexcCache || now - mexcCache.at > TTL_MS) {
      const freshMexc = await loadMexcPrices();
      if (freshMexc) {
        mexcCache = { at: now, map: freshMexc };
      } else if (mexcCache) {
        stale = true;
      }
    }
    for (const s of missing) {
      const mp = mexcCache?.map[s];
      if (mp !== undefined) {
        prices[s] = mp;
        sources[s] = "MEXC";
      }
    }
  }

  if (Object.keys(prices).length === 0 && !binanceCache && !mexcCache) {
    return NextResponse.json({ prices: {}, sources: {}, stale: true }, { status: 503 });
  }

  return NextResponse.json({ prices, sources, stale });
}

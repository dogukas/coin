import { NextResponse } from "next/server";

// Binance spot fiyatları için sunucu tarafı proxy + bellek içi TTL cache.
// İstemci ham borsa endpoint'ine gitmez; tek çağrı herkesin ortak cache'ini kullanır.

export const dynamic = "force-dynamic";

const TTL_MS = 5_000;
const MAX_SYMBOLS = 60;
const SYMBOL_RE = /^[A-Z0-9]{2,20}$/;

interface BinancePriceRow {
  symbol: string;
  price: string;
}

let cache: { at: number; map: Record<string, number> } | null = null;

async function loadAllPrices(): Promise<Record<string, number> | null> {
  const endpoints = [
    "https://data-api.binance.vision/api/v3/ticker/price",
    "https://api.binance.com/api/v3/ticker/price",
  ];
  for (const url of endpoints) {
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) continue;
      const rows = (await res.json()) as BinancePriceRow[];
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

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const symbols = (searchParams.get("symbols") ?? "")
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter((s) => SYMBOL_RE.test(s))
    .slice(0, MAX_SYMBOLS);

  if (symbols.length === 0) {
    return NextResponse.json({ prices: {}, stale: false });
  }

  const now = Date.now();
  let stale = false;
  if (!cache || now - cache.at > TTL_MS) {
    const fresh = await loadAllPrices();
    if (fresh) {
      cache = { at: now, map: fresh };
    } else if (cache) {
      stale = true; // graceful fallback: eski cache
    } else {
      return NextResponse.json({ prices: {}, stale: true }, { status: 503 });
    }
  }

  const prices: Record<string, number> = {};
  for (const s of symbols) {
    const p = cache.map[s];
    if (p !== undefined) prices[s] = p;
  }
  return NextResponse.json({ prices, stale });
}

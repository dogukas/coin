import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const TTL_MS = 180_000; // 3 minutes cache (CoinGecko rate-limit protection)

export interface SectorStat {
  id: string;
  name: string;
  avgChange24h: number;
  totalVolumeUsd: number;
  topCoin: string;
  topChange24h: number;
  coins: Array<{ symbol: string; change24h: number; price: number }>;
}

export interface MacroPayload {
  btcDominance: number;
  ethDominance: number;
  othersDominance: number;
  totalMarketCapUsd: number;
  totalVolume24hUsd: number;
  marketCapChange24hPct: number;
  activeCryptos: number;
  altcoinSeasonScore: number; // 0-100
  altcoinSeasonLabel: string;
  outperformingBtcCount: number;
  comparedAltCount: number;
  btcChange24h: number;
  sectors: SectorStat[];
  generatedAt: number;
}

const SECTORS: Array<{ id: string; name: string; symbols: string[] }> = [
  { id: "ai", name: "AI & Compute", symbols: ["FETUSDT", "RENDERUSDT", "TAOUSDT", "NEARUSDT", "WLDUSDT", "ARKMUSDT"] },
  { id: "meme", name: "Meme Coins", symbols: ["DOGEUSDT", "SHIBUSDT", "PEPEUSDT", "WIFUSDT", "FLOKIUSDT", "BONKUSDT"] },
  { id: "l1", name: "Layer-1", symbols: ["ETHUSDT", "SOLUSDT", "BNBUSDT", "AVAXUSDT", "SUIUSDT", "ADAUSDT", "APTUSDT"] },
  { id: "defi", name: "DeFi", symbols: ["UNIUSDT", "AAVEUSDT", "LINKUSDT", "ENAUSDT", "LDOUSDT", "PENDLEUSDT"] },
  { id: "l2", name: "Layer-2", symbols: ["ARBUSDT", "OPUSDT", "STRKUSDT", "POLUSDT", "IMXUSDT", "MANTAUSDT"] },
  { id: "rwa", name: "RWA & Infra", symbols: ["ONDOUSDT", "OMUSDT", "INJUSDT", "TIAUSDT", "ATOMUSDT", "VETUSDT"] },
];

const STABLES = new Set(["USDCUSDT", "FDUSDUSDT", "TUSDUSDT", "USDPUSDT", "DAIUSDT", "BUSDUSDT", "USDEUSDT", "EURUSDT"]);

interface CoinGeckoGlobalRaw {
  data?: {
    active_cryptocurrencies?: number;
    total_market_cap?: { usd?: number };
    total_volume?: { usd?: number };
    market_cap_percentage?: { btc?: number; eth?: number };
    market_cap_change_percentage_24h_usd?: number;
  };
}

interface BinanceTickerRow {
  symbol: string;
  lastPrice: string;
  priceChangePercent: string;
  quoteVolume: string;
}

let cache: { at: number; data: MacroPayload } | null = null;

async function fetchCoinGeckoGlobal(): Promise<CoinGeckoGlobalRaw["data"] | null> {
  try {
    const res = await fetch("https://api.coingecko.com/api/v3/global", {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = (await res.json()) as CoinGeckoGlobalRaw;
    return json?.data ?? null;
  } catch {
    return null;
  }
}

async function fetchBinanceTickers(): Promise<BinanceTickerRow[] | null> {
  const urls = [
    "https://data-api.binance.vision/api/v3/ticker/24hr",
    "https://api.binance.com/api/v3/ticker/24hr",
  ];
  for (const url of urls) {
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) continue;
      const rows = (await res.json()) as BinanceTickerRow[];
      if (Array.isArray(rows) && rows.length > 0) return rows;
    } catch {
      // try next
    }
  }
  return null;
}

export async function GET() {
  const now = Date.now();
  if (cache && now - cache.at < TTL_MS) {
    return NextResponse.json(cache.data);
  }

  const [cg, tickers] = await Promise.all([fetchCoinGeckoGlobal(), fetchBinanceTickers()]);

  if (!cg && !tickers && cache) {
    return NextResponse.json(cache.data);
  }

  const tickerMap = new Map<string, { price: number; change: number; vol: number }>();
  let binanceTotalVol = 0;

  if (tickers) {
    for (const r of tickers) {
      if (!r.symbol.endsWith("USDT") || STABLES.has(r.symbol)) continue;
      const price = parseFloat(r.lastPrice);
      const change = parseFloat(r.priceChangePercent);
      const vol = parseFloat(r.quoteVolume);
      if (Number.isFinite(price) && price > 0 && Number.isFinite(vol)) {
        tickerMap.set(r.symbol, { price, change: Number.isFinite(change) ? change : 0, vol });
        binanceTotalVol += vol;
      }
    }
  }

  const btcDom = cg?.market_cap_percentage?.btc ?? 56.5;
  const ethDom = cg?.market_cap_percentage?.eth ?? 12.0;
  const othersDom = Math.max(0, 100 - btcDom - ethDom);
  const btcChange24h = tickerMap.get("BTCUSDT")?.change ?? 0;

  // Compute Altcoin Season / Rotation Index (0-100) from top 50 liquid altcoins vs BTC
  const topAlts = Array.from(tickerMap.entries())
    .filter(([sym]) => sym !== "BTCUSDT" && !sym.includes("UPUSDT") && !sym.includes("DOWNUSDT"))
    .sort((a, b) => b[1].vol - a[1].vol)
    .slice(0, 50);

  const outperforming = topAlts.filter(([, d]) => d.change > btcChange24h).length;
  const altWinRatio = topAlts.length > 0 ? (outperforming / topAlts.length) * 100 : 50;
  // Blend live altcoin outperformance (70%) + inverse BTC dominance pressure (30%)
  const domFactor = Math.min(100, Math.max(0, ((65 - btcDom) / 25) * 100));
  const altcoinSeasonScore = Math.round(Math.min(100, Math.max(0, altWinRatio * 0.7 + domFactor * 0.3)));

  const altcoinSeasonLabel =
    altcoinSeasonScore >= 72
      ? "ALTCOİN SEZONU"
      : altcoinSeasonScore >= 52
      ? "ALTCOİN ROTASYONU"
      : altcoinSeasonScore <= 32
      ? "BTC SEZONU"
      : "DENGELİ PİYASA";

  // Sector breakdown
  const sectors: SectorStat[] = SECTORS.map((sec) => {
    const items = sec.symbols
      .map((sym) => {
        const d = tickerMap.get(sym);
        return d ? { symbol: sym, change24h: d.change, price: d.price, vol: d.vol } : null;
      })
      .filter((x): x is { symbol: string; change24h: number; price: number; vol: number } => x !== null);

    const avgChange24h =
      items.length > 0 ? items.reduce((sum, x) => sum + x.change24h, 0) / items.length : 0;
    const totalVolumeUsd = items.reduce((sum, x) => sum + x.vol, 0);
    const sortedByChange = items.slice().sort((a, b) => b.change24h - a.change24h);
    const top = sortedByChange[0];

    return {
      id: sec.id,
      name: sec.name,
      avgChange24h,
      totalVolumeUsd,
      topCoin: top?.symbol ?? sec.symbols[0],
      topChange24h: top?.change24h ?? 0,
      coins: sortedByChange.map((x) => ({
        symbol: x.symbol,
        change24h: x.change24h,
        price: x.price,
      })),
    };
  }).sort((a, b) => b.avgChange24h - a.avgChange24h);

  const payload: MacroPayload = {
    btcDominance: Number(btcDom.toFixed(2)),
    ethDominance: Number(ethDom.toFixed(2)),
    othersDominance: Number(othersDom.toFixed(2)),
    totalMarketCapUsd: Math.round(cg?.total_market_cap?.usd ?? 0),
    totalVolume24hUsd: Math.round(cg?.total_volume?.usd ?? binanceTotalVol),
    marketCapChange24hPct: Number((cg?.market_cap_change_percentage_24h_usd ?? btcChange24h).toFixed(2)),
    activeCryptos: cg?.active_cryptocurrencies ?? 0,
    altcoinSeasonScore,
    altcoinSeasonLabel,
    outperformingBtcCount: outperforming,
    comparedAltCount: topAlts.length,
    btcChange24h: Number(btcChange24h.toFixed(2)),
    sectors,
    generatedAt: now,
  };

  cache = { at: now, data: payload };
  return NextResponse.json(payload);
}

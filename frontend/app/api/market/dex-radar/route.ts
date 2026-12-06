import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const TTL_MS = 45_000; // 45s memory cache

export interface DexRadarToken {
  chainId: string;
  dexId: string;
  pairAddress: string;
  url: string;
  symbol: string;
  name: string;
  logo: string;
  priceUsd: number;
  change5m: number;
  change1h: number;
  change24h: number;
  liquidityUsd: number;
  volume24hUsd: number;
  fdv: number;
  buys1h: number;
  sells1h: number;
  pairCreatedAt: number;
}

export interface DexRadarPayload {
  tokens: DexRadarToken[];
  chains: string[];
  generatedAt: number;
}

interface DexBoostItem {
  chainId?: string;
  tokenAddress?: string;
  icon?: string;
}

interface DexPairRaw {
  chainId?: string;
  dexId?: string;
  url?: string;
  pairAddress?: string;
  baseToken?: {
    address?: string;
    name?: string;
    symbol?: string;
  };
  priceUsd?: string;
  txns?: {
    h1?: { buys?: number; sells?: number };
  };
  volume?: {
    h24?: number;
  };
  priceChange?: {
    m5?: number;
    h1?: number;
    h24?: number;
  };
  liquidity?: {
    usd?: number;
  };
  fdv?: number;
  pairCreatedAt?: number;
  info?: {
    imageUrl?: string;
  };
}

const SUPPORTED_CHAINS = new Set(["solana", "base", "ethereum", "bsc", "arbitrum"]);

let cache: { at: number; data: DexRadarPayload } | null = null;

export async function GET() {
  const now = Date.now();
  if (cache && now - cache.at < TTL_MS) {
    return NextResponse.json(cache.data);
  }

  try {
    const boostRes = await fetch("https://api.dexscreener.com/token-boosts/top/v1", {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });

    if (!boostRes.ok) {
      if (cache) return NextResponse.json(cache.data);
      return NextResponse.json({ tokens: [], chains: [], generatedAt: now });
    }

    const boosts = (await boostRes.json()) as DexBoostItem[];
    if (!Array.isArray(boosts) || boosts.length === 0) {
      if (cache) return NextResponse.json(cache.data);
      return NextResponse.json({ tokens: [], chains: [], generatedAt: now });
    }

    // Group unique token addresses by chain (up to 25 per chain)
    const byChain = new Map<string, string[]>();
    const iconByAddr = new Map<string, string>();
    for (const b of boosts) {
      const chain = b.chainId?.toLowerCase();
      const addr = b.tokenAddress;
      if (!chain || !addr || !SUPPORTED_CHAINS.has(chain)) continue;
      const list = byChain.get(chain) ?? [];
      if (!list.includes(addr) && list.length < 24) {
        list.push(addr);
        byChain.set(chain, list);
        if (b.icon) iconByAddr.set(`${chain}:${addr.toLowerCase()}`, b.icon);
      }
    }

    // Fetch live pair metrics per chain in parallel
    const chainEntries = Array.from(byChain.entries());
    const pairArrays = await Promise.all(
      chainEntries.map(async ([chain, addrs]) => {
        try {
          const url = `https://api.dexscreener.com/tokens/v1/${encodeURIComponent(chain)}/${encodeURIComponent(addrs.join(","))}`;
          const res = await fetch(url, { headers: { Accept: "application/json" }, cache: "no-store" });
          if (!res.ok) return [] as DexPairRaw[];
          const data = (await res.json()) as DexPairRaw[];
          return Array.isArray(data) ? data : [];
        } catch {
          return [] as DexPairRaw[];
        }
      })
    );

    // Keep highest-liquidity pair per unique token
    const bestPairByToken = new Map<string, DexPairRaw>();
    for (const arr of pairArrays) {
      for (const pair of arr) {
        const chain = pair.chainId?.toLowerCase();
        const addr = pair.baseToken?.address?.toLowerCase();
        const liq = pair.liquidity?.usd ?? 0;
        if (!chain || !addr || liq < 5_000) continue;
        const key = `${chain}:${addr}`;
        const prev = bestPairByToken.get(key);
        if (!prev || liq > (prev.liquidity?.usd ?? 0)) {
          bestPairByToken.set(key, pair);
        }
      }
    }

    const tokens: DexRadarToken[] = Array.from(bestPairByToken.entries())
      .map(([key, p]) => ({
        chainId: p.chainId?.toLowerCase() ?? "solana",
        dexId: p.dexId ?? "dex",
        pairAddress: p.pairAddress ?? "",
        url: p.url ?? "https://dexscreener.com",
        symbol: p.baseToken?.symbol ?? "TOKEN",
        name: p.baseToken?.name ?? "Unknown",
        logo: p.info?.imageUrl ?? iconByAddr.get(key) ?? "",
        priceUsd: parseFloat(p.priceUsd ?? "0") || 0,
        change5m: p.priceChange?.m5 ?? 0,
        change1h: p.priceChange?.h1 ?? 0,
        change24h: p.priceChange?.h24 ?? 0,
        liquidityUsd: p.liquidity?.usd ?? 0,
        volume24hUsd: p.volume?.h24 ?? 0,
        fdv: p.fdv ?? 0,
        buys1h: p.txns?.h1?.buys ?? 0,
        sells1h: p.txns?.h1?.sells ?? 0,
        pairCreatedAt: p.pairCreatedAt ?? 0,
      }))
      .sort((a, b) => b.volume24hUsd - a.volume24hUsd)
      .slice(0, 36);

    const chains = Array.from(new Set(tokens.map((t) => t.chainId)));
    const payload: DexRadarPayload = { tokens, chains, generatedAt: now };

    cache = { at: now, data: payload };
    return NextResponse.json(payload);
  } catch {
    if (cache) return NextResponse.json(cache.data);
    return NextResponse.json({ tokens: [], chains: [], generatedAt: now });
  }
}

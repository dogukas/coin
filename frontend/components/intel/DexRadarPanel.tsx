"use client";

import { useEffect, useMemo, useState } from "react";
import { ExternalLink, Loader2, RefreshCw, Flame, ShieldCheck } from "lucide-react";
import type { DexRadarPayload } from "@/app/api/market/dex-radar/route";
import { formatPrice, formatVolume } from "@/lib/utils";

type DexSort = "volume" | "liquidity" | "change1h" | "change5m";

const CHAIN_BADGE: Record<string, string> = {
  solana: "bg-violet-500/20 text-violet-200 border-violet-400/40",
  base: "bg-blue-500/20 text-blue-200 border-blue-400/40",
  ethereum: "bg-indigo-500/20 text-indigo-200 border-indigo-400/40",
  bsc: "bg-amber-500/20 text-amber-200 border-amber-400/40",
  arbitrum: "bg-cyan-500/20 text-cyan-200 border-cyan-400/40",
};

function formatAge(createdAt: number, nowMs: number): string {
  if (!createdAt) return "—";
  const hrs = Math.max(0, Math.floor((nowMs - createdAt) / 3_600_000));
  if (hrs < 1) return "<1s";
  if (hrs < 24) return `${hrs}s`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}g`;
  return `${Math.floor(days / 30)}ay`;
}

export default function DexRadarPanel() {
  const [data, setData] = useState<DexRadarPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [chain, setChain] = useState<string>("all");
  const [sortBy, setSortBy] = useState<DexSort>("volume");
  const [nowMs, setNowMs] = useState(() => Date.now());

  const load = async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const res = await fetch("/api/market/dex-radar", { signal });
      if (res.ok) {
        const json = (await res.json()) as DexRadarPayload;
        setData(json);
        setNowMs(Date.now());
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    const timer = window.setInterval(() => void load(), 45_000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, []);

  const displayed = useMemo(() => {
    if (!data) return [];
    const list = chain === "all" ? data.tokens : data.tokens.filter((t) => t.chainId === chain);
    return list.slice().sort((a, b) => {
      if (sortBy === "liquidity") return b.liquidityUsd - a.liquidityUsd;
      if (sortBy === "change1h") return b.change1h - a.change1h;
      if (sortBy === "change5m") return b.change5m - a.change5m;
      return b.volume24hUsd - a.volume24hUsd;
    });
  }, [data, chain, sortBy]);

  if (loading && !data) {
    return (
      <div className="rounded-2xl border border-white/5 bg-[#0d0e12] p-12 flex items-center justify-center gap-2 text-xs text-gray-400">
        <Loader2 size={15} className="animate-spin text-emerald-400" />
        DexScreener on-chain trend tokenları taranıyor...
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Üst Filtre & Zincir Seçici */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setChain("all")}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border shrink-0 cursor-pointer ${
              chain === "all"
                ? "bg-emerald-500/20 border-emerald-400/45 text-emerald-200"
                : "bg-white/5 border-white/10 text-gray-400 hover:text-white"
            }`}
          >
            Tüm Zincirler ({data?.tokens.length ?? 0})
          </button>
          {(data?.chains ?? []).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setChain(c)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold uppercase border shrink-0 cursor-pointer ${
                chain === c
                  ? CHAIN_BADGE[c] ?? "bg-white/15 text-white border-white/30"
                  : "bg-white/5 border-white/10 text-gray-400 hover:text-white"
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 text-[10px]">
          <span className="text-gray-500">Sırala:</span>
          {(
            [
              ["volume", "24s Hacim"],
              ["liquidity", "Likidite"],
              ["change1h", "1s %"],
              ["change5m", "5dk %"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setSortBy(k)}
              className={`px-2 py-1 rounded font-semibold cursor-pointer ${
                sortBy === k ? "bg-emerald-500/15 text-emerald-300" : "text-gray-500 hover:text-gray-300"
              }`}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => void load()}
            className="ml-1 p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white cursor-pointer"
            aria-label="Yenile"
          >
            <RefreshCw size={12} className={loading ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {/* Token Kartları */}
      {displayed.length === 0 ? (
        <div className="rounded-2xl border border-white/5 bg-[#0d0e12] p-8 text-center text-xs text-gray-500">
          On-chain trend token verisi şu an boş; birazdan yeniden deneyin.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {displayed.map((t) => {
            const totalTx = t.buys1h + t.sells1h;
            const buyPct = totalTx > 0 ? (t.buys1h / totalTx) * 100 : 50;
            const chainCls = CHAIN_BADGE[t.chainId] ?? "bg-white/10 text-gray-300 border-white/15";
            const healthyLiq = t.liquidityUsd >= 100_000;

            return (
              <article
                key={`${t.chainId}-${t.pairAddress}`}
                className="rounded-2xl border border-white/5 hover:border-emerald-500/30 bg-[#0d0e12] p-3.5 flex flex-col gap-2.5 transition-colors"
              >
                {/* Başlık */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {t.logo ? (
                      <img
                        src={t.logo}
                        alt={t.symbol}
                        width={28}
                        height={28}
                        className="w-7 h-7 rounded-full shrink-0 object-cover bg-white/5"
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = "none";
                        }}
                      />
                    ) : (
                      <div className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center text-[10px] font-bold shrink-0">
                        {t.symbol.slice(0, 2)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-sm text-white truncate">{t.symbol}</span>
                        <span className={`text-[8px] font-mono font-bold uppercase px-1.5 py-0.5 rounded border shrink-0 ${chainCls}`}>
                          {t.chainId}
                        </span>
                      </div>
                      <div className="text-[10px] text-gray-500 truncate">
                        {t.name} · Yaş: {formatAge(t.pairCreatedAt, nowMs)}
                      </div>
                    </div>
                  </div>

                  <a
                    href={t.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white/5 hover:bg-emerald-500/20 text-[10px] text-gray-300 hover:text-emerald-300 border border-white/10 shrink-0 transition-colors"
                  >
                    DEX <ExternalLink size={10} />
                  </a>
                </div>

                {/* Fiyat + 5dk / 1s / 24s */}
                <div className="flex items-baseline justify-between gap-2 font-mono text-xs">
                  <span className="text-sm font-bold text-white tabular-nums">
                    ${t.priceUsd > 0 ? formatPrice(t.priceUsd) : "—"}
                  </span>
                  <div className="flex items-center gap-2 text-[10px] tabular-nums">
                    <span className={t.change5m >= 0 ? "text-emerald-400" : "text-rose-400"}>
                      5d {t.change5m >= 0 ? "+" : ""}
                      {t.change5m.toFixed(1)}%
                    </span>
                    <span className={t.change1h >= 0 ? "text-emerald-400" : "text-rose-400"}>
                      1s {t.change1h >= 0 ? "+" : ""}
                      {t.change1h.toFixed(1)}%
                    </span>
                    <span className={`font-bold ${t.change24h >= 0 ? "text-emerald-300" : "text-rose-300"}`}>
                      24s {t.change24h >= 0 ? "+" : ""}
                      {t.change24h.toFixed(1)}%
                    </span>
                  </div>
                </div>

                {/* Likidite / Hacim / FDV */}
                <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-black/35 border border-white/5 p-2 font-mono text-[10px]">
                  <div>
                    <span className="text-[8px] uppercase text-gray-500 font-sans flex items-center gap-0.5">
                      {healthyLiq && <ShieldCheck size={8} className="text-emerald-400" />} Likidite
                    </span>
                    <b className="text-gray-200 tabular-nums">${formatVolume(t.liquidityUsd)}</b>
                  </div>
                  <div>
                    <span className="text-[8px] uppercase text-gray-500 font-sans block">24s Hacim</span>
                    <b className="text-cyan-300 tabular-nums">${formatVolume(t.volume24hUsd)}</b>
                  </div>
                  <div className="text-right">
                    <span className="text-[8px] uppercase text-gray-500 font-sans block">FDV</span>
                    <b className="text-gray-200 tabular-nums">
                      {t.fdv > 0 ? `$${formatVolume(t.fdv)}` : "—"}
                    </b>
                  </div>
                </div>

                {/* 1s On-Chain Alım/Satım Baskısı */}
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-[9px] font-mono">
                    <span className="text-emerald-400">1s Alım: {t.buys1h}</span>
                    <span className="text-gray-500 flex items-center gap-0.5">
                      <Flame size={9} className="text-amber-400" /> {t.dexId}
                    </span>
                    <span className="text-rose-400">Satım: {t.sells1h}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-rose-500/40 overflow-hidden flex">
                    <div className="h-full bg-emerald-400" style={{ width: `${buyPct}%` }} />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

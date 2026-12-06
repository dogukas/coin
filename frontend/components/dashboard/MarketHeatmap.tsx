"use client";

import { useMemo, useState } from "react";
import { Flame, Zap } from "lucide-react";
import { formatPrice } from "@/lib/utils";

export interface HeatmapCoin {
  symbol: string;
  price: number;
  change_24h: number;
  volume_usd: number;
  signal_score: number;
  signal_level: string;
  buy_pressure_pct: number;
  logo: string;
  market_cap: number;
  market_cap_rank: number;
}

type SizeMetric = "mcap" | "volume";
type ColorMode = "change" | "signal";

function formatShortUsd(n: number): string {
  if (n >= 1e12) return `$${(n / 1e12).toFixed(2)}T`;
  if (n >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(0)}K`;
  return `$${n.toFixed(0)}`;
}

function getChangeTileStyle(change: number): {
  card: string;
  pct: string;
} {
  if (change >= 6) {
    return {
      card: "bg-emerald-500/35 border-emerald-400/55 hover:border-emerald-300 shadow-[inset_0_0_24px_rgba(16,185,129,0.25)]",
      pct: "text-emerald-100",
    };
  }
  if (change >= 2.5) {
    return {
      card: "bg-emerald-500/22 border-emerald-500/40 hover:border-emerald-400",
      pct: "text-emerald-200",
    };
  }
  if (change >= 0) {
    return {
      card: "bg-emerald-950/65 border-emerald-500/20 hover:border-emerald-400/50",
      pct: "text-emerald-300",
    };
  }
  if (change > -2.5) {
    return {
      card: "bg-rose-950/65 border-rose-500/20 hover:border-rose-400/50",
      pct: "text-rose-300",
    };
  }
  if (change > -6) {
    return {
      card: "bg-rose-500/22 border-rose-500/40 hover:border-rose-400",
      pct: "text-rose-200",
    };
  }
  return {
    card: "bg-rose-500/35 border-rose-400/55 hover:border-rose-300 shadow-[inset_0_0_24px_rgba(244,63,94,0.25)]",
    pct: "text-rose-100",
  };
}

function getSignalTileStyle(score: number): {
  card: string;
  pct: string;
} {
  if (score >= 72) {
    return {
      card: "bg-emerald-500/32 border-emerald-400/55 hover:border-emerald-300 shadow-[inset_0_0_22px_rgba(16,185,129,0.25)]",
      pct: "text-emerald-200",
    };
  }
  if (score >= 56) {
    return {
      card: "bg-emerald-950/70 border-emerald-500/30 hover:border-emerald-400",
      pct: "text-emerald-300",
    };
  }
  if (score <= 35) {
    return {
      card: "bg-rose-500/28 border-rose-400/50 hover:border-rose-300",
      pct: "text-rose-200",
    };
  }
  return {
    card: "bg-amber-950/45 border-amber-500/25 hover:border-amber-400/60",
    pct: "text-amber-200",
  };
}

export default function MarketHeatmap({
  coins,
  onSelectCoin,
}: {
  coins: HeatmapCoin[];
  onSelectCoin: (symbol: string) => void;
}) {
  const [sizeMetric, setSizeMetric] = useState<SizeMetric>("mcap");
  const [colorMode, setColorMode] = useState<ColorMode>("change");

  const sorted = useMemo(() => {
    return coins.slice().sort((a, b) => {
      if (sizeMetric === "volume") return b.volume_usd - a.volume_usd;
      const aCap = a.market_cap > 0 ? a.market_cap : a.volume_usd;
      const bCap = b.market_cap > 0 ? b.market_cap : b.volume_usd;
      return bCap - aCap;
    });
  }, [coins, sizeMetric]);

  const breadth = useMemo(() => {
    const up = coins.filter((c) => c.change_24h >= 0).length;
    const down = coins.length - up;
    const upPct = coins.length > 0 ? (up / coins.length) * 100 : 50;
    return { up, down, upPct };
  }, [coins]);

  return (
    <div className="px-3 sm:px-6 py-4 flex flex-col gap-3.5">
      {/* Üst Kontroller + Piyasa Genişliği (Breadth) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 rounded-xl border border-white/5 bg-[#0d0e12] p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-black/40 border border-white/10 p-0.5 text-[10px]">
            <span className="px-1.5 text-gray-500 font-semibold">Boyut:</span>
            <button
              type="button"
              onClick={() => setSizeMetric("mcap")}
              className={`px-2 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                sizeMetric === "mcap" ? "bg-violet-500/25 text-violet-200" : "text-gray-400 hover:text-white"
              }`}
            >
              Piyasa Değeri
            </button>
            <button
              type="button"
              onClick={() => setSizeMetric("volume")}
              className={`px-2 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                sizeMetric === "volume" ? "bg-violet-500/25 text-violet-200" : "text-gray-400 hover:text-white"
              }`}
            >
              24s Hacim
            </button>
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-black/40 border border-white/10 p-0.5 text-[10px]">
            <span className="px-1.5 text-gray-500 font-semibold">Renk:</span>
            <button
              type="button"
              onClick={() => setColorMode("change")}
              className={`px-2 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                colorMode === "change" ? "bg-emerald-500/20 text-emerald-200" : "text-gray-400 hover:text-white"
              }`}
            >
              24s Değişim %
            </button>
            <button
              type="button"
              onClick={() => setColorMode("signal")}
              className={`px-2 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                colorMode === "signal" ? "bg-emerald-500/20 text-emerald-200" : "text-gray-400 hover:text-white"
              }`}
            >
              Sinyal Skoru
            </button>
          </div>
        </div>

        {/* Yükselen / Düşen Oranı */}
        <div className="flex items-center gap-2.5 text-[11px] font-mono">
          <span className="text-emerald-400 font-bold tabular-nums">▲ {breadth.up}</span>
          <div className="w-24 sm:w-32 h-2 rounded-full bg-rose-500/40 overflow-hidden flex">
            <div
              className="h-full bg-emerald-400 transition-all duration-300"
              style={{ width: `${breadth.upPct}%` }}
            />
          </div>
          <span className="text-rose-400 font-bold tabular-nums">▼ {breadth.down}</span>
        </div>
      </div>

      {/* Isı Haritası Izgarası (Ağırlıklı Treemap Grid) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 xl:grid-cols-8 auto-rows-[88px] sm:auto-rows-[96px] gap-2 grid-flow-dense">
        {sorted.map((coin, idx) => {
          const base = coin.symbol.replace("USDT", "");
          const isPositive = coin.change_24h >= 0;
          const style =
            colorMode === "signal"
              ? getSignalTileStyle(coin.signal_score)
              : getChangeTileStyle(coin.change_24h);

          // En yüksek ağırlıklı coinler daha büyük kutu kaplar
          const spanClass =
            idx < 2
              ? "col-span-2 row-span-2"
              : idx < 6
              ? "col-span-2 row-span-1"
              : "col-span-1 row-span-1";

          const isLarge = idx < 2;
          const isMedium = idx >= 2 && idx < 6;

          return (
            <button
              key={coin.symbol}
              type="button"
              onClick={() => onSelectCoin(coin.symbol)}
              title={`${base}/USDT • Fiyat $${formatPrice(coin.price)} • 24s ${isPositive ? "+" : ""}${coin.change_24h.toFixed(2)}% • Sinyal ${coin.signal_score}P — Grafiği açmak için tıklayın`}
              className={`${spanClass} ${style.card} group relative rounded-xl border p-2.5 flex flex-col justify-between text-left transition-all duration-200 cursor-pointer overflow-hidden active:scale-[0.98]`}
            >
              {/* Üst: Logo + Sembol + Sinyal Rozeti */}
              <div className="flex items-start justify-between gap-1 w-full min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  {coin.logo && (isLarge || isMedium) && (
                    <img
                      src={coin.logo}
                      alt={base}
                      width={isLarge ? 22 : 16}
                      height={isLarge ? 22 : 16}
                      className="rounded-full shrink-0"
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = "none";
                      }}
                    />
                  )}
                  <span
                    className={`font-extrabold tracking-tight text-white truncate ${
                      isLarge ? "text-lg sm:text-xl" : isMedium ? "text-sm" : "text-xs"
                    }`}
                  >
                    {base}
                  </span>
                </div>

                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-black/35 border border-white/10 font-mono text-[9px] font-bold text-white/90 shrink-0 tabular-nums">
                  <Zap size={8} className={coin.signal_score >= 60 ? "text-emerald-400" : "text-amber-300"} />
                  {coin.signal_score}
                </span>
              </div>

              {/* Orta / Alt: Değişim % + Fiyat + Ağırlık Metriği */}
              <div className="flex flex-col gap-0.5">
                <div
                  className={`font-mono font-extrabold tabular-nums leading-none ${style.pct} ${
                    isLarge ? "text-2xl sm:text-3xl" : isMedium ? "text-base sm:text-lg" : "text-sm"
                  }`}
                >
                  {isPositive ? "+" : ""}
                  {coin.change_24h.toFixed(2)}%
                </div>

                <div className="flex items-center justify-between gap-1 font-mono text-[10px] text-white/75 tabular-nums">
                  <span className="truncate">${formatPrice(coin.price)}</span>
                  {(isLarge || isMedium) && (
                    <span className="text-[9px] text-white/55 shrink-0">
                      {sizeMetric === "volume"
                        ? formatShortUsd(coin.volume_usd)
                        : coin.market_cap > 0
                        ? formatShortUsd(coin.market_cap)
                        : formatShortUsd(coin.volume_usd)}
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Renk Ölçeği Açıklaması */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-gray-500">
        <span className="flex items-center gap-1">
          <Flame size={11} className="text-emerald-400" />
          Herhangi bir kutuya dokunarak canlı grafiği ve sinyal analizini açabilirsiniz.
        </span>
        {colorMode === "change" ? (
          <div className="flex items-center gap-1 font-mono">
            <span className="px-1.5 py-0.5 rounded bg-rose-500/35 text-rose-100">≤-6%</span>
            <span className="px-1.5 py-0.5 rounded bg-rose-500/22 text-rose-200">-2.5%</span>
            <span className="px-1.5 py-0.5 rounded bg-emerald-950/65 text-emerald-300">+0%</span>
            <span className="px-1.5 py-0.5 rounded bg-emerald-500/22 text-emerald-200">+2.5%</span>
            <span className="px-1.5 py-0.5 rounded bg-emerald-500/35 text-emerald-100">≥+6%</span>
          </div>
        ) : (
          <div className="flex items-center gap-1 font-mono">
            <span className="px-1.5 py-0.5 rounded bg-rose-500/28 text-rose-200">SAT ≤35</span>
            <span className="px-1.5 py-0.5 rounded bg-amber-950/45 text-amber-200">NÖTR</span>
            <span className="px-1.5 py-0.5 rounded bg-emerald-950/70 text-emerald-300">AL ≥56</span>
            <span className="px-1.5 py-0.5 rounded bg-emerald-500/32 text-emerald-200">GÜÇLÜ ≥72</span>
          </div>
        )}
      </div>
    </div>
  );
}

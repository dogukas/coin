"use client";

import { useEffect, useMemo, useState } from "react";
import { Flame, Loader2, RefreshCw, Clock, Search } from "lucide-react";
import type { FundingMatrixPayload } from "@/app/api/market/funding-matrix/route";
import { formatPrice, formatVolume } from "@/lib/utils";

type FundingFilter = "all" | "negative" | "short_squeeze" | "overheated_long";

function formatCountdown(targetMs: number, nowMs: number): string {
  if (!targetMs || targetMs <= nowMs) return "00:00:00";
  const sec = Math.floor((targetMs - nowMs) / 1000);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function FundingMatrixPanel({
  onOpenCoin,
}: {
  onOpenCoin: (symbol: string) => void;
}) {
  const [data, setData] = useState<FundingMatrixPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FundingFilter>("all");
  const [search, setSearch] = useState("");
  const [nowMs, setNowMs] = useState(() => Date.now());

  const load = async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const res = await fetch("/api/market/funding-matrix", { signal });
      if (res.ok) {
        const json = (await res.json()) as FundingMatrixPayload;
        setData(json);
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
    const poll = window.setInterval(() => void load(), 30_000);
    const tick = window.setInterval(() => setNowMs(Date.now()), 1_000);
    return () => {
      controller.abort();
      window.clearInterval(poll);
      window.clearInterval(tick);
    };
  }, []);

  const displayed = useMemo(() => {
    if (!data) return [];
    return data.items.filter((item) => {
      if (search && !item.symbol.toLowerCase().includes(search.toLowerCase())) return false;
      if (filter === "negative") return item.fundingRatePct < 0;
      if (filter === "short_squeeze") return item.bias === "SHORT_SQUEEZE";
      if (filter === "overheated_long") return item.bias === "OVERHEATED_LONG";
      return true;
    });
  }, [data, filter, search]);

  if (loading && !data) {
    return (
      <div className="rounded-2xl border border-white/5 bg-[#0d0e12] p-12 flex items-center justify-center gap-2 text-xs text-gray-400">
        <Loader2 size={15} className="animate-spin text-amber-400" />
        Binance Vadeli (Futures) fonlama matrisi yükleniyor...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-2xl border border-white/5 bg-[#0d0e12] p-8 text-center text-xs text-gray-500">
        Vadeli fonlama verisi şu an alınamadı.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Özet Kartlar */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="rounded-2xl border border-white/5 bg-[#0d0e12] p-3.5">
          <span className="text-[10px] uppercase tracking-wider text-gray-500 block">Ort. Fonlama (8s)</span>
          <span
            className={`font-mono text-lg sm:text-xl font-bold tabular-nums ${
              data.avgFundingPct < 0 ? "text-emerald-400" : data.avgFundingPct > 0.02 ? "text-rose-400" : "text-white"
            }`}
          >
            {data.avgFundingPct >= 0 ? "+" : ""}
            {data.avgFundingPct.toFixed(4)}%
          </span>
        </div>

        <div className="rounded-2xl border border-emerald-500/20 bg-[#0d0e12] p-3.5">
          <span className="text-[10px] uppercase tracking-wider text-emerald-300/80 block">Negatif Fonlama</span>
          <span className="font-mono text-lg sm:text-xl font-bold text-emerald-400 tabular-nums">
            {data.negativeCount} <span className="text-xs text-gray-500">/ {data.items.length}</span>
          </span>
          <span className="text-[10px] text-gray-500 block">
            {data.shortSqueezeCount} güçlü short squeeze
          </span>
        </div>

        <div className="rounded-2xl border border-rose-500/20 bg-[#0d0e12] p-3.5">
          <span className="text-[10px] uppercase tracking-wider text-rose-300/80 block">Aşırı Long Yığılması</span>
          <span className="font-mono text-lg sm:text-xl font-bold text-rose-400 tabular-nums">
            {data.overheatedLongCount}
          </span>
          <span className="text-[10px] text-gray-500 block">Fonlama ≥ +%0.03</span>
        </div>

        <div className="rounded-2xl border border-amber-400/20 bg-[#0d0e12] p-3.5">
          <span className="text-[10px] uppercase tracking-wider text-amber-300/80 flex items-center gap-1">
            <Clock size={10} /> Sonraki Ödeme
          </span>
          <span className="font-mono text-lg sm:text-xl font-bold text-amber-300 tabular-nums">
            {formatCountdown(data.nextFundingTime, nowMs)}
          </span>
          <span className="text-[10px] text-gray-500 block">Binance USDT-M 8 saatlik</span>
        </div>
      </div>

      {/* Filtre & Arama */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(
            [
              ["all", `Tümü (${data.items.length})`],
              ["negative", `Negatif (${data.negativeCount})`],
              ["short_squeeze", `🧨 Short Squeeze (${data.shortSqueezeCount})`],
              ["overheated_long", `🔥 Aşırı Long (${data.overheatedLongCount})`],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilter(k)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors shrink-0 whitespace-nowrap cursor-pointer ${
                filter === k
                  ? "bg-amber-400/20 border-amber-400/45 text-amber-200"
                  : "bg-white/5 border-white/10 text-gray-400 hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-44">
            <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-500" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Kontrat ara..."
              className="w-full pl-7 pr-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs focus:outline-none focus:border-amber-400/50"
            />
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white cursor-pointer"
            aria-label="Yenile"
          >
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {/* Funding Rate Heat Matrix */}
      {displayed.length === 0 ? (
        <div className="rounded-2xl border border-white/5 bg-[#0d0e12] p-8 text-center text-xs text-gray-500">
          Bu filtrede vadeli kontrat bulunmuyor.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
          {displayed.map((item) => {
            const fr = item.fundingRatePct;
            const tileTone =
              fr <= -0.015
                ? "bg-fuchsia-500/20 border-fuchsia-400/45 hover:border-fuchsia-300"
                : fr < 0
                ? "bg-emerald-500/15 border-emerald-500/35 hover:border-emerald-400"
                : fr >= 0.03
                ? "bg-rose-500/20 border-rose-400/45 hover:border-rose-300"
                : fr >= 0.012
                ? "bg-amber-500/12 border-amber-500/30 hover:border-amber-400"
                : "bg-[#0d0e12] border-white/10 hover:border-white/25";

            const rateColor =
              fr <= -0.015
                ? "text-fuchsia-300"
                : fr < 0
                ? "text-emerald-300"
                : fr >= 0.03
                ? "text-rose-300"
                : fr >= 0.012
                ? "text-amber-300"
                : "text-gray-200";

            return (
              <button
                key={item.symbol}
                type="button"
                onClick={() => onOpenCoin(item.symbol)}
                className={`${tileTone} rounded-xl border p-2.5 flex flex-col gap-1.5 text-left transition-all cursor-pointer active:scale-[0.98]`}
                title={`${item.symbol} • Fonlama: ${fr.toFixed(4)}% • Yıllık: ${item.annualizedPct.toFixed(1)}% • Grafiği aç`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-bold text-xs text-white truncate">
                    {item.symbol.replace("USDT", "")}
                  </span>
                  <span
                    className={`font-mono text-[10px] font-semibold tabular-nums ${
                      item.change24h >= 0 ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    {item.change24h >= 0 ? "+" : ""}
                    {item.change24h.toFixed(1)}%
                  </span>
                </div>

                <div className={`font-mono text-sm font-extrabold tabular-nums ${rateColor}`}>
                  {fr >= 0 ? "+" : ""}
                  {fr.toFixed(4)}%
                </div>

                <div className="flex items-center justify-between text-[9px] font-mono text-gray-400 tabular-nums">
                  <span>${formatPrice(item.markPrice)}</span>
                  <span>APR {item.annualizedPct >= 0 ? "+" : ""}{item.annualizedPct.toFixed(0)}%</span>
                </div>

                <div className="flex items-center justify-between text-[9px] font-mono text-gray-500 tabular-nums border-t border-white/5 pt-1">
                  <span>Vol ${formatVolume(item.quoteVolume24h)}</span>
                  {item.bias === "SHORT_SQUEEZE" && (
                    <span className="text-fuchsia-300 font-bold">🧨 SQUEEZE</span>
                  )}
                  {item.bias === "OVERHEATED_LONG" && (
                    <span className="text-rose-300 font-bold flex items-center gap-0.5">
                      <Flame size={8} /> LONG
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

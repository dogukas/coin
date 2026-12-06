"use client";

import { useEffect, useState } from "react";
import { Globe, Layers, Loader2, RefreshCw, TrendingUp, TrendingDown, Flame } from "lucide-react";
import type { MacroPayload } from "@/app/api/market/macro/route";

function fmtBigUsd(n: number): string {
  if (n >= 1e12) return `$${(n / 1e12).toFixed(2)}T`;
  if (n >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  return `$${n.toFixed(0)}`;
}

export default function MacroRotationPanel({
  onOpenCoin,
}: {
  onOpenCoin: (symbol: string) => void;
}) {
  const [data, setData] = useState<MacroPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const res = await fetch("/api/market/macro", { signal });
      if (res.ok) {
        const json = (await res.json()) as MacroPayload;
        setData(json);
      }
    } catch {
      // ignore abort/network error
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    const timer = window.setInterval(() => void load(), 120_000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, []);

  if (loading && !data) {
    return (
      <div className="rounded-2xl border border-white/5 bg-[#0d0e12] p-12 flex items-center justify-center gap-2 text-xs text-gray-400">
        <Loader2 size={15} className="animate-spin text-emerald-400" />
        Makro piyasa ve sektör rotasyonu yükleniyor...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-2xl border border-white/5 bg-[#0d0e12] p-8 text-center text-xs text-gray-500">
        Makro veriler şu an alınamadı.
      </div>
    );
  }

  const mcapUp = data.marketCapChange24hPct >= 0;

  return (
    <div className="flex flex-col gap-4">
      {/* Üst Makro KPI Şeridi */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="rounded-2xl border border-white/5 bg-[#0d0e12] p-3.5 flex flex-col gap-1">
          <span className="text-[10px] uppercase tracking-wider text-gray-500">Toplam Piyasa Değeri</span>
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="font-mono text-lg sm:text-xl font-bold text-white tabular-nums">
              {data.totalMarketCapUsd > 0 ? fmtBigUsd(data.totalMarketCapUsd) : "—"}
            </span>
            <span
              className={`font-mono text-[11px] font-bold inline-flex items-center gap-0.5 ${
                mcapUp ? "text-emerald-400" : "text-rose-400"
              }`}
            >
              {mcapUp ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
              {mcapUp ? "+" : ""}
              {data.marketCapChange24hPct.toFixed(2)}%
            </span>
          </div>
          {data.activeCryptos > 0 && (
            <span className="text-[10px] text-gray-500 font-mono">
              {data.activeCryptos.toLocaleString("tr-TR")} aktif varlık
            </span>
          )}
        </div>

        <div className="rounded-2xl border border-white/5 bg-[#0d0e12] p-3.5 flex flex-col gap-1">
          <span className="text-[10px] uppercase tracking-wider text-gray-500">24s Global Hacim</span>
          <span className="font-mono text-lg sm:text-xl font-bold text-cyan-300 tabular-nums">
            {fmtBigUsd(data.totalVolume24hUsd)}
          </span>
          <span className="text-[10px] text-gray-500">Tüm borsalar 24s spot</span>
        </div>

        <div className="rounded-2xl border border-amber-400/20 bg-[#0d0e12] p-3.5 flex flex-col gap-1">
          <span className="text-[10px] uppercase tracking-wider text-amber-300/80">BTC Dominans (BTC.D)</span>
          <span className="font-mono text-lg sm:text-xl font-bold text-amber-300 tabular-nums">
            %{data.btcDominance.toFixed(2)}
          </span>
          <span className="text-[10px] text-gray-500 font-mono">
            BTC 24s: {data.btcChange24h >= 0 ? "+" : ""}
            {data.btcChange24h.toFixed(2)}%
          </span>
        </div>

        <div className="rounded-2xl border border-indigo-400/20 bg-[#0d0e12] p-3.5 flex flex-col gap-1">
          <span className="text-[10px] uppercase tracking-wider text-indigo-300/80">ETH &amp; Altcoin Payı</span>
          <div className="font-mono text-lg sm:text-xl font-bold text-indigo-300 tabular-nums">
            %{data.ethDominance.toFixed(1)}{" "}
            <span className="text-xs text-emerald-400 font-semibold">
              / %{data.othersDominance.toFixed(1)} Alt
            </span>
          </div>
          <span className="text-[10px] text-gray-500">Piyasa payı dağılımı</span>
        </div>
      </div>

      {/* Dominans Barı + Altcoin Sezon Endeksi (0-100) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {/* Dominans Dağılımı */}
        <section className="rounded-2xl border border-white/5 bg-[#0d0e12] p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold text-white uppercase tracking-wider">
              <Globe size={14} className="text-amber-300" /> Piyasa Dominans Dağılımı
            </div>
            <button
              type="button"
              onClick={() => void load()}
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white cursor-pointer"
              aria-label="Yenile"
            >
              <RefreshCw size={12} className={loading ? "animate-spin" : ""} />
            </button>
          </div>

          <div className="h-3.5 rounded-full overflow-hidden flex gap-0.5 bg-black/50">
            <div className="bg-amber-400 h-full" style={{ width: `${data.btcDominance}%` }} title={`BTC %${data.btcDominance}`} />
            <div className="bg-indigo-400 h-full" style={{ width: `${data.ethDominance}%` }} title={`ETH %${data.ethDominance}`} />
            <div className="bg-emerald-400 h-full" style={{ width: `${data.othersDominance}%` }} title={`Altcoinler %${data.othersDominance}`} />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
            <span className="flex items-center gap-1.5 text-amber-300">
              <i className="w-2.5 h-2.5 rounded-sm bg-amber-400 inline-block" /> BTC %{data.btcDominance.toFixed(1)}
            </span>
            <span className="flex items-center gap-1.5 text-indigo-300">
              <i className="w-2.5 h-2.5 rounded-sm bg-indigo-400 inline-block" /> ETH %{data.ethDominance.toFixed(1)}
            </span>
            <span className="flex items-center gap-1.5 text-emerald-300">
              <i className="w-2.5 h-2.5 rounded-sm bg-emerald-400 inline-block" /> Altcoinler %{data.othersDominance.toFixed(1)}
            </span>
          </div>
        </section>

        {/* Altcoin Sezon Endeksi */}
        <section className="rounded-2xl border border-white/5 bg-[#0d0e12] p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-white uppercase tracking-wider">
              <Flame size={14} className="text-emerald-400" /> Altcoin Sezon Endeksi
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                data.altcoinSeasonScore >= 70
                  ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-300"
                  : data.altcoinSeasonScore <= 35
                  ? "bg-amber-500/15 border-amber-400/40 text-amber-300"
                  : "bg-sky-500/15 border-sky-400/40 text-sky-300"
              }`}
            >
              {data.altcoinSeasonScore}/100 · {data.altcoinSeasonLabel}
            </span>
          </div>

          <div className="relative h-3 rounded-full bg-gradient-to-r from-amber-500/60 via-sky-500/40 to-emerald-500/70">
            <span
              className="absolute top-1/2 -translate-y-1/2 -ml-2 w-4 h-4 rounded-full bg-white border-2 border-[#08090b] shadow-lg"
              style={{ left: `${data.altcoinSeasonScore}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-[10px] font-mono text-gray-400">
            <span>0 · BTC Sezonu</span>
            <span className="text-gray-300">
              Top {data.comparedAltCount} altcoinin{" "}
              <b className="text-emerald-400">{data.outperformingBtcCount}</b> tanesi BTC&apos;den güçlü
            </span>
            <span>100 · Alt Sezon</span>
          </div>
        </section>
      </div>

      {/* Sektör Rotasyonu (Hangi Kategori Para Çekiyor?) */}
      <section className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-gray-300 flex items-center gap-2">
            <Layers size={14} className="text-violet-400" /> Canlı Sektör Rotasyonu (24s Ortalama)
          </h2>
          <span className="text-[10px] text-gray-500">Coine tıklayarak grafiği aç</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {data.sectors.map((sec) => {
            const up = sec.avgChange24h >= 0;
            return (
              <div
                key={sec.id}
                className={`rounded-2xl border p-3.5 flex flex-col gap-2.5 ${
                  up
                    ? "border-emerald-500/20 bg-gradient-to-br from-emerald-950/20 via-[#0d0e12] to-[#0d0e12]"
                    : "border-rose-500/20 bg-gradient-to-br from-rose-950/20 via-[#0d0e12] to-[#0d0e12]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-white">{sec.name}</h3>
                    <span className="text-[10px] font-mono text-gray-500">
                      Hacim {fmtBigUsd(sec.totalVolumeUsd)}
                    </span>
                  </div>
                  <span
                    className={`font-mono text-base font-extrabold tabular-nums px-2 py-0.5 rounded-lg border ${
                      up
                        ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
                        : "bg-rose-500/15 border-rose-500/30 text-rose-300"
                    }`}
                  >
                    {up ? "+" : ""}
                    {sec.avgChange24h.toFixed(2)}%
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {sec.coins.map((c) => {
                    const cUp = c.change24h >= 0;
                    return (
                      <button
                        key={c.symbol}
                        type="button"
                        onClick={() => onOpenCoin(c.symbol)}
                        className="flex items-center gap-1 px-2 py-1 rounded-lg bg-black/40 hover:bg-white/10 border border-white/10 text-[10px] font-mono transition-colors cursor-pointer"
                      >
                        <span className="font-bold text-white">{c.symbol.replace("USDT", "")}</span>
                        <span className={cUp ? "text-emerald-400" : "text-rose-400"}>
                          {cUp ? "+" : ""}
                          {c.change24h.toFixed(1)}%
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

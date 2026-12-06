"use client";

import { useEffect, useMemo, useState } from "react";
import { Target, Trash2, Info, Trophy } from "lucide-react";
import {
  clearStats,
  loadStats,
  subscribeStats,
  summarize,
  type SignalStatEntry,
} from "@/lib/signalStats";

type SortKey = "winRate" | "net" | "trades";

export default function SignalAccuracyPanel() {
  const [stats, setStats] = useState<SignalStatEntry[]>([]);
  const [sortBy, setSortBy] = useState<SortKey>("winRate");
  const [intervalFilter, setIntervalFilter] = useState<string>("all");

  useEffect(() => {
    const sync = () => setStats(loadStats());
    sync();
    return subscribeStats(sync);
  }, []);

  const intervals = useMemo(() => Array.from(new Set(stats.map((s) => s.interval))), [stats]);

  const filtered = useMemo(() => {
    const list = intervalFilter === "all" ? stats : stats.filter((s) => s.interval === intervalFilter);
    return list.slice().sort((a, b) => {
      if (sortBy === "net") return b.netReturnPct - a.netReturnPct;
      if (sortBy === "trades") return b.totalTrades - a.totalTrades;
      return b.winRatePct - a.winRatePct;
    });
  }, [stats, sortBy, intervalFilter]);

  const summary = useMemo(() => summarize(filtered), [filtered]);

  // Zaman dilimi bazlı özet
  const byInterval = useMemo(
    () => intervals.map((iv) => ({ iv, ...summarize(stats.filter((s) => s.interval === iv)) })),
    [intervals, stats]
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-2 rounded-xl border border-sky-500/20 bg-sky-500/[0.05] p-3 text-[11px] text-sky-200 leading-relaxed">
        <Info size={14} className="shrink-0 mt-0.5" />
        <span>
          Bu veriler, grafikte açtığınız coin/zaman dilimlerinde sinyal motorunun <b>geçmiş mumlar üzerindeki
          simülasyonudur</b>; gerçek işlem sonucu veya gelecek garantisi değildir. Ana ekranda bir coini
          izledikçe pano otomatik dolar (aynı coin için en fazla 5 dakikada bir güncellenir).
        </span>
      </div>

      {stats.length === 0 ? (
        <div className="rounded-xl border border-white/5 bg-[#0d0e12] p-8 text-center text-xs text-gray-500">
          Henüz kayıt yok. Ana terminalde farklı coin ve zaman dilimlerini açın; sinyal karnesi burada birikir.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
            <div className="rounded-xl border border-white/5 bg-[#0d0e12] p-3.5">
              <div className="text-[10px] uppercase tracking-wider text-gray-500">Takip Edilen</div>
              <div className="font-mono text-xl font-bold tabular-nums">{summary.entries}</div>
            </div>
            <div className="rounded-xl border border-white/5 bg-[#0d0e12] p-3.5">
              <div className="text-[10px] uppercase tracking-wider text-gray-500">Toplam İşlem</div>
              <div className="font-mono text-xl font-bold tabular-nums">{summary.totalTrades}</div>
            </div>
            <div className="rounded-xl border border-white/5 bg-[#0d0e12] p-3.5">
              <div className="text-[10px] uppercase tracking-wider text-gray-500">Genel Kazanma</div>
              <div className={`font-mono text-xl font-bold tabular-nums ${summary.winRatePct >= 50 ? "text-emerald-400" : "text-amber-300"}`}>
                %{summary.winRatePct.toFixed(1)}
              </div>
            </div>
            <div className="rounded-xl border border-white/5 bg-[#0d0e12] p-3.5">
              <div className="text-[10px] uppercase tracking-wider text-gray-500">Ort. Net Getiri</div>
              <div className={`font-mono text-xl font-bold tabular-nums ${summary.avgNetReturnPct >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                {summary.avgNetReturnPct >= 0 ? "+" : ""}
                {summary.avgNetReturnPct.toFixed(2)}%
              </div>
            </div>
          </div>

          {/* Zaman dilimi karşılaştırması */}
          <div className="rounded-2xl border border-white/5 bg-[#0d0e12] p-3.5 flex flex-col gap-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-dim)] flex items-center gap-2">
              <Trophy size={13} className="text-amber-300" /> Zaman Dilimine Göre Kazanma Oranı
            </div>
            {byInterval.map((b) => (
              <div key={b.iv} className="flex items-center gap-3 text-xs font-mono">
                <span className="w-9 text-gray-300 font-bold">{b.iv}</span>
                <div className="flex-1 h-2 rounded-full bg-rose-500/25 overflow-hidden">
                  <div className="h-full bg-emerald-400" style={{ width: `${Math.min(100, b.winRatePct)}%` }} />
                </div>
                <span className="w-24 text-right tabular-nums text-gray-300">
                  %{b.winRatePct.toFixed(0)} <span className="text-gray-600">({b.totalTrades})</span>
                </span>
              </div>
            ))}
          </div>

          {/* Filtre & sıralama */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1 overflow-x-auto no-scrollbar">
              {["all", ...intervals].map((iv) => (
                <button
                  key={iv}
                  type="button"
                  onClick={() => setIntervalFilter(iv)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border shrink-0 ${
                    intervalFilter === iv
                      ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
                      : "bg-white/5 border-white/10 text-gray-400"
                  }`}
                >
                  {iv === "all" ? "Tümü" : iv}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1 text-[10px]">
              <span className="text-gray-500">Sırala:</span>
              {(
                [
                  ["winRate", "Kazanma"],
                  ["net", "Getiri"],
                  ["trades", "İşlem"],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setSortBy(k)}
                  className={`px-2 py-1 rounded font-semibold ${sortBy === k ? "text-emerald-300 bg-emerald-500/10" : "text-gray-500"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Liste */}
          <div className="flex flex-col gap-2">
            {filtered.map((s) => (
              <div key={s.key} className="rounded-xl border border-white/5 bg-[#0d0e12] p-3.5 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Target size={13} className="text-emerald-400" />
                    <span className="font-bold text-sm text-white">{s.symbol.replace("USDT", "")}</span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/5 border border-white/10 text-gray-300">
                      {s.interval}
                    </span>
                  </div>
                  <span
                    className={`font-mono text-sm font-bold tabular-nums ${
                      s.winRatePct >= 55 ? "text-emerald-400" : s.winRatePct >= 45 ? "text-amber-300" : "text-rose-400"
                    }`}
                  >
                    %{s.winRatePct.toFixed(0)} kazanma
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5 text-[10px] font-mono">
                  <div>
                    <span className="block text-[8px] uppercase text-gray-500 font-sans">İşlem</span>
                    <b className="text-gray-200">
                      {s.wins}K/{s.losses}Z
                    </b>
                  </div>
                  <div>
                    <span className="block text-[8px] uppercase text-gray-500 font-sans">Net</span>
                    <b className={s.netReturnPct >= 0 ? "text-emerald-400" : "text-rose-400"}>
                      {s.netReturnPct >= 0 ? "+" : ""}
                      {s.netReturnPct.toFixed(2)}%
                    </b>
                  </div>
                  <div>
                    <span className="block text-[8px] uppercase text-gray-500 font-sans">Profit F.</span>
                    <b className="text-cyan-300">{s.profitFactor >= 99 ? "∞" : s.profitFactor.toFixed(2)}x</b>
                  </div>
                  <div className="text-right">
                    <span className="block text-[8px] uppercase text-gray-500 font-sans">Max DD</span>
                    <b className="text-rose-300">-{Math.abs(s.maxDrawdownPct).toFixed(1)}%</b>
                  </div>
                </div>
                {s.totalTrades < 5 && (
                  <div className="text-[10px] text-amber-300/80">
                    ⚠ Örneklem küçük ({s.totalTrades} işlem) — istatistiksel olarak güvenilir değil.
                  </div>
                )}
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() => clearStats()}
            className="self-end flex items-center gap-1.5 text-[11px] text-gray-500 hover:text-rose-400"
          >
            <Trash2 size={12} /> Karneyi temizle
          </button>
        </>
      )}
    </div>
  );
}

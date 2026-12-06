"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  TrendingUp,
  TrendingDown,
  RefreshCw,
  Loader2,
  Coins,
  LineChart,
  Layers,
  History,
  ArrowLeftRight,
} from "lucide-react";
import OrderBook from "@/components/dashboard/OrderBook";
import RecentTrades from "@/components/dashboard/RecentTrades";
import CrossExchangeRadar from "@/components/dashboard/CrossExchangeRadar";
import MobileBottomNav from "@/components/MobileBottomNav";

interface MexcTicker {
  symbol: string;
  lastPrice: string;
  priceChangePercent: string;
  quoteVolume: string;
  highPrice: string;
  lowPrice: string;
}

const DEFAULT_SYMBOLS = [
  "BTCUSDT",
  "ETHUSDT",
  "SOLUSDT",
  "MXUSDT",
  "XRPUSDT",
  "DOGEUSDT",
  "SUIUSDT",
  "NEARUSDT",
  "PEPEUSDT",
  "ENAUSDT"
];

export default function MexcPage() {
  const [selectedSymbol, setSelectedSymbol] = useState("BTCUSDT");
  const [tickers, setTickers] = useState<MexcTicker[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [mobileTab, setMobileTab] = useState<"chart" | "book" | "trades" | "radar">("chart");

  const fetchTickers = async () => {
    try {
      const res = await fetch("/api/mexc?endpoint=ticker");
      if (res.ok) {
        const data: MexcTicker[] = await res.json();
        if (Array.isArray(data)) {
          const filtered = DEFAULT_SYMBOLS.map((sym) => {
            const found = data.find((d) => d.symbol === sym);
            return (
              found || {
                symbol: sym,
                lastPrice: "0",
                priceChangePercent: "0",
                quoteVolume: "0",
                highPrice: "0",
                lowPrice: "0",
              }
            );
          });
          setTickers(filtered);
          setLastUpdated(new Date());
        }
      }
    } catch (err) {
      console.error("MEXC tickers error:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchTickers();
    const interval = setInterval(fetchTickers, 4000);
    return () => clearInterval(interval);
  }, []);

  const activeTicker = tickers.find((t) => t.symbol === selectedSymbol);
  const activeChange = parseFloat(activeTicker?.priceChangePercent || "0") * 100;
  const isPositive = activeChange >= 0;

  return (
    <div className="min-h-screen flex flex-col bg-[#08090b] text-white">
      {/* ── HEADER ── */}
      <header className="sticky top-0 z-20 flex items-center justify-between px-3 sm:px-6 py-2.5 sm:py-3 border-b border-white/5 bg-[#08090b]/90 backdrop-blur-xl gap-2">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <Link
            href="/"
            className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white transition-colors shrink-0"
            aria-label="Ana sayfaya dön"
          >
            <ArrowLeft size={16} />
          </Link>
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-700 flex items-center justify-center font-bold text-xs tracking-wider shrink-0">
              MX
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <h1 className="text-sm font-bold truncate">MEXC Terminal</h1>
                <span className="text-[9px] sm:text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 font-semibold border border-emerald-500/20 shrink-0">
                  Global API
                </span>
              </div>
              <p className="hidden sm:block text-[10px] text-gray-500 truncate">
                Doğrudan MEXC Likiditesi &amp; Emir Defteri
              </p>
            </div>
          </div>
        </div>

        {/* Orta Navigasyon Linkleri */}
        <div className="hidden md:flex items-center gap-1 bg-white/[0.03] p-1 rounded-xl border border-white/5 text-xs">
          <Link
            href="/"
            className="px-3 py-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 transition-colors"
          >
            Binance Terminal
          </Link>
          <Link
            href="/screener"
            className="px-3 py-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 transition-colors"
          >
            Token Tarayıcı
          </Link>
          <span className="px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 font-semibold">
            MEXC Terminal
          </span>
        </div>

        {/* Sağ Bilgi / Yenile */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {isLoading && <Loader2 size={14} className="text-gray-500 animate-spin" />}
          {lastUpdated && (
            <span className="text-[10px] text-gray-600 font-mono hidden md:block">
              {lastUpdated.toLocaleTimeString("tr-TR")}
            </span>
          )}
          <button
            onClick={fetchTickers}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-white/5 hover:bg-white/10 rounded-lg text-xs text-gray-300 transition-colors"
          >
            <RefreshCw size={12} />
            <span className="hidden sm:inline">Yenile</span>
          </button>
        </div>
      </header>

      {/* ── PARİTE ŞERİDİ (TICKER BAR) ── */}
      <div className="px-3 sm:px-6 py-2 border-b border-white/5 bg-white/[0.015] overflow-x-auto no-scrollbar flex items-center gap-2">
        {tickers.map((t) => {
          const change = parseFloat(t.priceChangePercent || "0") * 100;
          const pos = change >= 0;
          const isSelected = t.symbol === selectedSymbol;

          return (
            <button
              key={t.symbol}
              onClick={() => setSelectedSymbol(t.symbol)}
              className={`flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs shrink-0 transition-all cursor-pointer border ${
                isSelected
                  ? "bg-emerald-500/15 border-emerald-500/30 text-white shadow-[0_0_15px_rgba(16,185,129,0.1)]"
                  : "bg-white/[0.03] border-white/5 text-gray-400 hover:text-white hover:bg-white/5"
              }`}
            >
              <span className="font-bold">{t.symbol.replace("USDT", "")}</span>
              <span className="font-mono text-white text-[11px] tabular-nums">
                ${parseFloat(t.lastPrice || "0").toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
              </span>
              <span className={`text-[10px] font-semibold tabular-nums ${pos ? "text-emerald-400" : "text-rose-400"}`}>
                {pos ? "+" : ""}
                {change.toFixed(2)}%
              </span>
            </button>
          );
        })}
      </div>

      {/* ── ANA İÇERİK IZGARASI ── */}
      <main className="flex-1 p-2.5 sm:p-4 grid grid-cols-1 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* SOL: SEÇİLİ PARİTE BAŞLIĞI + GRAFİK (3 SÜTUN) */}
        <div className="lg:col-span-3 flex flex-col gap-3 sm:gap-4 min-w-0">
          {/* Seçili Parite Başlık Kartı */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3 p-3.5 sm:p-4 bg-[#0d0e12]/80 border border-white/5 rounded-2xl backdrop-blur">
            <div className="flex items-center justify-between sm:justify-start gap-3">
              <div className="flex items-center gap-2.5 sm:gap-3">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/5 flex items-center justify-center font-bold text-white text-xs sm:text-sm shrink-0">
                  {selectedSymbol.replace("USDT", "")}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base sm:text-lg font-bold">{selectedSymbol}</h2>
                    <span className="text-[11px] text-gray-500">MEXC Spot</span>
                  </div>
                  <div className="text-[11px] text-gray-400 font-mono tabular-nums">
                    24s Hacim: ${(parseFloat(activeTicker?.quoteVolume || "0") / 1e6).toFixed(2)}M
                  </div>
                </div>
              </div>

              <div className="sm:hidden text-right">
                <div className="text-lg font-bold font-mono tabular-nums">
                  ${parseFloat(activeTicker?.lastPrice || "0").toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                </div>
                <div className={`text-xs font-bold inline-flex items-center gap-0.5 font-mono tabular-nums ${isPositive ? "text-emerald-400" : "text-rose-400"}`}>
                  {isPositive ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                  {isPositive ? "+" : ""}
                  {activeChange.toFixed(2)}%
                </div>
              </div>
            </div>

            <div className="hidden sm:flex items-center gap-6">
              <div>
                <div className="text-[10px] text-gray-500 uppercase tracking-wider">Son Fiyat</div>
                <div className="text-xl font-bold font-mono tabular-nums">
                  ${parseFloat(activeTicker?.lastPrice || "0").toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                </div>
              </div>

              <div>
                <div className="text-[10px] text-gray-500 uppercase tracking-wider">24s Değişim</div>
                <div className={`text-base font-bold flex items-center gap-1 font-mono tabular-nums ${isPositive ? "text-emerald-400" : "text-rose-400"}`}>
                  {isPositive ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
                  {isPositive ? "+" : ""}
                  {activeChange.toFixed(2)}%
                </div>
              </div>

              <div>
                <div className="text-[10px] text-gray-500 uppercase tracking-wider">24s En Yüksek / En Düşük</div>
                <div className="text-xs font-mono text-gray-300 tabular-nums">
                  ${parseFloat(activeTicker?.highPrice || "0").toFixed(2)} / ${parseFloat(activeTicker?.lowPrice || "0").toFixed(2)}
                </div>
              </div>
            </div>
          </div>

          {/* Mobil Sekme Barı (< lg) */}
          <div className="lg:hidden grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#0d0e12] border border-white/10">
            <button
              type="button"
              onClick={() => setMobileTab("chart")}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg text-[10px] font-bold transition-all ${
                mobileTab === "chart"
                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/35"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              <LineChart size={13} />
              <span>Grafik</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileTab("book")}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg text-[10px] font-bold transition-all ${
                mobileTab === "book"
                  ? "bg-violet-500/20 text-violet-300 border border-violet-500/35"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              <Layers size={13} />
              <span>Defter</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileTab("trades")}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg text-[10px] font-bold transition-all ${
                mobileTab === "trades"
                  ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/35"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              <History size={13} />
              <span>İşlemler</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileTab("radar")}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg text-[10px] font-bold transition-all ${
                mobileTab === "radar"
                  ? "bg-amber-500/20 text-amber-300 border border-amber-500/35"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              <ArrowLeftRight size={13} />
              <span>Arbitraj</span>
            </button>
          </div>

          {/* Canlı Grafik Alanı (TradingView Iframe - MEXC Spot Feed) */}
          <div
            className={`${
              mobileTab === "chart" ? "block" : "hidden lg:block"
            } flex-1 h-[390px] sm:h-[480px] lg:min-h-[480px] bg-[#0d0e12]/80 border border-white/5 rounded-2xl overflow-hidden p-1 relative`}
          >
            <iframe
              key={selectedSymbol}
              src={`https://s.tradingview.com/widgetembed/?frameElementId=tradingview_mexc&symbol=MEXC%3A${selectedSymbol}&interval=15&hidesidetoolbar=1&symboledit=1&saveimage=1&toolbarbg=f1f3f6&studies=%5B%5D&theme=dark&style=1&timezone=Europe%2FIstanbul&studies_overrides=%7B%7D&overrides=%7B%7D&enabled_features=%5B%5D&disabled_features=%5B%5D&locale=tr`}
              className="w-full h-full border-0 rounded-xl"
              title="MEXC TradingView"
            />
          </div>
        </div>

        {/* SAĞ: EMİR DEFTERİ VE SON İŞLEMLER (1 SÜTUN) */}
        <div
          className={`${
            mobileTab !== "chart" ? "flex" : "hidden lg:flex"
          } lg:col-span-1 flex-col gap-3 sm:gap-4 min-w-0`}
        >
          <div className={`${mobileTab === "book" ? "block" : "hidden lg:block"} h-[380px] lg:h-[320px]`}>
            <OrderBook symbol={selectedSymbol} exchange="mexc" />
          </div>
          <div className={`${mobileTab === "trades" ? "block" : "hidden lg:block"} h-[360px] lg:h-auto lg:min-h-[240px]`}>
            <RecentTrades symbol={selectedSymbol} exchange="mexc" />
          </div>
          <div className={`${mobileTab === "radar" ? "block" : "hidden lg:block"}`}>
            <CrossExchangeRadar />
          </div>
        </div>
      </main>

      {/* ── FOOTER ── */}
      <footer className="px-3 sm:px-6 py-2.5 border-t border-white/5 flex flex-wrap items-center justify-between gap-2 text-[10px] text-gray-600">
        <div className="flex items-center gap-2 sm:gap-3">
          <span className="flex items-center gap-1">
            <Coins size={10} /> MEXC REST API v3
          </span>
          <span className="text-gray-500">Spot · 20 kademe</span>
        </div>
        <span>{tickers.length} parite izleniyor</span>
      </footer>

      <MobileBottomNav />
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import {
  createChart,
  ColorType,
  CrosshairMode,
  CandlestickSeries,
  HistogramSeries,
  LineSeries,
  type IChartApi,
  type ISeriesApi,
  type CandlestickData,
  type HistogramData,
  type Time,
} from "lightweight-charts";
import {
  Maximize2,
  Minimize2,
  ExternalLink,
  ChevronDown,
  Search,
  TrendingUp,
  TrendingDown,
  X,
} from "lucide-react";
import { calculateEMA, buildSignalPayloadFromCandles } from "@/lib/indicators";
import { formatPrice, formatVolume, type CandleData } from "@/lib/utils";

export type QuadExchange = "BINANCE" | "MEXC";

export interface QuadSlot {
  symbol: string;
  exchange: QuadExchange;
}

export interface QuadTickerStats {
  price: number;
  changePct: number;
  high24h: number;
  low24h: number;
  quoteVol24h: number;
}

export const QUICK_COINS = [
  "BTCUSDT",
  "ETHUSDT",
  "SOLUSDT",
  "BNBUSDT",
  "XRPUSDT",
  "DOGEUSDT",
  "SUIUSDT",
  "AVAXUSDT",
  "LINKUSDT",
  "ADAUSDT",
  "PEPEUSDT",
  "WIFUSDT",
  "NEARUSDT",
  "FETUSDT",
  "RENDERUSDT",
  "TAOUSDT",
  "ARBUSDT",
  "OPUSDT",
  "INJUSDT",
  "ENAUSDT",
  "ONDOUSDT",
  "TIAUSDT",
  "APTUSDT",
  "SEIUSDT",
] as const;

export const QUICK_MEXC_COINS = [
  "KASUSDT",
  "MXUSDT",
  "HYPEUSDT",
  "BRETTUSDT",
  "POPCATUSDT",
  "PIUSDT",
  "MOODENGUSDT",
  "MOGUSDT",
  "SPXUSDT",
  "AEROUSDT",
  "FARTCOINUSDT",
  "BGBUSDT",
  "VIRTUALUSDT",
  "AI16ZUSDT",
  "PENGUUSDT",
  "TRUMPUSDT",
  "GRASSUSDT",
  "COREUSDT",
] as const;

interface QuadChartTileProps {
  slotIndex: number;
  symbol: string;
  exchange: QuadExchange;
  interval: string;
  candles: CandleData[];
  stats: QuadTickerStats | undefined;
  showEma: boolean;
  isExpanded: boolean;
  isHero: boolean;
  onChangeSlot: (next: QuadSlot) => void;
  onToggleExpand: () => void;
  onOpenFullTerminal: () => void;
}

export default function QuadChartTile({
  slotIndex,
  symbol,
  exchange,
  interval,
  candles,
  stats,
  showEma,
  isExpanded,
  isHero,
  onChangeSlot,
  onToggleExpand,
  onOpenFullTerminal,
}: QuadChartTileProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const ema20SeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const ema50SeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const lastKeyRef = useRef<string>("");
  const lastCountRef = useRef<number>(0);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerExchange, setPickerExchange] = useState<QuadExchange>(exchange);
  const [searchInput, setSearchInput] = useState("");
  const [flashDir, setFlashDir] = useState<"up" | "down" | null>(null);
  const prevPriceRef = useRef<number>(0);

  const lastCandle = candles.length > 0 ? candles[candles.length - 1] : null;
  const livePrice = stats?.price || lastCandle?.close || 0;
  const changePct = stats?.changePct ?? 0;
  const isUp = changePct >= 0;

  // Live price flash effect
  useEffect(() => {
    if (livePrice <= 0) return;
    if (prevPriceRef.current > 0 && livePrice !== prevPriceRef.current) {
      const dir = livePrice > prevPriceRef.current ? "up" : "down";
      prevPriceRef.current = livePrice;
      const startTimer = window.setTimeout(() => setFlashDir(dir), 0);
      const clearTimer = window.setTimeout(() => setFlashDir(null), 550);
      return () => {
        window.clearTimeout(startTimer);
        window.clearTimeout(clearTimer);
      };
    }
    prevPriceRef.current = livePrice;
  }, [livePrice]);

  // Initialize Lightweight Charts v5 instance once
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = createChart(el, {
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: "#8b95a7",
        fontSize: el.clientWidth < 420 ? 10 : 11,
        fontFamily: "'IBM Plex Mono', 'JetBrains Mono', monospace",
      },
      grid: {
        vertLines: { color: "rgba(255, 255, 255, 0.03)" },
        horzLines: { color: "rgba(255, 255, 255, 0.035)" },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: "rgba(245, 197, 66, 0.3)", labelBackgroundColor: "#141722" },
        horzLine: { color: "rgba(245, 197, 66, 0.3)", labelBackgroundColor: "#141722" },
      },
      rightPriceScale: {
        borderColor: "rgba(255, 255, 255, 0.07)",
        scaleMargins: { top: 0.08, bottom: 0.24 },
        autoScale: true,
      },
      timeScale: {
        borderColor: "rgba(255, 255, 255, 0.07)",
        timeVisible: true,
        secondsVisible: false,
      },
      width: el.clientWidth,
      height: el.clientHeight,
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: "#10b981",
      downColor: "#f43f5e",
      borderUpColor: "#10b981",
      borderDownColor: "#f43f5e",
      wickUpColor: "#34d399",
      wickDownColor: "#fb7185",
    });

    const volumeSeries = chart.addSeries(HistogramSeries, {
      color: "#26a69a",
      priceFormat: { type: "volume" },
      priceScaleId: "vol_scale",
    });
    chart.priceScale("vol_scale").applyOptions({
      scaleMargins: { top: 0.78, bottom: 0 },
      visible: false,
    });

    const ema20Series = chart.addSeries(LineSeries, {
      color: "#22d3ee",
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
      visible: showEma,
    });

    const ema50Series = chart.addSeries(LineSeries, {
      color: "#f59e0b",
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
      visible: showEma,
    });

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    volumeSeriesRef.current = volumeSeries;
    ema20SeriesRef.current = ema20Series;
    ema50SeriesRef.current = ema50Series;

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          chart.applyOptions({
            width,
            height,
            layout: { fontSize: width < 420 ? 10 : 11 },
          });
        }
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
      ema20SeriesRef.current = null;
      ema50SeriesRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Toggle EMA visibility
  useEffect(() => {
    ema20SeriesRef.current?.applyOptions({ visible: showEma });
    ema50SeriesRef.current?.applyOptions({ visible: showEma });
  }, [showEma]);

  // Sync candles into chart (full setData on symbol/interval change, incremental update on live tick)
  useEffect(() => {
    if (!candleSeriesRef.current || candles.length === 0) return;

    const key = `${exchange}_${symbol}_${interval}`;
    const isFull =
      lastKeyRef.current !== key ||
      lastCountRef.current === 0 ||
      Math.abs(candles.length - lastCountRef.current) > 1;

    if (isFull) {
      lastKeyRef.current = key;
      // Deduplicate & ensure strictly ascending timestamps for Lightweight Charts
      const dedupMap = new Map<number, CandleData>();
      for (const c of candles) {
        if (Number.isFinite(c.time) && Number.isFinite(c.close)) {
          dedupMap.set(c.time, c);
        }
      }
      const sorted = Array.from(dedupMap.values()).sort((a, b) => a.time - b.time);
      if (sorted.length === 0) return;

      const cData: CandlestickData<Time>[] = sorted.map((c) => ({
        time: c.time as Time,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }));
      const vData: HistogramData<Time>[] = sorted.map((c) => ({
        time: c.time as Time,
        value: c.volume,
        color: c.close >= c.open ? "rgba(16, 185, 129, 0.28)" : "rgba(244, 63, 94, 0.28)",
      }));
      candleSeriesRef.current.setData(cData);
      volumeSeriesRef.current?.setData(vData);
      ema20SeriesRef.current?.setData(calculateEMA(sorted, 20));
      ema50SeriesRef.current?.setData(calculateEMA(sorted, 50));
      chartRef.current?.timeScale().fitContent();
      chartRef.current?.priceScale("right").applyOptions({ autoScale: true });
    } else {
      const last = candles[candles.length - 1];
      const t = last.time as Time;
      candleSeriesRef.current.update({
        time: t,
        open: last.open,
        high: last.high,
        low: last.low,
        close: last.close,
      });
      volumeSeriesRef.current?.update({
        time: t,
        value: last.volume,
        color: last.close >= last.open ? "rgba(16, 185, 129, 0.28)" : "rgba(244, 63, 94, 0.28)",
      });
      const e20 = calculateEMA(candles, 20);
      const e50 = calculateEMA(candles, 50);
      if (e20.length > 0) ema20SeriesRef.current?.update(e20[e20.length - 1]);
      if (e50.length > 0) ema50SeriesRef.current?.update(e50[e50.length - 1]);
    }
    lastCountRef.current = candles.length;
  }, [candles, symbol, exchange, interval]);

  // Compute live signal + RSI + buy pressure from candles
  const signal = candles.length >= 25 ? buildSignalPayloadFromCandles(symbol, candles) : null;
  const score = signal?.score ?? 50;
  const rsi = signal?.indicators?.rsi ?? null;
  const buyPct =
    lastCandle && lastCandle.volume > 0 && lastCandle.taker_buy_volume !== undefined
      ? Math.min(100, Math.max(0, (lastCandle.taker_buy_volume / lastCandle.volume) * 100))
      : signal?.indicators?.buy_pressure_pct ?? 50;

  const base = symbol.replace("USDT", "");
  const sourceCoins = pickerExchange === "MEXC" ? QUICK_MEXC_COINS : QUICK_COINS;
  const filteredQuickCoins = sourceCoins.filter((c) =>
    c.toLowerCase().includes(searchInput.trim().toLowerCase())
  );

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = searchInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!cleaned) return;
    const normalized = cleaned.endsWith("USDT") ? cleaned : `${cleaned}USDT`;
    onChangeSlot({ symbol: normalized, exchange: pickerExchange });
    setSearchInput("");
    setPickerOpen(false);
  };

  const scoreTone =
    score >= 60
      ? "bg-emerald-500/15 text-emerald-300 border-emerald-400/35"
      : score <= 38
      ? "bg-rose-500/15 text-rose-300 border-rose-400/35"
      : "bg-amber-500/10 text-amber-200 border-amber-400/30";

  return (
    <article
      className={`relative flex flex-col rounded-2xl border bg-gradient-to-b from-[#0f121a] via-[#0b0d13] to-[#08090d] transition-all duration-300 overflow-hidden shadow-[0_12px_40px_rgba(0,0,0,0.55)] ${
        score >= 68
          ? "border-emerald-500/30 hover:border-emerald-400/50"
          : score <= 35
          ? "border-rose-500/30 hover:border-rose-400/50"
          : "border-amber-400/15 hover:border-amber-300/35"
      }`}
    >
      {/* Subtle VIP top hairline glow */}
      <div
        className={`h-[1.5px] w-full ${
          isUp
            ? "bg-gradient-to-r from-transparent via-emerald-400/60 to-transparent"
            : "bg-gradient-to-r from-transparent via-rose-400/60 to-transparent"
        }`}
      />

      {/* Tile Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-white/[0.06] bg-black/30">
        {/* Left: Slot badge + Coin Picker + Live Price */}
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-400/10 border border-amber-400/25 text-amber-300 shrink-0">
            0{slotIndex + 1}
          </span>

          <button
            type="button"
            onClick={() => {
              setPickerExchange(exchange);
              setPickerOpen((v) => !v);
            }}
            className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white/[0.05] hover:bg-white/10 border border-white/10 text-xs font-extrabold text-white transition-colors cursor-pointer shrink-0"
            title="Bu slottaki coini veya borsayı değiştir"
          >
            <span>{base}</span>
            <span className="text-[9px] font-mono text-gray-400 font-normal">/USDT</span>
            <span
              className={`text-[8px] font-mono font-bold px-1 py-px rounded border ${
                exchange === "MEXC"
                  ? "bg-sky-500/15 border-sky-400/35 text-sky-300"
                  : "bg-amber-500/10 border-amber-400/30 text-amber-300"
              }`}
            >
              {exchange === "MEXC" ? "MX" : "BN"}
            </span>
            <ChevronDown size={11} className="text-amber-300" />
          </button>

          <div
            className={`px-2 py-0.5 rounded-lg font-mono text-xs sm:text-sm font-bold tabular-nums transition-colors ${
              flashDir === "up"
                ? "flash-up text-emerald-300"
                : flashDir === "down"
                ? "flash-down text-rose-300"
                : "text-white"
            }`}
          >
            ${livePrice > 0 ? formatPrice(livePrice) : "—"}
          </div>

          {stats && (
            <span
              className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded font-mono text-[10px] font-bold tabular-nums ${
                isUp
                  ? "bg-emerald-500/15 text-emerald-400"
                  : "bg-rose-500/15 text-rose-400"
              }`}
            >
              {isUp ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
              {isUp ? "+" : ""}
              {changePct.toFixed(2)}%
            </span>
          )}
        </div>

        {/* Right: Live Signal Score + RSI + Expand / Open */}
        <div className="flex items-center gap-1.5 ml-auto">
          {rsi !== null && (
            <span className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/[0.04] border border-white/5 font-mono text-[10px] text-gray-300 tabular-nums">
              <span className="text-gray-500">RSI</span>
              <b className={rsi >= 70 ? "text-rose-400" : rsi <= 30 ? "text-emerald-400" : "text-violet-300"}>
                {rsi.toFixed(0)}
              </b>
            </span>
          )}

          <span className={`px-2 py-0.5 rounded-md border font-mono text-[10px] font-extrabold tabular-nums ${scoreTone}`}>
            {score}P
          </span>

          <button
            type="button"
            onClick={onOpenFullTerminal}
            className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/10 text-gray-400 hover:text-emerald-300 transition-colors cursor-pointer"
            title="Ana terminalde detaylı aç"
            aria-label="Ana terminalde aç"
          >
            <ExternalLink size={12} />
          </button>

          <button
            type="button"
            onClick={onToggleExpand}
            className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
              isExpanded
                ? "bg-amber-400/20 border-amber-400/40 text-amber-200"
                : "bg-white/[0.04] hover:bg-white/10 border-transparent text-gray-400 hover:text-white"
            }`}
            title={isExpanded ? "4'lü görünüme dön" : "Bu grafiği tam ekran büyüt"}
            aria-label={isExpanded ? "Küçült" : "Büyüt"}
          >
            {isExpanded ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
          </button>
        </div>
      </div>

      {/* Inline VIP Coin Switcher Overlay */}
      {pickerOpen && (
        <div className="absolute inset-x-2 top-12 z-30 rounded-xl border border-amber-400/30 bg-[#0b0d14]/95 backdrop-blur-xl p-2.5 shadow-2xl flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-black/50 border border-white/10 p-0.5 text-[10px] font-mono">
              <button
                type="button"
                onClick={() => setPickerExchange("BINANCE")}
                className={`px-2 py-1 rounded-md font-bold transition-colors cursor-pointer ${
                  pickerExchange === "BINANCE"
                    ? "bg-amber-400/20 text-amber-200 border border-amber-400/40"
                    : "text-gray-400 hover:text-white"
                }`}
              >
                BINANCE
              </button>
              <button
                type="button"
                onClick={() => setPickerExchange("MEXC")}
                className={`px-2 py-1 rounded-md font-bold transition-colors cursor-pointer ${
                  pickerExchange === "MEXC"
                    ? "bg-sky-500/20 text-sky-200 border border-sky-400/40"
                    : "text-gray-400 hover:text-white"
                }`}
              >
                MEXC (2000+ Coin)
              </button>
            </div>
            <button
              type="button"
              onClick={() => setPickerOpen(false)}
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white"
              aria-label="Kapat"
            >
              <X size={13} />
            </button>
          </div>

          <form onSubmit={handleCustomSubmit} className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-500" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={
                  pickerExchange === "MEXC"
                    ? "Herhangi bir MEXC coini yaz (KAS, HYPE, PI) + Enter"
                    : "Coin yaz (BTC, SOL, SUI...) + Enter"
                }
                autoFocus
                className="w-full pl-7 pr-2.5 py-1.5 rounded-lg bg-black/50 border border-white/10 text-xs font-mono uppercase text-white placeholder-gray-500 focus:outline-none focus:border-amber-400/50"
              />
            </div>
          </form>

          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 max-h-[140px] overflow-y-auto custom-scrollbar">
            {filteredQuickCoins.map((c) => {
              const active = c === symbol && pickerExchange === exchange;
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    onChangeSlot({ symbol: c, exchange: pickerExchange });
                    setSearchInput("");
                    setPickerOpen(false);
                  }}
                  className={`px-2 py-1 rounded-md text-[10px] font-mono font-bold transition-colors cursor-pointer ${
                    active
                      ? pickerExchange === "MEXC"
                        ? "bg-sky-500/20 text-sky-200 border border-sky-400/40"
                        : "bg-amber-400/20 text-amber-200 border border-amber-400/40"
                      : "bg-white/[0.04] hover:bg-white/10 text-gray-300 border border-transparent"
                  }`}
                >
                  {c.replace("USDT", "")}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Chart Canvas */}
      <div
        className={`relative w-full ${
          isExpanded
            ? "h-[520px] sm:h-[620px] lg:h-[calc(100vh-195px)]"
            : isHero
            ? "h-[300px] sm:h-[360px] lg:h-[420px]"
            : "h-[240px] sm:h-[270px] lg:h-[calc((100vh-210px)/2)] lg:min-h-[245px]"
        }`}
      >
        <div ref={containerRef} className="absolute inset-0" />
        {candles.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center text-[11px] font-mono text-gray-500 pointer-events-none">
            {base}/USDT canlı akış bağlanıyor...
          </div>
        )}
      </div>

      {/* Micro VIP Footer: Buyer/Seller Pressure + 24h Range & Volume */}
      <div className="px-3 py-1.5 border-t border-white/[0.05] bg-black/30 flex items-center justify-between gap-3 text-[10px] font-mono">
        <div className="flex items-center gap-1.5 flex-1 max-w-[190px]">
          <span className="text-emerald-400 font-bold tabular-nums">%{buyPct.toFixed(0)}</span>
          <div className="flex-1 h-1.5 rounded-full bg-rose-500/40 overflow-hidden flex">
            <div
              className="h-full bg-emerald-400 transition-all duration-300"
              style={{ width: `${buyPct}%` }}
            />
          </div>
          <span className="text-rose-400 font-bold tabular-nums">%{(100 - buyPct).toFixed(0)}</span>
        </div>

        <div className="flex items-center gap-2.5 text-gray-400 tabular-nums shrink-0">
          {stats && (
            <>
              <span className="hidden sm:inline">
                L:<b className="text-gray-300 ml-0.5">${formatPrice(stats.low24h)}</b>
              </span>
              <span className="hidden sm:inline">
                H:<b className="text-gray-300 ml-0.5">${formatPrice(stats.high24h)}</b>
              </span>
              <span>
                Vol:<b className="text-white ml-0.5">${formatVolume(stats.quoteVol24h)}</b>
              </span>
            </>
          )}
        </div>
      </div>
    </article>
  );
}

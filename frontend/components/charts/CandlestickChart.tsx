"use client";

// TradingView Lightweight Charts v5 integration with real-time updates
// Renders candlestick chart with volume, full EMA overlay paths, Bollinger Bands, VWAP, and interactive toggles

import { useEffect, useRef, useState } from "react";
import { SlidersHorizontal, Sparkles, X } from "lucide-react";
import {
  createChart,
  createSeriesMarkers,
  ColorType,
  CrosshairMode,
  CandlestickSeries,
  HistogramSeries,
  LineSeries,
  LineStyle,
  type IChartApi,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type IPriceLine,
  type CandlestickData,
  type HistogramData,
  type Time,
} from "lightweight-charts";
import { useDashboardStore } from "@/lib/store";
import {
  calculateEMA,
  calculateBollingerBands,
  calculateRSI,
  calculateMACD,
  calculateVWAP,
  calculateSignalMarkers,
  type ChartSignalMarker,
} from "@/lib/indicators";
import { formatNumber, formatVolume, type CandleData } from "@/lib/utils";
import { analyzeOrderBookImpact, type PriceImpactAnalysis } from "@/lib/orderBookImpact";
import {
  analyzeLiquidationMagnets,
  calculateVolumeProfile,
  detectCandlePattern,
  analyzeSmartMoneyStructure,
  runSignalBacktest,
} from "@/lib/chartAnalytics";
import type { FuturesIntelPayload } from "@/app/api/market/futures/[symbol]/route";

type MarkersPluginApi = ISeriesMarkersPluginApi<Time>;

export default function CandlestickChart() {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const ema20SeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const ema50SeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const ema200SeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const bbUpperRef = useRef<ISeriesApi<"Line"> | null>(null);
  const bbMiddleRef = useRef<ISeriesApi<"Line"> | null>(null);
  const bbLowerRef = useRef<ISeriesApi<"Line"> | null>(null);
  const vwapSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const markersPluginRef = useRef<MarkersPluginApi | null>(null);
  const currentMarkersRef = useRef<ChartSignalMarker[]>([]);

  // RSI & MACD References
  const rsiSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const macdLineRef = useRef<ISeriesApi<"Line"> | null>(null);
  const macdSignalRef = useRef<ISeriesApi<"Line"> | null>(null);
  const macdHistRef = useRef<ISeriesApi<"Histogram"> | null>(null);

  // Emir Defteri Fiyat Etkisi (Destek & Direnç Duvarı) Fiyat Çizgileri
  const bidWallLineRef = useRef<IPriceLine | null>(null);
  const askWallLineRef = useRef<IPriceLine | null>(null);
  const tradePlanLinesRef = useRef<IPriceLine[]>([]);
  const swingHighLineRef = useRef<IPriceLine | null>(null);
  const swingLowLineRef = useRef<IPriceLine | null>(null);
  const pocLineRef = useRef<IPriceLine | null>(null);
  const shortLiqLineRef = useRef<IPriceLine | null>(null);
  const longLiqLineRef = useRef<IPriceLine | null>(null);
  const candlesByTimeRef = useRef<Map<number, CandleData>>(new Map());
  const [bookImpact, setBookImpact] = useState<PriceImpactAnalysis | null>(null);
  const [hoveredCandle, setHoveredCandle] = useState<CandleData | null>(null);
  const [countdownText, setCountdownText] = useState<string>("00:00");
  const [futuresIntel, setFuturesIntel] = useState<FuturesIntelPayload | null>(null);

  const lastCandleCountRef = useRef<number>(0);
  const activeSymbol = useDashboardStore((s) => s.activeSymbol);
  const activeInterval = useDashboardStore((s) => s.activeInterval);
  const chartTradePlan = useDashboardStore((s) => s.chartTradePlan);
  const prevKeyRef = useRef<string>(`${activeSymbol}_${activeInterval}`);

  const candles = useDashboardStore((s) => s.candles);
  const signalData = useDashboardStore((s) => s.signalData);

  // Indicator toggles state — clean institutional default (zero axis clutter; 1-click Pro mode or Katmanlar menu)
  const [toggles, setToggles] = useState({
    chartInfo: true,
    vpvr: false,
    liqMagnet: false,
    backtest: false,
    ema: true,
    bb: false,
    vwap: false,
    signals: true,
    obImpact: false,
    rsi: false,
    macd: false,
  });
  const [layersMenuOpen, setLayersMenuOpen] = useState(false);

  const activeLayerCount = Object.entries(toggles).filter(
    ([k, v]) => k !== "backtest" && v
  ).length;

  const isProMode = toggles.vpvr && toggles.obImpact && toggles.liqMagnet;

  const applyPreset = (mode: "clean" | "pro") => {
    if (mode === "clean") {
      setToggles({
        chartInfo: true,
        vpvr: false,
        liqMagnet: false,
        backtest: false,
        ema: true,
        bb: false,
        vwap: false,
        signals: true,
        obImpact: false,
        rsi: false,
        macd: false,
      });
    } else {
      setToggles({
        chartInfo: true,
        vpvr: true,
        liqMagnet: true,
        backtest: false,
        ema: true,
        bb: false,
        vwap: true,
        signals: true,
        obImpact: true,
        rsi: false,
        macd: false,
      });
    }
  };

  // Initialize chart
  useEffect(() => {
    if (!chartContainerRef.current) return;

    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: "#9ca3af",
        fontSize: 12,
      },
      grid: {
        vertLines: { color: "rgba(255, 255, 255, 0.04)" },
        horzLines: { color: "rgba(255, 255, 255, 0.04)" },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: "rgba(255, 255, 255, 0.2)",
          labelBackgroundColor: "#1e1e2e",
        },
        horzLine: {
          color: "rgba(255, 255, 255, 0.2)",
          labelBackgroundColor: "#1e1e2e",
        },
      },
      rightPriceScale: {
        borderColor: "rgba(255, 255, 255, 0.1)",
        scaleMargins: { top: 0.08, bottom: 0.35 },
        autoScale: true,
      },
      timeScale: {
        borderColor: "rgba(255, 255, 255, 0.1)",
        timeVisible: true,
        secondsVisible: false,
      },
      width: chartContainerRef.current.clientWidth,
      height: chartContainerRef.current.clientHeight,
    });

    // Candlestick series (v5 API)
    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: "#00e676",
      downColor: "#ef5350",
      borderUpColor: "#00e676",
      borderDownColor: "#ef5350",
      wickUpColor: "#00e676",
      wickDownColor: "#ef5350",
    });

    // Dedicated independent scale for volume
    const volumeSeries = chart.addSeries(HistogramSeries, {
      color: "#26a69a",
      priceFormat: { type: "volume" },
      priceScaleId: "volume_scale",
    });

    chart.priceScale("volume_scale").applyOptions({
      scaleMargins: { top: 0.70, bottom: 0.22 },
      visible: false,
    });

    // RSI Pane
    const rsiSeries = chart.addSeries(LineSeries, {
      color: "#9333ea", // Purple
      lineWidth: 2,
      priceScaleId: "rsi_scale",
      priceLineVisible: false,
      lastValueVisible: false,
      visible: toggles.rsi,
    });

    chart.priceScale("rsi_scale").applyOptions({
      scaleMargins: { top: 0.78, bottom: 0.12 },
      visible: false,
    });

    // MACD Pane
    const macdHistSeries = chart.addSeries(HistogramSeries, {
      priceScaleId: "macd_scale",
      priceLineVisible: false,
      lastValueVisible: false,
      visible: toggles.macd,
    });
    
    const macdLineSeries = chart.addSeries(LineSeries, {
      color: "#3b82f6", // Blue
      lineWidth: 2,
      priceScaleId: "macd_scale",
      priceLineVisible: false,
      lastValueVisible: false,
      visible: toggles.macd,
    });
    
    const macdSignalSeries = chart.addSeries(LineSeries, {
      color: "#f59e0b", // Orange
      lineWidth: 2,
      priceScaleId: "macd_scale",
      priceLineVisible: false,
      lastValueVisible: false,
      visible: toggles.macd,
    });

    chart.priceScale("macd_scale").applyOptions({
      scaleMargins: { top: 0.88, bottom: 0 },
      visible: false,
    });

    // EMA lines (v5 API) — values shown in top legend, right-axis labels disabled to prevent collision
    const ema20Series = chart.addSeries(LineSeries, {
      color: "#00bcd4", // Cyan
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
      visible: toggles.ema,
    });

    const ema50Series = chart.addSeries(LineSeries, {
      color: "#ff9800", // Orange
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
      visible: toggles.ema,
    });

    const ema200Series = chart.addSeries(LineSeries, {
      color: "#94a3b8", // Slate silver
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
      visible: toggles.ema,
    });

    // Bollinger Bands (v5 API)
    const bbUpper = chart.addSeries(LineSeries, {
      color: "rgba(186, 104, 200, 0.7)",
      lineWidth: 1,
      lineStyle: 2, // Dashed
      priceLineVisible: false,
      lastValueVisible: false,
      visible: toggles.bb,
    });

    const bbMiddle = chart.addSeries(LineSeries, {
      color: "rgba(186, 104, 200, 0.4)",
      lineWidth: 1,
      lineStyle: 3, // Dotted
      priceLineVisible: false,
      lastValueVisible: false,
      visible: toggles.bb,
    });

    const bbLower = chart.addSeries(LineSeries, {
      color: "rgba(186, 104, 200, 0.7)",
      lineWidth: 1,
      lineStyle: 2, // Dashed
      priceLineVisible: false,
      lastValueVisible: false,
      visible: toggles.bb,
    });

    // VWAP Line (Neon Magenta)
    const vwapSeries = chart.addSeries(LineSeries, {
      color: "#e040fb",
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
      visible: toggles.vwap,
    });

    // Series Markers Plugin (v5 API)
    const markersPlugin = createSeriesMarkers(candleSeries);
    markersPluginRef.current = markersPlugin;

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    volumeSeriesRef.current = volumeSeries;
    ema20SeriesRef.current = ema20Series;
    ema50SeriesRef.current = ema50Series;
    ema200SeriesRef.current = ema200Series;
    bbUpperRef.current = bbUpper;
    bbMiddleRef.current = bbMiddle;
    bbLowerRef.current = bbLower;
    vwapSeriesRef.current = vwapSeries;
    
    rsiSeriesRef.current = rsiSeries;
    macdHistRef.current = macdHistSeries;
    macdLineRef.current = macdLineSeries;
    macdSignalRef.current = macdSignalSeries;

    // Crosshair (İmleç) Canlı Mum Denetçisi aboneliği
    chart.subscribeCrosshairMove((param) => {
      if (!param.time || !param.point) {
        setHoveredCandle(null);
        return;
      }
      const t = typeof param.time === "number" ? param.time : Number(param.time);
      const found = candlesByTimeRef.current.get(t);
      setHoveredCandle(found ?? null);
    });

    // Resize observer (guard zero dimensions when tab is hidden on mobile & adapt font size)
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          chart.applyOptions({
            width,
            height,
            layout: { fontSize: width < 480 ? 10 : 12 },
          });
        }
      }
    });
    resizeObserver.observe(chartContainerRef.current);

    return () => {
      resizeObserver.disconnect();
      chart.remove();
      chartRef.current = null;
    };
  }, []);

  // Update visibility on toggle changes
  useEffect(() => {
    ema20SeriesRef.current?.applyOptions({ visible: toggles.ema });
    ema50SeriesRef.current?.applyOptions({ visible: toggles.ema });
    ema200SeriesRef.current?.applyOptions({ visible: toggles.ema });
    bbUpperRef.current?.applyOptions({ visible: toggles.bb });
    bbMiddleRef.current?.applyOptions({ visible: toggles.bb });
    bbLowerRef.current?.applyOptions({ visible: toggles.bb });
    vwapSeriesRef.current?.applyOptions({ visible: toggles.vwap });
    rsiSeriesRef.current?.applyOptions({ visible: toggles.rsi });
    macdHistRef.current?.applyOptions({ visible: toggles.macd });
    macdLineRef.current?.applyOptions({ visible: toggles.macd });
    macdSignalRef.current?.applyOptions({ visible: toggles.macd });

    if (markersPluginRef.current) {
      markersPluginRef.current.setMarkers(toggles.signals ? currentMarkersRef.current : []);
    }
  }, [toggles]);

  // Symbol or interval switch detection: clean up old series
  useEffect(() => {
    const currentKey = `${activeSymbol}_${activeInterval}`;
    if (prevKeyRef.current !== currentKey) {
      prevKeyRef.current = currentKey;
      lastCandleCountRef.current = 0;
      candlesByTimeRef.current = new Map();
      setHoveredCandle(null);

      // Clear all series completely on symbol switch
      candleSeriesRef.current?.setData([]);
      volumeSeriesRef.current?.setData([]);
      ema20SeriesRef.current?.setData([]);
      ema50SeriesRef.current?.setData([]);
      ema200SeriesRef.current?.setData([]);
      bbUpperRef.current?.setData([]);
      bbMiddleRef.current?.setData([]);
      bbLowerRef.current?.setData([]);
      vwapSeriesRef.current?.setData([]);
      markersPluginRef.current?.setMarkers([]);
      currentMarkersRef.current = [];
      
      rsiSeriesRef.current?.setData([]);
      macdHistRef.current?.setData([]);
      macdLineRef.current?.setData([]);
      macdSignalRef.current?.setData([]);
    }
  }, [activeSymbol, activeInterval]);

  // Update data when candles change
  useEffect(() => {
    if (!candleSeriesRef.current || candles.length === 0) return;

    const nextMap = new Map<number, CandleData>();
    for (const c of candles) {
      nextMap.set(c.time, c);
    }
    candlesByTimeRef.current = nextMap;

    const isFullUpdate =
      lastCandleCountRef.current === 0 ||
      Math.abs(candles.length - lastCandleCountRef.current) > 1;

    if (isFullUpdate) {
      // Full history load — map and set all series data
      const candleData: CandlestickData<Time>[] = candles.map((c) => ({
        time: c.time as Time,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }));

      const volumeData: HistogramData<Time>[] = candles.map((c) => ({
        time: c.time as Time,
        value: c.volume,
        color:
          c.close >= c.open
            ? "rgba(0, 230, 118, 0.35)"
            : "rgba(239, 83, 80, 0.35)",
      }));

      // Calculate continuous historical indicator lines across all candles
      const ema20Data = calculateEMA(candles, 20);
      const ema50Data = calculateEMA(candles, 50);
      const ema200Data = calculateEMA(candles, 200);
      const bbData = calculateBollingerBands(candles, 20, 2.0);
      const vwapData = calculateVWAP(candles);
      const rsiData = calculateRSI(candles, 14);
      const macdData = calculateMACD(candles);
      const signalMarkers = calculateSignalMarkers(candles);
      
      currentMarkersRef.current = signalMarkers;

      // MACD Histogram colors
      const macdHistFormatted: HistogramData<Time>[] = macdData.histogram.map((p) => ({
        time: p.time,
        value: p.value,
        color: p.value >= 0 ? "rgba(0, 230, 118, 0.6)" : "rgba(239, 83, 80, 0.6)",
      }));

      // Populate chart series
      candleSeriesRef.current.setData(candleData);
      volumeSeriesRef.current?.setData(volumeData);
      ema20SeriesRef.current?.setData(ema20Data);
      ema50SeriesRef.current?.setData(ema50Data);
      ema200SeriesRef.current?.setData(ema200Data);
      bbUpperRef.current?.setData(bbData.upper);
      bbMiddleRef.current?.setData(bbData.middle);
      bbLowerRef.current?.setData(bbData.lower);
      vwapSeriesRef.current?.setData(vwapData);
      
      if (markersPluginRef.current) {
        markersPluginRef.current.setMarkers(toggles.signals ? signalMarkers : []);
      }

      rsiSeriesRef.current?.setData(rsiData);
      macdHistRef.current?.setData(macdHistFormatted);
      macdLineRef.current?.setData(macdData.macdLine);
      macdSignalRef.current?.setData(macdData.signalLine);

      lastCandleCountRef.current = candles.length;

      // Auto-fit content and ensure price scale matches active symbol bounds
      chartRef.current?.timeScale().fitContent();
      chartRef.current?.priceScale("right").applyOptions({ autoScale: true });
    } else {
      // Incremental live update for latest candle
      const last = candles[candles.length - 1];
      const lastTime = last.time as Time;

      candleSeriesRef.current.update({
        time: lastTime,
        open: last.open,
        high: last.high,
        low: last.low,
        close: last.close,
      });

      volumeSeriesRef.current?.update({
        time: lastTime,
        value: last.volume,
        color:
          last.close >= last.open
            ? "rgba(0, 230, 118, 0.35)"
            : "rgba(239, 83, 80, 0.35)",
      });

      // Update indicator points if signalData provides them
      if (signalData?.indicators) {
        const ind = signalData.indicators;
        if (ind.ema_20 !== null) {
          ema20SeriesRef.current?.update({ time: lastTime, value: ind.ema_20 });
        }
        if (ind.ema_50 !== null) {
          ema50SeriesRef.current?.update({ time: lastTime, value: ind.ema_50 });
        }
        if (ind.ema_200 !== null) {
          ema200SeriesRef.current?.update({ time: lastTime, value: ind.ema_200 });
        }
        if (ind.bb_upper !== null) {
          bbUpperRef.current?.update({ time: lastTime, value: ind.bb_upper });
        }
        if (ind.bb_middle !== null) {
          bbMiddleRef.current?.update({ time: lastTime, value: ind.bb_middle });
        }
        if (ind.bb_lower !== null) {
          bbLowerRef.current?.update({ time: lastTime, value: ind.bb_lower });
        }
        if (ind.vwap !== null) {
          vwapSeriesRef.current?.update({ time: lastTime, value: ind.vwap });
        }
        if (ind.rsi !== null && ind.rsi !== undefined) {
          rsiSeriesRef.current?.update({ time: lastTime, value: ind.rsi });
        }
        if (ind.macd_histogram !== null && ind.macd_line !== null && ind.macd_signal !== null) {
          macdHistRef.current?.update({ 
            time: lastTime, 
            value: ind.macd_histogram, 
            color: ind.macd_histogram >= 0 ? "rgba(0, 230, 118, 0.6)" : "rgba(239, 83, 80, 0.6)" 
          });
          macdLineRef.current?.update({ time: lastTime, value: ind.macd_line });
          macdSignalRef.current?.update({ time: lastTime, value: ind.macd_signal });
        }
      }
    }
  }, [candles, signalData, toggles.signals]);

  // Canlı Emir Defteri Fiyat Etkisi (L2 Depth20) Bağlantısı
  useEffect(() => {
    setBookImpact(null);
    const hosts = [
      "wss://data-stream.binance.vision:9443/ws",
      "wss://stream.binance.com:9443/ws",
    ];
    const cleanSym = activeSymbol.toLowerCase();
    let hostIndex = 0;
    let disposed = false;
    let gotData = false;
    let ws: WebSocket | null = null;
    let retryTimer: NodeJS.Timeout | null = null;
    let lastEmit = 0;

    const connect = () => {
      if (disposed) return;
      gotData = false;
      try {
        const socket = new WebSocket(`${hosts[hostIndex]}/${cleanSym}@depth20@100ms`);
        ws = socket;

        socket.onmessage = (event) => {
          if (disposed) return;
          const now = Date.now();
          if (now - lastEmit < 600) return; // Grafik performansını korumak için 600ms throttle
          try {
            const data = JSON.parse(event.data);
            if (Array.isArray(data.bids) && Array.isArray(data.asks) && data.bids.length > 0) {
              gotData = true;
              lastEmit = now;
              const analysis = analyzeOrderBookImpact(data.bids, data.asks);
              if (analysis) setBookImpact(analysis);
            }
          } catch {
            // ignore malformed frame
          }
        };

        const failOver = () => {
          if (disposed) return;
          socket.onclose = null;
          socket.onerror = null;
          if (!gotData) hostIndex = (hostIndex + 1) % hosts.length;
          retryTimer = setTimeout(connect, gotData ? 1500 : 2000);
        };
        socket.onerror = failOver;
        socket.onclose = failOver;
      } catch {
        retryTimer = setTimeout(connect, 2500);
      }
    };

    connect();

    return () => {
      disposed = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (ws) {
        ws.onclose = null;
        ws.onerror = null;
        ws.close();
      }
    };
  }, [activeSymbol]);

  // Emir Defteri Destek / Direnç Duvarlarını Mum Grafiğine Fiyat Çizgisi Olarak Çiz
  useEffect(() => {
    const series = candleSeriesRef.current;
    if (!series) return;

    if (bidWallLineRef.current) {
      try {
        series.removePriceLine(bidWallLineRef.current);
      } catch {
        // ignore if already removed
      }
      bidWallLineRef.current = null;
    }

    if (askWallLineRef.current) {
      try {
        series.removePriceLine(askWallLineRef.current);
      } catch {
        // ignore if already removed
      }
      askWallLineRef.current = null;
    }

    if (!toggles.obImpact || !bookImpact || candles.length === 0) return;

    if (bookImpact.topBidWall) {
      bidWallLineRef.current = series.createPriceLine({
        price: bookImpact.topBidWall.price,
        color: "rgba(16, 185, 129, 0.85)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: `Alış $${formatVolume(bookImpact.topBidWall.usd)}`,
      });
    }

    if (bookImpact.topAskWall) {
      askWallLineRef.current = series.createPriceLine({
        price: bookImpact.topAskWall.price,
        color: "rgba(239, 68, 68, 0.85)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: `Satış $${formatVolume(bookImpact.topAskWall.usd)}`,
      });
    }
  }, [bookImpact, toggles.obImpact, candles.length]);

  // Akıllı TP / SL Simülatöründen Gelen İşlem Planı Çizgilerini Mum Grafiğine Çiz
  useEffect(() => {
    const series = candleSeriesRef.current;
    if (!series) return;

    for (const line of tradePlanLinesRef.current) {
      try {
        series.removePriceLine(line);
      } catch {
        // ignore if already removed
      }
    }
    tradePlanLinesRef.current = [];

    if (!chartTradePlan || chartTradePlan.symbol !== activeSymbol || candles.length === 0) return;

    const entryLine = series.createPriceLine({
      price: chartTradePlan.entry,
      color: "#60a5fa",
      lineWidth: 1,
      lineStyle: LineStyle.Dotted,
      axisLabelVisible: true,
      title: `⚡ Giriş (${chartTradePlan.direction.toUpperCase()})`,
    });

    const slLine = series.createPriceLine({
      price: chartTradePlan.sl,
      color: "#f43f5e",
      lineWidth: 2,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: "🛑 Stop-Loss",
    });

    const tp1Line = series.createPriceLine({
      price: chartTradePlan.tp1,
      color: "#34d399",
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: "🎯 TP 1 (1:1.5)",
    });

    const tp2Line = series.createPriceLine({
      price: chartTradePlan.tp2,
      color: "#10b981",
      lineWidth: 2,
      lineStyle: LineStyle.Solid,
      axisLabelVisible: true,
      title: "🏆 TP 2 (Altın Hedef)",
    });

    tradePlanLinesRef.current = [entryLine, slLine, tp1Line, tp2Line];
  }, [chartTradePlan, activeSymbol, candles.length]);

  // Canlı Mum Kapanış Geri Sayım Sayacı (1m, 5m, 15m, 1h, 4h)
  useEffect(() => {
    const intervalSecMap: Record<string, number> = {
      "1m": 60,
      "5m": 300,
      "15m": 900,
      "1h": 3600,
      "4h": 14400,
    };
    const periodSec = intervalSecMap[activeInterval] ?? 60;

    const updateCountdown = () => {
      const nowSec = Math.floor(Date.now() / 1000);
      const rem = periodSec - (nowSec % periodSec);
      const hrs = Math.floor(rem / 3600);
      const mins = Math.floor((rem % 3600) / 60);
      const secs = rem % 60;
      if (hrs > 0) {
        setCountdownText(
          `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
        );
      } else {
        setCountdownText(`${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`);
      }
    };

    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);
    return () => clearInterval(timer);
  }, [activeInterval]);

  // Son 60 Mum Lokal Tepe (Swing High) & Lokal Dip (Swing Low) Çizgileri
  useEffect(() => {
    const series = candleSeriesRef.current;
    if (!series) return;

    if (swingHighLineRef.current) {
      try {
        series.removePriceLine(swingHighLineRef.current);
      } catch {
        // ignore if already removed
      }
      swingHighLineRef.current = null;
    }

    if (swingLowLineRef.current) {
      try {
        series.removePriceLine(swingLowLineRef.current);
      } catch {
        // ignore if already removed
      }
      swingLowLineRef.current = null;
    }

    if (!toggles.obImpact || candles.length < 10) return;

    const windowCandles = candles.slice(-60);
    let maxHigh = -Infinity;
    let minLow = Infinity;
    for (const c of windowCandles) {
      if (c.high > maxHigh) maxHigh = c.high;
      if (c.low < minLow) minLow = c.low;
    }

    if (Number.isFinite(maxHigh) && maxHigh > 0) {
      swingHighLineRef.current = series.createPriceLine({
        price: maxHigh,
        color: "rgba(251, 146, 60, 0.45)",
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        axisLabelVisible: false,
        title: "60M Tepe",
      });
    }

    if (Number.isFinite(minLow) && minLow > 0) {
      swingLowLineRef.current = series.createPriceLine({
        price: minLow,
        color: "rgba(56, 189, 248, 0.45)",
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        axisLabelVisible: false,
        title: "60M Dip",
      });
    }
  }, [candles, toggles.obImpact]);

  // 4. Binance Vadeli (Futures) Açık Pozisyon (OI), Fonlama & Balina Long/Short İstihbaratı
  useEffect(() => {
    let cancelled = false;
    setFuturesIntel(null);

    const fetchFuturesIntel = async () => {
      try {
        const res = await fetch(`/api/market/futures/${activeSymbol}`);
        if (!res.ok) return;
        const data = (await res.json()) as FuturesIntelPayload;
        if (!cancelled) setFuturesIntel(data);
      } catch {
        // graceful fallback
      }
    };

    fetchFuturesIntel();
    const timer = setInterval(fetchFuturesIntel, 25000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [activeSymbol]);

  // 1, 2, 3, 5. Likidasyon Mıknatısı, Hacim Profili (VPVR & POC), Smart Money (ICT) ve Canlı Backtest
  const liqMagnet = analyzeLiquidationMagnets(candles);
  const volumeProfile = calculateVolumeProfile(candles, 18);
  const smartMoney = analyzeSmartMoneyStructure(candles);
  const backtestReport = runSignalBacktest(candles);

  // POC (Adil Değer) ve 25x Likidasyon Mıknatısı Fiyat Çizgileri
  useEffect(() => {
    const series = candleSeriesRef.current;
    if (!series) return;

    if (pocLineRef.current) {
      try {
        series.removePriceLine(pocLineRef.current);
      } catch {
        // ignore
      }
      pocLineRef.current = null;
    }

    if (shortLiqLineRef.current) {
      try {
        series.removePriceLine(shortLiqLineRef.current);
      } catch {
        // ignore
      }
      shortLiqLineRef.current = null;
    }

    if (longLiqLineRef.current) {
      try {
        series.removePriceLine(longLiqLineRef.current);
      } catch {
        // ignore
      }
      longLiqLineRef.current = null;
    }

    if (candles.length < 15) return;

    if (toggles.vpvr && volumeProfile && volumeProfile.pocPrice > 0) {
      pocLineRef.current = series.createPriceLine({
        price: volumeProfile.pocPrice,
        color: "rgba(217, 70, 239, 0.85)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "POC",
      });
    }

    if (toggles.liqMagnet && liqMagnet) {
      shortLiqLineRef.current = series.createPriceLine({
        price: liqMagnet.shortLiq25x.price,
        color: "rgba(251, 113, 133, 0.72)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: `25x Short (+%${liqMagnet.shortLiq25x.distancePct.toFixed(1)})`,
      });

      longLiqLineRef.current = series.createPriceLine({
        price: liqMagnet.longLiq25x.price,
        color: "rgba(52, 211, 153, 0.72)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: `25x Long (-%${liqMagnet.longLiq25x.distancePct.toFixed(1)})`,
      });
    }
  }, [candles.length, toggles.vpvr, toggles.liqMagnet, volumeProfile?.pocPrice, liqMagnet?.shortLiq25x.price, liqMagnet?.longLiq25x.price]);

  const ind = signalData?.indicators;

  // Grafik Üstü İnfo Katmanı Hesaplamaları (Canlı / İmleç Seçili Mum & Telemetri)
  const latestCandle = candles.length > 0 ? candles[candles.length - 1] : null;
  const inspectedCandle = hoveredCandle ?? latestCandle;
  const isHoveringHistorical =
    hoveredCandle !== null && latestCandle !== null && hoveredCandle.time !== latestCandle.time;

  // Seçili veya canlı mumun bir önceki mumunu bul (Mum Formasyonu tespiti için)
  let prevOfInspected: CandleData | null = null;
  if (inspectedCandle && candles.length > 1) {
    const idx = candles.findIndex((c) => c.time === inspectedCandle.time);
    if (idx > 0) prevOfInspected = candles[idx - 1];
  }
  const candlePattern = detectCandlePattern(inspectedCandle, prevOfInspected);

  const candleChangeAbs = inspectedCandle ? inspectedCandle.close - inspectedCandle.open : 0;
  const candleChangePct =
    inspectedCandle && inspectedCandle.open > 0
      ? (candleChangeAbs / inspectedCandle.open) * 100
      : 0;
  const candleUsdVol = inspectedCandle ? inspectedCandle.volume * inspectedCandle.close : 0;
  const candleBuyRatioPct = inspectedCandle
    ? inspectedCandle.volume > 0 && inspectedCandle.taker_buy_volume !== undefined
      ? (inspectedCandle.taker_buy_volume / inspectedCandle.volume) * 100
      : inspectedCandle.close >= inspectedCandle.open
      ? 56
      : 44
    : 50;

  const candleTimeLabel =
    inspectedCandle && isHoveringHistorical
      ? new Date(inspectedCandle.time * 1000).toLocaleString("tr-TR", {
          day: "2-digit",
          month: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
        })
      : "CANLI MUM";

  // Son 16 Mum Net CVD (Akıllı Para Akışı) & Son 14 Mum Oynaklık (ATR %) & 60M Kanal
  const recent16 = candles.slice(-16);
  let netCvdUsd = 0;
  for (const c of recent16) {
    const buyVol = c.taker_buy_volume !== undefined ? c.taker_buy_volume : c.volume * 0.5;
    const sellVol = Math.max(0, c.volume - buyVol);
    netCvdUsd += (buyVol - sellVol) * c.close;
  }

  // Seçili veya canlı mumda Sağlam Para Girişi (Hacim Patlaması + Yüksek Alıcı Baskısı) kontrolü
  const prior20Candles = candles.slice(-21, -1);
  const avg20CandleVol =
    prior20Candles.length > 0
      ? prior20Candles.reduce((s, c) => s + c.volume, 0) / prior20Candles.length
      : 0;
  const inspectedVolSpikeMult =
    inspectedCandle && avg20CandleVol > 0 ? inspectedCandle.volume / avg20CandleVol : 1.0;
  const isHeavyMoneyEntering =
    inspectedCandle !== null &&
    ((inspectedVolSpikeMult >= 1.6 && candleBuyRatioPct >= 62) ||
      (candleBuyRatioPct >= 68 && candleChangePct >= 0));

  const recent14 = candles.slice(-14);
  const avgRangePct =
    recent14.length > 0
      ? recent14.reduce((acc, c) => acc + (c.open > 0 ? ((c.high - c.low) / c.open) * 100 : 0), 0) /
        recent14.length
      : 0;

  const window60 = candles.slice(-60);
  let swingHigh = 0;
  let swingLow = 0;
  if (window60.length > 0) {
    swingHigh = Math.max(...window60.map((c) => c.high));
    swingLow = Math.min(...window60.map((c) => c.low));
  }
  const latestClose = latestCandle?.close ?? 0;
  const vwapDiffPct =
    ind?.vwap && latestClose > 0 ? ((latestClose - ind.vwap) / ind.vwap) * 100 : null;

  return (
    <div className="relative w-full h-full min-h-[340px] sm:min-h-[400px] flex-1 flex flex-col">
      {/* Clean Single-Row Top Bar: Active Legend + Countdown + Preset & Layers Dropdown */}
      <div className="relative flex items-center justify-between gap-2 px-2.5 sm:px-3 py-1.5 border-b border-white/5 bg-black/40 backdrop-blur-sm z-30">
        {/* Left: Compact Active Indicator Values + Live Candle Countdown */}
        <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar text-[10px] sm:text-[11px] font-mono whitespace-nowrap min-w-0">
          {candles.length > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/10 text-amber-300 font-bold tabular-nums shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
              {countdownText}
            </span>
          )}

          {toggles.ema && (
            <>
              <span className="inline-flex items-center gap-1 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
                <span className="text-cyan-400 font-semibold">EMA20</span>
                {ind?.ema_20 && <span className="text-white/80 tabular-nums">{formatNumber(ind.ema_20)}</span>}
              </span>
              <span className="inline-flex items-center gap-1 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                <span className="text-amber-400 font-semibold">EMA50</span>
                {ind?.ema_50 && <span className="text-white/80 tabular-nums">{formatNumber(ind.ema_50)}</span>}
              </span>
              <span className="hidden xl:inline-flex items-center gap-1 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                <span className="text-slate-300 font-semibold">200</span>
                {ind?.ema_200 && <span className="text-white/70 tabular-nums">{formatNumber(ind.ema_200)}</span>}
              </span>
            </>
          )}

          {toggles.vwap && ind?.vwap && (
            <span className="inline-flex items-center gap-1 shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-fuchsia-400" />
              <span className="text-fuchsia-300 font-semibold">VWAP</span>
              <span className="text-white/80 tabular-nums">{formatNumber(ind.vwap)}</span>
            </span>
          )}

          {toggles.bb && ind?.bb_upper && ind?.bb_lower && (
            <span className="inline-flex items-center gap-1 shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-purple-400" />
              <span className="text-purple-300 font-semibold">BB</span>
              <span className="text-white/60 tabular-nums text-[10px]">
                {formatNumber(ind.bb_lower)}–{formatNumber(ind.bb_upper)}
              </span>
            </span>
          )}

          {toggles.obImpact && bookImpact && (
            <span
              className={`hidden md:inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] shrink-0 ${
                bookImpact.direction === "BULLISH"
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                  : bookImpact.direction === "BEARISH"
                  ? "bg-rose-500/10 border-rose-500/30 text-rose-300"
                  : "bg-amber-500/10 border-amber-500/30 text-amber-300"
              }`}
              title={bookImpact.summaryText}
            >
              ⚖️ {bookImpact.shortBadge}
            </span>
          )}
        </div>

        {/* Right: Clean / Pro Mode + Katmanlar Popover + Backtest */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="hidden sm:flex items-center bg-black/50 rounded-lg p-0.5 border border-white/10 text-[10px] font-semibold">
            <button
              type="button"
              onClick={() => applyPreset("clean")}
              className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                !isProMode ? "bg-white/12 text-white" : "text-gray-400 hover:text-white"
              }`}
            >
              Temiz
            </button>
            <button
              type="button"
              onClick={() => applyPreset("pro")}
              className={`flex items-center gap-1 px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                isProMode ? "bg-emerald-500/20 text-emerald-300" : "text-gray-400 hover:text-white"
              }`}
            >
              <Sparkles size={10} /> Pro
            </button>
          </div>

          <button
            type="button"
            onClick={() => setToggles((t) => ({ ...t, backtest: !t.backtest }))}
            className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-mono font-semibold border transition-colors cursor-pointer ${
              toggles.backtest
                ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/45"
                : "bg-white/[0.04] text-emerald-400/90 border-white/10 hover:border-emerald-500/35"
            }`}
            title="Canlı Sinyal Backtest Karnesi"
          >
            <span>🧪</span>
            <span className="hidden md:inline">Backtest</span>
            {backtestReport && <strong className="tabular-nums text-white">%{backtestReport.winRatePct.toFixed(0)}</strong>}
          </button>

          <button
            type="button"
            onClick={() => setLayersMenuOpen((v) => !v)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-semibold border transition-colors cursor-pointer ${
              layersMenuOpen
                ? "bg-sky-500/20 text-sky-200 border-sky-400/45"
                : "bg-white/[0.05] text-gray-200 border-white/10 hover:bg-white/10"
            }`}
            title="Grafik katmanlarını özelleştir"
          >
            <SlidersHorizontal size={11} />
            <span>Katmanlar</span>
            <span className="px-1 rounded bg-white/10 font-mono text-[9px] text-emerald-300">
              {activeLayerCount}
            </span>
          </button>
        </div>

        {/* Katmanlar (Layers) Dropdown Popover */}
        {layersMenuOpen && (
          <div className="absolute right-2.5 top-full mt-1.5 w-[270px] sm:w-[310px] rounded-2xl border border-white/15 bg-[#0b0d14]/95 backdrop-blur-xl p-3 shadow-2xl z-40 flex flex-col gap-2.5">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-white">
                Grafik Katmanları
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => applyPreset("clean")}
                  className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/10 text-[10px] text-gray-300 cursor-pointer"
                >
                  Sıfırla
                </button>
                <button
                  type="button"
                  onClick={() => setLayersMenuOpen(false)}
                  className="p-1 rounded bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white cursor-pointer"
                  aria-label="Kapat"
                >
                  <X size={12} />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              {(
                [
                  { key: "ema", label: "EMA 20/50/200", dot: "bg-cyan-400" },
                  { key: "signals", label: "AL / SAT Okları", dot: "bg-emerald-400" },
                  { key: "bb", label: "Bollinger (BB)", dot: "bg-purple-400" },
                  { key: "vwap", label: "VWAP Çizgisi", dot: "bg-fuchsia-400" },
                  { key: "vpvr", label: "VPVR & POC", dot: "bg-fuchsia-400" },
                  { key: "obImpact", label: "Emir Duvarları", dot: "bg-amber-400" },
                  { key: "liqMagnet", label: "25x Likidasyon", dot: "bg-rose-400" },
                  { key: "chartInfo", label: "Alt Telemetri", dot: "bg-sky-400" },
                  { key: "rsi", label: "RSI Alt Panel", dot: "bg-violet-400" },
                  { key: "macd", label: "MACD Alt Panel", dot: "bg-blue-400" },
                ] as const
              ).map((item) => {
                const on = toggles[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setToggles((t) => ({ ...t, [item.key]: !t[item.key] }))}
                    className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-left font-medium transition-colors cursor-pointer ${
                      on
                        ? "bg-white/10 border-white/20 text-white"
                        : "bg-white/[0.02] border-white/5 text-gray-400 hover:text-gray-200"
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full shrink-0 ${on ? item.dot : "bg-gray-700"}`} />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Main Chart Canvas */}
      <div className="relative flex-1 w-full min-h-[260px] sm:min-h-[320px]">
        {/* Minimal 1-Line OHLCV Overlay (TradingView style — never covers candles) */}
        {inspectedCandle && (
          <div className="absolute top-2 left-2.5 z-10 pointer-events-none max-w-[calc(100%-75px)]">
            <div className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 px-2 py-1 rounded-lg bg-[#08090b]/70 border border-white/[0.07] backdrop-blur-sm text-[9px] sm:text-[10px] font-mono">
              <span className={isHoveringHistorical ? "text-sky-300 font-bold" : "text-emerald-400 font-bold"}>
                {isHoveringHistorical ? candleTimeLabel : "● CANLI"}
              </span>
              <span className="hidden sm:inline text-gray-400">
                A:<b className="text-white tabular-nums ml-0.5">${formatNumber(inspectedCandle.open)}</b>
              </span>
              <span className="text-gray-400">
                Y:<b className="text-emerald-400 tabular-nums ml-0.5">${formatNumber(inspectedCandle.high)}</b>
              </span>
              <span className="text-gray-400">
                D:<b className="text-rose-400 tabular-nums ml-0.5">${formatNumber(inspectedCandle.low)}</b>
              </span>
              <span className="text-gray-400">
                K:<b className="text-white tabular-nums ml-0.5">${formatNumber(inspectedCandle.close)}</b>
              </span>
              <span className={`font-bold tabular-nums ${candleChangePct >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                {candleChangePct >= 0 ? "+" : ""}
                {candleChangePct.toFixed(2)}%
              </span>
              <span className="hidden md:inline text-gray-400">
                Hacim:<b className="text-cyan-300 tabular-nums ml-0.5">${formatVolume(candleUsdVol)}</b>
              </span>
              {candlePattern && (
                <span className="hidden sm:inline text-amber-300 font-sans font-bold">
                  • {candlePattern.icon} {candlePattern.name}
                </span>
              )}
              {isHeavyMoneyEntering && (
                <span className="px-1.5 py-px rounded bg-emerald-400 text-black font-sans font-extrabold text-[8px] sm:text-[9px]">
                  🚨 PARA GİRİŞİ {inspectedVolSpikeMult.toFixed(1)}x
                </span>
              )}
            </div>
          </div>
        )}

        {/* Subtle Right-Edge VPVR Histogram (Only when enabled) */}
        {toggles.vpvr && volumeProfile && (
          <div
            className="absolute top-10 bottom-8 right-[60px] sm:right-[68px] w-12 sm:w-16 z-10 pointer-events-none flex flex-col justify-between gap-[2px] opacity-45"
            title={`POC: $${formatNumber(volumeProfile.pocPrice)}`}
          >
            {volumeProfile.bins.map((bin) => (
              <div key={bin.index} className="w-full flex-1 flex items-center justify-end">
                <div
                  className={`h-full rounded-l-sm overflow-hidden flex ${
                    bin.isPoc ? "ring-1 ring-fuchsia-400" : bin.isValueArea ? "opacity-85" : "opacity-40"
                  }`}
                  style={{ width: `${Math.max(6, bin.widthPct)}%` }}
                >
                  <div className="h-full bg-emerald-400/75" style={{ width: `${bin.buyRatioPct}%` }} />
                  <div className="h-full bg-rose-400/75" style={{ width: `${100 - bin.buyRatioPct}%` }} />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 5. Grafik Üstü Canlı Sinyal Backtest Karnesi (Toggles.backtest Açıkken) */}
        {toggles.backtest && backtestReport && (
          <div className="absolute bottom-8 sm:bottom-9 left-2 right-2 sm:right-auto sm:left-3 z-20 sm:w-[380px] p-2.5 sm:p-3 rounded-2xl bg-[#08090b]/95 border border-emerald-500/35 backdrop-blur-xl shadow-2xl text-[10px] sm:text-[11px] font-mono">
            <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-white/10">
              <div className="flex items-center gap-1.5">
                <span className="text-sm">🧪</span>
                <span className="font-sans font-bold text-white uppercase tracking-wider">
                  Canlı Sinyal Backtest ({activeInterval})
                </span>
              </div>
              <button
                onClick={() => setToggles((t) => ({ ...t, backtest: false }))}
                className="px-1.5 py-0.5 rounded bg-white/5 hover:bg-white/15 text-gray-400 hover:text-white text-[10px] cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 mb-2.5">
              <div className="p-2 rounded-xl bg-white/[0.03] border border-white/5">
                <div className="text-[9px] text-gray-400 font-sans">KAZANMA ORANI</div>
                <div
                  className={`text-sm font-bold tabular-nums ${
                    backtestReport.winRatePct >= 55 ? "text-emerald-400" : "text-amber-300"
                  }`}
                >
                  %{backtestReport.winRatePct.toFixed(1)}
                </div>
                <div className="text-[9px] text-gray-500">
                  {backtestReport.wins}K / {backtestReport.losses}Z ({backtestReport.totalTrades} işlem)
                </div>
              </div>

              <div className="p-2 rounded-xl bg-white/[0.03] border border-white/5">
                <div className="text-[9px] text-gray-400 font-sans">TOPLAM NET GETİRİ</div>
                <div
                  className={`text-sm font-bold tabular-nums ${
                    backtestReport.netReturnPct >= 0 ? "text-emerald-400" : "text-rose-400"
                  }`}
                >
                  {backtestReport.netReturnPct >= 0 ? "+" : ""}
                  {backtestReport.netReturnPct.toFixed(2)}%
                </div>
                <div className="text-[9px] text-gray-500">
                  PF: {backtestReport.profitFactor.toFixed(2)}x
                </div>
              </div>

              <div className="p-2 rounded-xl bg-white/[0.03] border border-white/5">
                <div className="text-[9px] text-gray-400 font-sans">AKTİF SİNYAL</div>
                {backtestReport.activePosition ? (
                  <>
                    <div
                      className={`text-xs font-bold ${
                        backtestReport.activePosition.direction === "LONG"
                          ? "text-emerald-400"
                          : "text-rose-400"
                      }`}
                    >
                      {backtestReport.activePosition.direction}{" "}
                      {backtestReport.activePosition.currentPnlPct >= 0 ? "+" : ""}
                      {backtestReport.activePosition.currentPnlPct.toFixed(2)}%
                    </div>
                    <div className="text-[9px] text-gray-500 tabular-nums">
                      @${formatNumber(backtestReport.activePosition.entryPrice)}
                    </div>
                  </>
                ) : (
                  <div className="text-xs text-gray-400">Beklemede</div>
                )}
              </div>
            </div>

            {backtestReport.recentTrades.length > 0 && (
              <div className="space-y-1">
                <div className="text-[9px] text-gray-400 font-sans uppercase tracking-wider">
                  Son Simüle Edilen Sinyaller:
                </div>
                {backtestReport.recentTrades.map((tr, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between px-2 py-1 rounded-lg bg-white/[0.02] border border-white/5 text-[10px]"
                  >
                    <span
                      className={`font-bold ${
                        tr.direction === "LONG" ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {tr.direction} (${formatNumber(tr.entryPrice)} → ${formatNumber(tr.exitPrice)})
                    </span>
                    <span
                      className={`font-bold tabular-nums ${
                        tr.outcome === "WIN" ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {tr.pnlPct >= 0 ? "+" : ""}
                      {tr.pnlPct.toFixed(2)}% ({tr.reason})
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div ref={chartContainerRef} className="absolute inset-0" />
      </div>

      {/* Dedicated Bottom Smart-Money Telemetry Strip (Outside the candles — zero clutter!) */}
      {toggles.chartInfo && candles.length > 0 && (
        <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar px-3 py-1.5 border-t border-white/5 bg-black/35 text-[10px] font-mono whitespace-nowrap">
          {ind?.rsi !== null && ind?.rsi !== undefined && (
            <span className="text-gray-400 shrink-0">
              RSI{" "}
              <b className={ind.rsi >= 70 ? "text-rose-400" : ind.rsi <= 30 ? "text-emerald-400" : "text-violet-300"}>
                {ind.rsi.toFixed(1)}
              </b>
            </span>
          )}

          {vwapDiffPct !== null && (
            <span className="text-gray-400 shrink-0">
              VWAP{" "}
              <b className={vwapDiffPct >= 0 ? "text-emerald-400" : "text-rose-400"}>
                {vwapDiffPct >= 0 ? "+" : ""}
                {vwapDiffPct.toFixed(2)}%
              </b>
            </span>
          )}

          <span className="text-white/15">|</span>

          <span className="text-gray-400 shrink-0">
            16m CVD{" "}
            <b className={netCvdUsd >= 0 ? "text-emerald-400" : "text-rose-400"}>
              {netCvdUsd >= 0 ? "+" : "-"}${formatVolume(Math.abs(netCvdUsd))}
            </b>
          </span>

          {smartMoney && (
            <>
              <span className="text-white/15">|</span>
              <span
                className={`font-sans font-semibold shrink-0 ${
                  smartMoney.structureTone === "BULL"
                    ? "text-emerald-300"
                    : smartMoney.structureTone === "BEAR"
                    ? "text-rose-300"
                    : "text-gray-300"
                }`}
              >
                {smartMoney.structureLabel}
              </span>
              {smartMoney.nearestFvg && (
                <span className="text-gray-400 shrink-0">
                  FVG <b className="text-white">${formatNumber(smartMoney.nearestFvg.mid)}</b>
                </span>
              )}
            </>
          )}

          {volumeProfile && (
            <>
              <span className="text-white/15">|</span>
              <span className="text-fuchsia-300 shrink-0">
                POC <b className="text-white">${formatNumber(volumeProfile.pocPrice)}</b>
              </span>
            </>
          )}

          {liqMagnet && (
            <>
              <span className="text-white/15">|</span>
              <span className={liqMagnet.nearestMagnet === "SHORT_SQUEEZE" ? "text-rose-300 shrink-0" : "text-cyan-300 shrink-0"}>
                25x {liqMagnet.nearestMagnet === "SHORT_SQUEEZE" ? "Short" : "Long"}{" "}
                <b>${formatNumber(liqMagnet.nearestPrice)}</b>
              </span>
            </>
          )}

          {swingHigh > 0 && swingLow > 0 && (
            <>
              <span className="text-white/15">|</span>
              <span className="text-gray-400 shrink-0">
                60M <b className="text-sky-300">${formatNumber(swingLow)}</b>–<b className="text-amber-300">${formatNumber(swingHigh)}</b>
              </span>
            </>
          )}

          <span className="text-white/15">|</span>
          <span className="text-gray-400 shrink-0">
            ATR <b className="text-cyan-300">%{avgRangePct.toFixed(2)}</b>
          </span>

          {futuresIntel?.available && (
            <>
              <span className="text-white/15">|</span>
              <span className="text-amber-300 shrink-0">
                OI <b>${formatVolume(futuresIntel.openInterestUsd)}</b> · Balina{" "}
                <b className={futuresIntel.whaleLongPct >= 50 ? "text-emerald-400" : "text-rose-400"}>
                  %{futuresIntel.whaleLongPct.toFixed(0)}L
                </b>
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
}

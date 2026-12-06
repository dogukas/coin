"use client";

// Main Dashboard Page
// Orchestrates WebSocket lifecycle, renders coin browser + chart + signal card + indicators

import { useEffect, useRef, useCallback, useState } from "react";
import dynamic from "next/dynamic";
import { useDashboardStore } from "@/lib/store";
import { WSManager, formatPrice, formatVolume } from "@/lib/utils";
import type { WSMessage, CandleData } from "@/lib/utils";
import { buildSignalPayloadFromCandles } from "@/lib/indicators";
import SignalCard from "@/components/dashboard/SignalCard";
import IndicatorGrid from "@/components/dashboard/IndicatorGrid";
import CoinBrowser from "@/components/dashboard/CoinBrowser";
import LiveTrades from "@/components/dashboard/LiveTrades";
import WhaleTracker from "@/components/dashboard/WhaleTracker";
import LiquidationTracker from "@/components/dashboard/LiquidationTracker";
import OrderBook from "@/components/dashboard/OrderBook";
import CrossExchangeRadar from "@/components/dashboard/CrossExchangeRadar";
import TradeRiskCalculator from "@/components/dashboard/TradeRiskCalculator";
import Link from "next/link";
import { toast } from "sonner";
import {
  Wifi,
  WifiOff,
  Activity,
  Clock,
  PanelLeftClose,
  PanelLeft,
  LayoutGrid,
  Target,
  Coins,
  Wallet,
  Crown,
  Globe,
  Radar,
  Sparkles,
  Star,
  ShieldCheck,
  Maximize2,
  Minimize2,
  ArrowUpDown,
  TrendingUp,
  TrendingDown,
  Search,
  ChevronDown,
  X,
  BarChart3,
  LineChart,
} from "lucide-react";

import GlobalMarketPanel from "@/components/dashboard/GlobalMarketPanel";
import AiCopilot from "@/components/dashboard/AiCopilot";
import SmartMoneyInflowRadar from "@/components/dashboard/SmartMoneyInflowRadar";
import ChartErrorBoundary from "@/components/charts/ChartErrorBoundary";
import MobileBottomNav from "@/components/MobileBottomNav";

// Dynamic import for chart (no SSR — requires browser APIs)
const CandlestickChart = dynamic(
  () => import("@/components/charts/CandlestickChart"),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full min-h-[400px] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Activity className="w-8 h-8 text-gray-600 animate-pulse" />
          <span className="text-sm text-gray-600">Grafik yükleniyor...</span>
        </div>
      </div>
    ),
  }
);

const DepthChart = dynamic(
  () => import("@/components/charts/DepthChart"),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full min-h-[400px] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Activity className="w-8 h-8 text-emerald-600 animate-pulse" />
          <span className="text-sm text-emerald-600">Derinlik yükleniyor...</span>
        </div>
      </div>
    ),
  }
);

export default function DashboardPage() {
  const activeSymbol = useDashboardStore((s) => s.activeSymbol);
  const setSymbol = useDashboardStore((s) => s.setSymbol);
  const activeInterval = useDashboardStore((s) => s.activeInterval);
  const setInterval = useDashboardStore((s) => s.setInterval);
  const favoriteSymbols = useDashboardStore((s) => s.favoriteSymbols);
  const toggleFavoriteSymbol = useDashboardStore((s) => s.toggleFavoriteSymbol);
  const wsConnected = useDashboardStore((s) => s.wsConnected);
  const setConnected = useDashboardStore((s) => s.setConnected);
  const setCandles = useDashboardStore((s) => s.setCandles);
  const updateCandle = useDashboardStore((s) => s.updateCandle);
  const updateSignal = useDashboardStore((s) => s.updateSignal);
  const addTrade = useDashboardStore((s) => s.addTrade);

  // Sidebar state — persisted in localStorage (read after mount to avoid hydration mismatch)
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileCoinOpen, setMobileCoinOpen] = useState(false);
  const [mobileSection, setMobileSection] = useState<
    "chart" | "trade" | "indicators" | "flow" | "ai"
  >("chart");
  const [mounted, setMounted] = useState(false);
  const [chartTab, setChartTab] = useState<"price" | "depth" | "orderbook" | "radar">("price");
  const [asideTab, setAsideTab] = useState<"trade" | "flow" | "ai">("trade");
  const [flowSubTab, setFlowSubTab] = useState<"trades" | "whales" | "liquidations">("trades");
  const [directWsConnected, setDirectWsConnected] = useState(false);
  const [chartFirst, setChartFirst] = useState(true);
  const [chartExpanded, setChartExpanded] = useState(false);

  // Close mobile coin drawer on Escape & lock background scroll while open
  useEffect(() => {
    if (!mobileCoinOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileCoinOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileCoinOpen]);

  const wsManagerRef = useRef<WSManager | null>(null);

  // Whale alert threshold — persisted in localStorage
  const [whaleThreshold, setWhaleThreshold] = useState(25000);

  // Read persisted values AFTER mount (avoids SSR hydration mismatch)
  useEffect(() => {
    setMounted(true);
    const savedSidebar = localStorage.getItem("sidebar-open");
    if (savedSidebar !== null) setSidebarOpen(savedSidebar === "true");
    const savedWhale = localStorage.getItem("whale-threshold");
    if (savedWhale !== null) setWhaleThreshold(Number(savedWhale));
    const savedLayout = localStorage.getItem("chart-first-layout");
    if (savedLayout !== null) setChartFirst(savedLayout === "true");
  }, []);

  // Persist sidebar state
  useEffect(() => {
    if (mounted) localStorage.setItem("sidebar-open", String(sidebarOpen));
  }, [sidebarOpen, mounted]);

  // Persist whale threshold
  useEffect(() => {
    if (mounted) localStorage.setItem("whale-threshold", String(whaleThreshold));
  }, [whaleThreshold, mounted]);

  // Persist layout mode
  useEffect(() => {
    if (mounted) localStorage.setItem("chart-first-layout", String(chartFirst));
  }, [chartFirst, mounted]);

  // Handle incoming WebSocket messages
  const handleMessage = useCallback(
    (data: WSMessage) => {
      switch (data.type) {
        case "history":
          setCandles(data.candles);
          break;
        case "signal":
          updateSignal(data.signal);
          break;
        case "market_update":
          updateSignal(data.signal);
          if (data.candle) {
            updateCandle(data.candle);
          }
          break;
        case "trade_update":
          addTrade(data.trade);
          
          // Whale Alert Check
          if (data.trade) {
            const usdVal = data.trade.price * data.trade.quantity;
            if (usdVal >= whaleThreshold) {
              const title = data.trade.is_buyer_maker ? "🐋 DEV SATIŞ" : "🐳 DEV ALIM";
              const msg = `${activeSymbol.replace("USDT", "")} paritesinde tek kalemde $${usdVal.toLocaleString("en-US", {maximumFractionDigits:0})} işlem yapıldı!`;
              
              if (data.trade.is_buyer_maker) {
                toast.error(title, { description: msg, duration: 4000 });
              } else {
                toast.success(title, { description: msg, duration: 4000 });
              }
            }
          }
          break;
        case "alert":
          if (data.alert) {
            if (data.alert.level === "success") {
              toast.success(data.alert.title, { description: data.alert.message, duration: 5000 });
            } else if (data.alert.level === "error") {
              toast.error(data.alert.title, { description: data.alert.message, duration: 5000 });
            } else {
              toast(data.alert.title, { description: data.alert.message, duration: 5000 });
            }
          }
          break;
      }
    },
    [setCandles, updateCandle, updateSignal, addTrade, whaleThreshold, activeSymbol]
  );

  // Handle connection status changes
  const handleStatusChange = useCallback(
    (connected: boolean) => {
      setConnected(connected);
    },
    [setConnected]
  );

  // WebSocket lifecycle — connect on mount / symbol change, cleanup on unmount
  useEffect(() => {
    // Disconnect previous
    if (wsManagerRef.current) {
      wsManagerRef.current.disconnect();
    }

    // Connect to new symbol & interval
    const manager = new WSManager(
      activeSymbol,
      activeInterval,
      handleMessage,
      handleStatusChange
    );
    wsManagerRef.current = manager;
    manager.connect();

    return () => {
      manager.disconnect();
    };
  }, [activeSymbol, activeInterval, handleMessage, handleStatusChange]);

  // Yedek: backend WS bağlı değilse doğrudan Binance REST + WS üzerinden canlı mum, indikatör, sinyal ve emir akışı al
  useEffect(() => {
    if (wsConnected) return;

    let ws: WebSocket | null = null;
    let closed = false;
    let localCandles: CandleData[] = [];
    let lastSignalCalcMs = 0;

    const loadInitialKlines = async () => {
      const endpoints = [
        "https://data-api.binance.vision/api/v3/klines",
        "https://api.binance.com/api/v3/klines",
      ];
      for (const base of endpoints) {
        try {
          const res = await fetch(
            `${base}?symbol=${activeSymbol}&interval=${activeInterval}&limit=220`
          );
          if (!res.ok) continue;
          const raw = (await res.json()) as unknown[][];
          if (!Array.isArray(raw) || raw.length === 0 || closed) continue;

          localCandles = raw.map((k) => ({
            time: Math.floor(Number(k[0]) / 1000),
            open: parseFloat(String(k[1])),
            high: parseFloat(String(k[2])),
            low: parseFloat(String(k[3])),
            close: parseFloat(String(k[4])),
            volume: parseFloat(String(k[5])),
            taker_buy_volume: parseFloat(String(k[9])),
          }));

          setCandles(localCandles);
          const sig = buildSignalPayloadFromCandles(activeSymbol, localCandles);
          if (sig) updateSignal(sig);
          lastSignalCalcMs = Date.now();
          break;
        } catch {
          // try next endpoint
        }
      }
    };

    const hosts = [
      "wss://data-stream.binance.vision/stream",
      "wss://stream.binance.com:9443/stream",
    ];
    let hostIdx = 0;

    const open = () => {
      if (closed) return;
      const symLower = activeSymbol.toLowerCase();
      const streamUrl = `${hosts[hostIdx]}?streams=${symLower}@aggTrade/${symLower}@kline_${activeInterval}`;
      ws = new WebSocket(streamUrl);
      ws.onopen = () => {
        if (!closed) setDirectWsConnected(true);
      };
      ws.onmessage = (e) => {
        if (closed) return;
        try {
          const msg = JSON.parse(e.data);
          const d = msg?.data ?? msg;
          if (!d) return;

          if (d.e === "aggTrade" && d.p !== undefined) {
            handleMessage({
              type: "trade_update",
              trade: {
                price: parseFloat(d.p),
                quantity: parseFloat(d.q),
                time: Number(d.T),
                is_buyer_maker: Boolean(d.m),
              },
            } as WSMessage);
          } else if (d.e === "kline" && d.k) {
            const k = d.k;
            const candle: CandleData = {
              time: Math.floor(Number(k.t) / 1000),
              open: parseFloat(k.o),
              high: parseFloat(k.h),
              low: parseFloat(k.l),
              close: parseFloat(k.c),
              volume: parseFloat(k.v),
              taker_buy_volume: parseFloat(k.V),
            };
            updateCandle(candle);

            if (localCandles.length > 0) {
              const lastIdx = localCandles.length - 1;
              if (localCandles[lastIdx].time === candle.time) {
                localCandles[lastIdx] = candle;
              } else if (candle.time > localCandles[lastIdx].time) {
                localCandles.push(candle);
                if (localCandles.length > 250) localCandles.shift();
              }
              const now = Date.now();
              if (now - lastSignalCalcMs >= 2000) {
                const sig = buildSignalPayloadFromCandles(activeSymbol, localCandles);
                if (sig) updateSignal(sig);
                lastSignalCalcMs = now;
              }
            }
          }
        } catch {
          // yoksay
        }
      };
      ws.onerror = () => {
        hostIdx = (hostIdx + 1) % hosts.length;
      };
      ws.onclose = () => {
        if (!closed) {
          setDirectWsConnected(false);
          setTimeout(open, 2000);
        }
      };
    };

    const timer = setTimeout(() => {
      loadInitialKlines();
      open();
    }, 1500);

    return () => {
      closed = true;
      setDirectWsConnected(false);
      clearTimeout(timer);
      if (ws) {
        ws.onclose = null;
        ws.close();
      }
    };
  }, [wsConnected, activeSymbol, activeInterval, handleMessage, setCandles, updateCandle, updateSignal]);

  return (
    <div className="min-h-screen flex flex-col bg-[#020205] text-white selection:bg-emerald-500/30">
      {/* ── Top Bar (Glassmorphism) ── */}
      <header className="flex items-center justify-between px-3 md:px-6 py-2.5 md:py-3 border-b border-white/5 bg-slate-900/60 backdrop-blur-xl sticky top-0 z-50 gap-2">
        <div className="flex items-center gap-2 md:gap-3 min-w-0">
          {/* Desktop Sidebar toggle */}
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="hidden lg:inline-flex p-1.5 rounded-lg hover:bg-white/5 text-gray-400 hover:text-white transition-colors"
            title={sidebarOpen ? "Paneli gizle" : "Paneli göster"}
          >
            {sidebarOpen ? <PanelLeftClose size={16} /> : <PanelLeft size={16} />}
          </button>

          {/* Mobile Coin Drawer trigger */}
          <button
            type="button"
            onClick={() => setMobileCoinOpen(true)}
            className="lg:hidden inline-flex items-center justify-center p-2 rounded-xl bg-white/[0.06] hover:bg-white/10 border border-white/10 text-emerald-400 transition-colors shrink-0"
            aria-label="Coin listesini ve aramayı aç"
          >
            <Search size={15} />
          </button>

          <div className="w-7 h-7 md:w-9 md:h-9 rounded-xl bg-gradient-to-br from-emerald-400 to-cyan-500 flex items-center justify-center shadow-lg shadow-emerald-500/20 border border-white/10 shrink-0">
            <Activity size={15} className="text-white drop-shadow-md md:w-[18px] md:h-[18px]" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base md:text-lg font-bold tracking-tight leading-tight truncate">
              <span className="bg-clip-text text-transparent bg-gradient-to-r from-white to-gray-400">Crypto</span>
              <span className="bg-clip-text text-transparent bg-gradient-to-r from-emerald-400 to-cyan-400">Signal</span>
            </h1>
            <p className="text-[9px] md:text-[10px] text-gray-500 font-medium uppercase tracking-widest hidden sm:block">
              Analiz Motoru
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 md:gap-3 shrink-0">
          {/* Canlı BTC / ETH Piyasa Nabzı & Hızlı Geçiş */}
          <HeaderMarketPulse activeSymbol={activeSymbol} onSelectSymbol={setSymbol} />

          {/* Mobile Quick Coin Picker Pill */}
          <button
            type="button"
            onClick={() => setMobileCoinOpen(true)}
            className="lg:hidden flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white/[0.06] active:bg-white/10 border border-white/10 text-xs font-bold text-white"
          >
            <span className="font-mono">{activeSymbol.replace("USDT", "")}</span>
            <span className="text-[10px] text-gray-400 font-normal">/USDT</span>
            <ChevronDown size={12} className="text-emerald-400" />
          </button>

          {/* Desktop Active Coin Pill */}
          <div className="hidden lg:flex items-center gap-2 px-3 md:px-4 py-1 md:py-1.5 rounded-full bg-white/5 border border-white/10 shadow-inner">
            <span className="text-[9px] md:text-[10px] text-gray-400 font-medium uppercase">Aktif</span>
            <span className="text-xs md:text-sm font-black text-white drop-shadow-sm">
              {activeSymbol.replace("USDT", "")}
              <span className="text-gray-500 font-medium text-[10px] md:text-xs ml-0.5">/USDT</span>
            </span>
            <button
              type="button"
              onClick={() => toggleFavoriteSymbol(activeSymbol)}
              title={
                favoriteSymbols.includes(activeSymbol)
                  ? "Favorilerden çıkar"
                  : "Favorilere ekle"
              }
              className="ml-0.5 p-0.5 rounded hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Star
                size={12}
                className={
                  favoriteSymbols.includes(activeSymbol)
                    ? "text-amber-400 fill-amber-400"
                    : "text-gray-500 hover:text-gray-300"
                }
              />
            </button>
          </div>

          {/* Mobile VIP 4'lü Ekran & İstihbarat kısayolları */}
          <Link
            href="/quad"
            className="sm:hidden inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-amber-400/15 border border-amber-400/35 text-amber-300 text-[10px] font-extrabold"
            title="VIP 4'lü Canlı Ekran"
          >
            <Crown size={12} />
            <span>4×</span>
          </Link>

          <Link
            href="/intel"
            className="sm:hidden inline-flex items-center p-1.5 rounded-lg bg-indigo-500/15 border border-indigo-400/35 text-indigo-300"
            title="Piyasa İstihbaratı (Makro / Funding / DEX)"
            aria-label="Piyasa İstihbaratı"
          >
            <Globe size={13} />
          </Link>

          <Link href="/quad" className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-amber-500/20 to-yellow-500/15 text-amber-200 hover:from-amber-500/30 hover:to-yellow-500/25 border border-amber-400/40 transition-all font-bold text-xs shadow-[0_0_16px_rgba(245,158,11,0.2)]">
            <Crown size={13} className="text-amber-300" />
            <span>VIP 4&apos;lü</span>
          </Link>

          <Link href="/intel" className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-500/15 text-indigo-200 hover:bg-indigo-500/25 border border-indigo-400/35 transition-all font-bold text-xs">
            <Globe size={13} className="text-indigo-300" />
            <span>İstihbarat</span>
          </Link>

          <Link href="/radar" className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-emerald-500/20 to-teal-500/20 text-emerald-300 hover:from-emerald-500/30 hover:to-teal-500/30 border border-emerald-400/40 transition-all font-bold text-xs shadow-[0_0_18px_rgba(16,185,129,0.25)]">
            <Radar size={14} className="animate-pulse" />
            <span>Pump Radar</span>
          </Link>

          <Link href="/screener" className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-500/10 text-violet-300 hover:bg-violet-500/20 border border-violet-500/20 hover:border-violet-500/40 transition-all font-semibold text-xs shadow-[0_0_15px_rgba(139,92,246,0.1)]">
            <LayoutGrid size={14} />
            Token Tarayıcı
          </Link>

          <Link href="/mexc" className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 border border-emerald-500/20 hover:border-emerald-500/40 transition-all font-semibold text-xs shadow-[0_0_15px_rgba(16,185,129,0.1)]">
            <Coins size={14} />
            MEXC Terminal
          </Link>

          <Link href="/portfolio" className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/20 border border-cyan-500/20 hover:border-cyan-500/40 transition-all font-semibold text-xs">
            <Wallet size={14} />
            Portföy
          </Link>

          {/* Whale Alert Threshold Dropdown */}
          <div className="hidden xl:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 hover:border-white/20 transition-colors shadow-inner">
            <span className="text-[10px] text-gray-400 font-medium">Balina:</span>
            <select
              value={whaleThreshold}
              onChange={(e) => setWhaleThreshold(Number(e.target.value))}
              className="bg-transparent text-xs text-white outline-none cursor-pointer font-bold drop-shadow-sm"
            >
              <option value="1000" className="bg-slate-900 text-white">&gt; $1K</option>
              <option value="10000" className="bg-slate-900 text-white">&gt; $10K</option>
              <option value="50000" className="bg-slate-900 text-white">&gt; $50K</option>
              <option value="100000" className="bg-slate-900 text-white">&gt; $100K</option>
              <option value="500000" className="bg-slate-900 text-white">&gt; $500K</option>
              <option value="1000000000" className="bg-slate-900 text-white">Kapat</option>
            </select>
          </div>

          {/* Live clock */}
          <LiveClock />

          {/* Connection status */}
          <div className="flex items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg bg-white/[0.03] border border-white/5">
            {wsConnected || directWsConnected ? (
              <>
                <div className="relative">
                  <div className="w-1.5 h-1.5 md:w-2 md:h-2 rounded-full bg-emerald-500" />
                  <div className="absolute inset-0 w-1.5 h-1.5 md:w-2 md:h-2 rounded-full bg-emerald-500 animate-pulse-dot" />
                </div>
                <span className="text-[9px] md:text-[10px] text-emerald-400 font-semibold">
                  CANLI
                </span>
                <Wifi size={10} className="text-emerald-500 hidden sm:block" />
              </>
            ) : (
              <>
                <div className="w-1.5 h-1.5 md:w-2 md:h-2 rounded-full bg-red-500" />
                <span className="text-[9px] md:text-[10px] text-red-400 font-semibold whitespace-nowrap">
                  BAĞ YOK
                </span>
                <WifiOff size={10} className="text-red-500 hidden sm:block" />
              </>
            )}
          </div>
        </div>
      </header>

      {/* ── Mobile Coin Picker Bottom Sheet / Slide Drawer ── */}
      {mobileCoinOpen && (
        <div
          className="lg:hidden fixed inset-0 z-[60] flex flex-col justify-end sm:justify-start sm:flex-row"
          role="dialog"
          aria-modal="true"
          aria-label="Parite Seçici"
        >
          <div
            className="absolute inset-0 bg-black/75 backdrop-blur-sm"
            onClick={() => setMobileCoinOpen(false)}
          />
          <div className="relative z-10 w-full sm:w-[360px] h-[82vh] sm:h-full bg-[#0d0e12] border-t sm:border-t-0 sm:border-r border-white/15 rounded-t-2xl sm:rounded-none flex flex-col overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
              <div className="flex items-center gap-2">
                <Coins size={15} className="text-emerald-400" />
                <span className="text-xs font-bold uppercase tracking-wider text-white">
                  Parite Seç &amp; Ara
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileCoinOpen(false)}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white transition-colors"
                aria-label="Kapat"
              >
                <X size={16} />
              </button>
            </div>
            <div className="flex-1 min-h-0">
              <CoinBrowser onSelectCoin={() => setMobileCoinOpen(false)} />
            </div>
          </div>
        </div>
      )}

      {/* ── Main Content (Layout) ── */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-y-auto overflow-x-hidden p-2.5 sm:p-3 md:p-4 gap-3 md:gap-4 items-start">
        {/* Left: Coin Browser Sidebar (Sticky Docked on Desktop Only) */}
        <div
          className={`
            bg-[var(--card)] border border-[var(--line)] rounded-[18px] flex-shrink-0
            transition-all duration-300 overflow-hidden
            ${
              sidebarOpen && !chartExpanded
                ? "hidden lg:block lg:w-[280px] lg:h-[calc(100vh-84px)] lg:sticky lg:top-[68px]"
                : "hidden"
            }
          `}
        >
          <CoinBrowser />
        </div>

        {/* Center/Right Layout Area */}
        <div
          className={`flex-1 w-full grid grid-cols-1 ${
            chartExpanded ? "" : "xl:grid-cols-[minmax(0,1fr)_330px]"
          } gap-3 md:gap-4 min-w-0 items-start`}
        >
          {/* Main Panel (.main equivalent) */}
          <main className="flex flex-col gap-3 md:gap-4 min-w-0">
            {/* Canlı Sağlam Para Girişi & Balina Nakit Akışı Alarm Radarı */}
            <SmartMoneyInflowRadar />

            {/* Aktif Coin Canlı Terminal Şeridi (Fiyat Flash + 24s Menzil + Sinyal) */}
            <ActiveCoinHeroStrip
              symbol={activeSymbol}
              isFavorite={favoriteSymbols.includes(activeSymbol)}
              onToggleFavorite={() => toggleFavoriteSymbol(activeSymbol)}
              onOpenCoinPicker={() => setMobileCoinOpen(true)}
            />

            {/* ── Mobile Workspace Switcher (< lg) ── */}
            <div className="lg:hidden grid grid-cols-5 gap-1 p-1 rounded-xl bg-[#0b0e14] border border-[var(--line)] shadow-inner">
              <button
                type="button"
                onClick={() => setMobileSection("chart")}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-lg text-[10px] font-bold transition-all ${
                  mobileSection === "chart"
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/35 shadow-sm"
                    : "text-gray-400 hover:text-white"
                }`}
              >
                <LineChart size={13} />
                <span>Grafik</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileSection("trade");
                  setAsideTab("trade");
                }}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-lg text-[10px] font-bold transition-all ${
                  mobileSection === "trade"
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/35 shadow-sm"
                    : "text-gray-400 hover:text-white"
                }`}
              >
                <Target size={13} />
                <span>Sinyal</span>
              </button>
              <button
                type="button"
                onClick={() => setMobileSection("indicators")}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-lg text-[10px] font-bold transition-all ${
                  mobileSection === "indicators"
                    ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/35 shadow-sm"
                    : "text-gray-400 hover:text-white"
                }`}
              >
                <BarChart3 size={13} />
                <span>Analiz</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileSection("flow");
                  setAsideTab("flow");
                }}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-lg text-[10px] font-bold transition-all ${
                  mobileSection === "flow"
                    ? "bg-amber-500/20 text-amber-300 border border-amber-500/35 shadow-sm"
                    : "text-gray-400 hover:text-white"
                }`}
              >
                <Activity size={13} />
                <span>Akış</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileSection("ai");
                  setAsideTab("ai");
                }}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-lg text-[10px] font-bold transition-all ${
                  mobileSection === "ai"
                    ? "bg-purple-500/20 text-purple-300 border border-purple-500/35 shadow-sm"
                    : "text-gray-400 hover:text-white"
                }`}
              >
                <Sparkles size={13} />
                <span>AI</span>
              </button>
            </div>

            {!chartFirst && !chartExpanded && (
              <div
                className={`${
                  mobileSection === "indicators" ? "flex" : "hidden lg:flex"
                } flex-col gap-4`}
              >
                <GlobalMarketPanel />
                <IndicatorGrid />
              </div>
            )}

            {/* Chart Box */}
            <div
              className={`${
                mobileSection === "chart" ? "flex" : "hidden lg:flex"
              } bg-gradient-to-br from-[var(--card-2)] to-[var(--card)] border border-[var(--line)] rounded-[18px] flex-col min-w-0 shadow-[0_12px_40px_rgba(0,0,0,0.45)]`}
            >
              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between px-3 sm:px-4 py-2.5 sm:py-3 border-b border-[var(--line)] gap-2">
                <div className="flex items-center justify-between sm:justify-start gap-2 min-w-0">
                  <div className="hidden sm:flex items-center gap-1.5 shrink-0">
                    <span className="text-[13px] font-bold text-[var(--ink)] tracking-[0.04em]">
                      {activeSymbol.replace("USDT", "")}
                    </span>
                    <span className="text-[10px] text-[var(--ink-faint)] bg-white/5 border border-[var(--line)] px-2 py-0.5 rounded-[7px]">
                      /USDT
                    </span>
                  </div>

                  {/* Chart View Tabs (Horizontally scrollable on mobile) */}
                  <div className="flex bg-black/30 rounded-lg p-0.5 border border-[var(--line)] overflow-x-auto no-scrollbar max-w-full">
                    <button
                      onClick={() => setChartTab("price")}
                      className={`px-2.5 sm:px-3 py-1 rounded-md text-[10px] font-semibold transition-colors whitespace-nowrap cursor-pointer shrink-0 ${
                        chartTab === "price"
                          ? "bg-blue-500/20 text-blue-400 border border-blue-500/30 shadow-sm"
                          : "text-[var(--ink-dim)] hover:text-[var(--ink)]"
                      }`}
                    >
                      Fiyat
                    </button>
                    <button
                      onClick={() => setChartTab("depth")}
                      className={`px-2.5 sm:px-3 py-1 rounded-md text-[10px] font-semibold transition-colors whitespace-nowrap cursor-pointer shrink-0 ${
                        chartTab === "depth"
                          ? "bg-[var(--gain)]/20 text-[var(--gain)] border border-[var(--gain)]/30 shadow-sm"
                          : "text-[var(--ink-dim)] hover:text-[var(--ink)]"
                      }`}
                    >
                      <span className="sm:hidden">Derinlik</span>
                      <span className="hidden sm:inline">Derinlik Grafiği</span>
                    </button>
                    <button
                      onClick={() => setChartTab("orderbook")}
                      className={`px-2.5 sm:px-3 py-1 rounded-md text-[10px] font-semibold transition-colors whitespace-nowrap cursor-pointer shrink-0 ${
                        chartTab === "orderbook"
                          ? "bg-violet-500/20 text-violet-400 border border-violet-500/30 shadow-sm"
                          : "text-[var(--ink-dim)] hover:text-[var(--ink)]"
                      }`}
                    >
                      Emir Defteri
                    </button>
                    <button
                      onClick={() => setChartTab("radar")}
                      className={`px-2.5 sm:px-3 py-1 rounded-md text-[10px] font-semibold transition-colors whitespace-nowrap cursor-pointer shrink-0 ${
                        chartTab === "radar"
                          ? "bg-amber-500/20 text-amber-400 border border-amber-500/30 shadow-sm"
                          : "text-[var(--ink-dim)] hover:text-[var(--ink)]"
                      }`}
                    >
                      <span className="sm:hidden">Arbitraj</span>
                      <span className="hidden sm:inline">Çapraz Borsa Radarı</span>
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-2">
                  {/* Interval Selector */}
                  {chartTab === "price" && (
                    <div className="flex bg-black/30 rounded-lg p-0.5 border border-[var(--line)] overflow-x-auto no-scrollbar">
                      {["1m", "5m", "15m", "1h", "4h"].map((int) => (
                        <button
                          key={int}
                          onClick={() => setInterval(int)}
                          className={`px-2.5 py-1 rounded-md text-[10px] font-mono font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                            activeInterval === int
                              ? "bg-white/10 text-[var(--ink)] border border-[var(--line)] shadow-sm"
                              : "text-[var(--ink-dim)] hover:text-[var(--ink)] hover:bg-white/5"
                          }`}
                        >
                          {int}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-1.5 ml-auto sm:ml-0">
                    {/* Düzen Seçici: Grafik Üstte / Kartlar Üstte */}
                    <button
                      type="button"
                      onClick={() => setChartFirst((v) => !v)}
                      title={
                        chartFirst
                          ? "İndikatör kartlarını grafiğin üstüne taşı"
                          : "Grafiği en üste taşı (Pro Terminal düzeni)"
                      }
                      className="hidden lg:flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-[10px] font-semibold text-gray-300 hover:text-white transition-colors cursor-pointer"
                    >
                      <ArrowUpDown size={11} className="text-emerald-400" />
                      <span>{chartFirst ? "Grafik Üstte" : "Kartlar Üstte"}</span>
                    </button>

                    {/* Tam Genişlik / Büyüt Butonu */}
                    <button
                      type="button"
                      onClick={() => setChartExpanded((v) => !v)}
                      title={chartExpanded ? "Normal görünüme dön" : "Grafiği tam genişlik büyüt"}
                      className={`hidden sm:flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[10px] font-semibold transition-colors cursor-pointer ${
                        chartExpanded
                          ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                          : "bg-white/[0.04] hover:bg-white/[0.08] text-gray-300 hover:text-white border-white/10"
                      }`}
                    >
                      {chartExpanded ? <Minimize2 size={11} /> : <Maximize2 size={11} />}
                      <span>{chartExpanded ? "Küçült" : "Büyüt"}</span>
                    </button>

                    <div className="hidden xl:flex items-center gap-1.5 pl-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--gain)]" />
                      <span className="text-[10px] text-[var(--ink-dim)] font-mono">
                        {chartTab === "orderbook"
                          ? "Binance L2 Depth"
                          : chartTab === "radar"
                          ? "Binance vs MEXC Arbitraj"
                          : chartTab === "depth"
                          ? "Kümülatif Derinlik"
                          : "TradingView Charts"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
              <div
                className={`w-full transition-all duration-300 ${
                  chartExpanded
                    ? "h-[460px] sm:h-[580px] lg:h-[680px]"
                    : "h-[380px] sm:h-[430px] lg:h-[510px]"
                }`}
              >
                {chartTab === "price" ? (
                  <ChartErrorBoundary>
                    <CandlestickChart />
                  </ChartErrorBoundary>
                ) : chartTab === "depth" ? (
                  <ChartErrorBoundary>
                    <DepthChart />
                  </ChartErrorBoundary>
                ) : chartTab === "orderbook" ? (
                  <OrderBook symbol={activeSymbol} exchange="binance" />
                ) : (
                  <div className="h-full overflow-y-auto p-2.5 sm:p-3 custom-scrollbar">
                    <CrossExchangeRadar />
                  </div>
                )}
              </div>
            </div>

            {chartFirst && (
              <div
                className={`${
                  mobileSection === "indicators" ? "flex" : "hidden lg:flex"
                } flex-col gap-4`}
              >
                {/* Indicator Grid (.ind equivalent) */}
                <IndicatorGrid />

                {/* Global Market Panel (.row3 equivalent) */}
                <GlobalMarketPanel />
              </div>
            )}
          </main>

          {/* Aside Panel (.aside equivalent) */}
          {!chartExpanded && (
            <aside
              className={`${
                mobileSection === "trade" ||
                mobileSection === "flow" ||
                mobileSection === "ai"
                  ? "flex"
                  : "hidden lg:flex"
              } flex-col gap-3 min-w-0 lg:sticky lg:top-[68px]`}
            >
              {/* Aside Navigation Bar (Desktop lg+) */}
              <div className="hidden lg:flex bg-[#0b0e14] border border-[var(--line)] rounded-xl p-1 gap-1 shadow-inner">
                <button
                  onClick={() => setAsideTab("trade")}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-1.5 rounded-lg text-xs font-bold transition-all ${
                    asideTab === "trade"
                      ? "bg-gradient-to-r from-emerald-500/20 to-teal-500/20 text-emerald-300 border border-emerald-500/30 shadow-sm"
                      : "text-gray-400 hover:text-white hover:bg-white/5"
                  }`}
                >
                  <Target size={13} className={asideTab === "trade" ? "text-emerald-400" : ""} />
                  <span className="whitespace-nowrap text-[11px]">İşlem &amp; Sinyal</span>
                </button>

                <button
                  onClick={() => setAsideTab("flow")}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-1.5 rounded-lg text-xs font-bold transition-all ${
                    asideTab === "flow"
                      ? "bg-gradient-to-r from-cyan-500/20 to-blue-500/20 text-cyan-300 border border-cyan-500/30 shadow-sm"
                      : "text-gray-400 hover:text-white hover:bg-white/5"
                  }`}
                >
                  <Activity size={13} className={asideTab === "flow" ? "text-cyan-400" : ""} />
                  <span className="whitespace-nowrap text-[11px]">Piyasa Akışı</span>
                </button>

                <button
                  onClick={() => setAsideTab("ai")}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-1.5 rounded-lg text-xs font-bold transition-all ${
                    asideTab === "ai"
                      ? "bg-gradient-to-r from-purple-500/20 to-indigo-500/20 text-purple-300 border border-purple-500/30 shadow-sm"
                      : "text-gray-400 hover:text-white hover:bg-white/5"
                  }`}
                >
                  <Sparkles size={13} className={asideTab === "ai" ? "text-purple-400" : ""} />
                  <span className="whitespace-nowrap text-[11px]">AI Asistan</span>
                </button>
              </div>

              {/* Tab 1: İşlem & Sinyal */}
              {asideTab === "trade" && (
                <div className="flex flex-col gap-4 animate-fadeIn">
                  <SignalCard />
                  <TradeRiskCalculator />
                </div>
              )}

              {/* Tab 2: Piyasa Akışı (Live Trades / Whale Tracker / Liquidation Tracker) */}
              {asideTab === "flow" && (
                <div className="flex flex-col gap-3 animate-fadeIn">
                  <div className="flex bg-black/40 rounded-lg p-0.5 border border-[var(--line)]">
                    <button
                      onClick={() => setFlowSubTab("trades")}
                      className={`flex-1 py-1.5 px-2 rounded-md text-[10px] font-semibold transition-all ${
                        flowSubTab === "trades"
                          ? "bg-white/10 text-white border border-white/10 shadow-sm"
                          : "text-[var(--ink-dim)] hover:text-white"
                      }`}
                    >
                      ⚡ Canlı Emirler
                    </button>
                    <button
                      onClick={() => setFlowSubTab("whales")}
                      className={`flex-1 py-1.5 px-2 rounded-md text-[10px] font-semibold transition-all ${
                        flowSubTab === "whales"
                          ? "bg-amber-500/20 text-amber-300 border border-amber-500/30 shadow-sm"
                          : "text-[var(--ink-dim)] hover:text-white"
                      }`}
                    >
                      🐋 Balina Avcısı
                    </button>
                    <button
                      onClick={() => setFlowSubTab("liquidations")}
                      className={`flex-1 py-1.5 px-2 rounded-md text-[10px] font-semibold transition-all ${
                        flowSubTab === "liquidations"
                          ? "bg-rose-500/20 text-rose-300 border border-rose-500/30 shadow-sm"
                          : "text-[var(--ink-dim)] hover:text-white"
                      }`}
                    >
                      💀 Likidasyon
                    </button>
                  </div>

                  {flowSubTab === "trades" && <LiveTrades />}
                  {flowSubTab === "whales" && <WhaleTracker />}
                  {flowSubTab === "liquidations" && <LiquidationTracker />}
                </div>
              )}

              {/* Tab 3: AI Asistan */}
              {asideTab === "ai" && (
                <div className="flex flex-col gap-4 animate-fadeIn">
                  <AiCopilot />
                </div>
              )}
            </aside>
          )}
        </div>
      </div>

      {/* ── Mobile Bottom Navigation ── */}
      <MobileBottomNav />
    </div>
  );
}

// ──────────────────────────────────────────────
// Active Coin Live Terminal Hero Strip (Price Flash + 24h Range + Signal Pill)
// ──────────────────────────────────────────────

interface Ticker24hStats {
  price: number;
  changePct: number;
  high24h: number;
  low24h: number;
  quoteVol24h: number;
}

function ActiveCoinHeroStrip({
  symbol,
  isFavorite,
  onToggleFavorite,
  onOpenCoinPicker,
}: {
  symbol: string;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onOpenCoinPicker?: () => void;
}) {
  const signalData = useDashboardStore((s) => s.signalData);
  const candles = useDashboardStore((s) => s.candles);

  const [stats, setStats] = useState<Ticker24hStats | null>(null);
  const [flashDir, setFlashDir] = useState<"up" | "down" | null>(null);
  const prevPriceRef = useRef<number>(0);

  // Canlı 24s istatistikleri çek
  useEffect(() => {
    let cancelled = false;
    setStats(null);
    prevPriceRef.current = 0;

    const load24h = async () => {
      const endpoints = [
        `https://data-api.binance.vision/api/v3/ticker/24hr?symbol=${symbol}`,
        `https://api.binance.com/api/v3/ticker/24hr?symbol=${symbol}`,
      ];
      for (const url of endpoints) {
        try {
          const res = await fetch(url);
          if (!res.ok) continue;
          const d = (await res.json()) as {
            lastPrice: string;
            priceChangePercent: string;
            highPrice: string;
            lowPrice: string;
            quoteVolume: string;
          };
          if (cancelled || !d.lastPrice) continue;
          setStats({
            price: parseFloat(d.lastPrice) || 0,
            changePct: parseFloat(d.priceChangePercent) || 0,
            high24h: parseFloat(d.highPrice) || 0,
            low24h: parseFloat(d.lowPrice) || 0,
            quoteVol24h: parseFloat(d.quoteVolume) || 0,
          });
          break;
        } catch {
          // try next
        }
      }
    };

    load24h();
    const timer = window.setInterval(load24h, 15000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [symbol]);

  const livePrice =
    signalData?.price ||
    (candles.length > 0 ? candles[candles.length - 1].close : 0) ||
    stats?.price ||
    0;

  // Fiyat değişiminde yeşil/kırmızı flash geri bildirimi
  useEffect(() => {
    if (livePrice <= 0) return;
    if (prevPriceRef.current > 0 && livePrice !== prevPriceRef.current) {
      setFlashDir(livePrice > prevPriceRef.current ? "up" : "down");
      const t = window.setTimeout(() => setFlashDir(null), 650);
      prevPriceRef.current = livePrice;
      return () => window.clearTimeout(t);
    }
    prevPriceRef.current = livePrice;
  }, [livePrice]);

  const base = symbol.replace("USDT", "");
  const changePct = stats?.changePct ?? 0;
  const isUp = changePct >= 0;
  const low = stats?.low24h || livePrice * 0.97;
  const high = stats?.high24h || livePrice * 1.03;
  const rangePos =
    high > low ? Math.min(100, Math.max(0, ((livePrice - low) / (high - low)) * 100)) : 50;

  const score = signalData?.score ?? 50;
  const label = signalData?.label ?? "BEKLENİYOR";

  return (
    <div className="bg-gradient-to-r from-[#0d0e12] via-[#12151f] to-[#0d0e12] border border-[var(--line)] rounded-[18px] p-3 sm:px-4 sm:py-3 flex flex-col md:flex-row md:flex-wrap md:items-center justify-between gap-2.5 md:gap-4 shadow-[0_8px_30px_rgba(0,0,0,0.35)]">
      {/* Üst / Sol Satır: Coin Adı + Sinyal Puanı (Mobilde Sağda) + Canlı Fiyat */}
      <div className="flex flex-wrap items-center justify-between md:justify-start gap-2.5 sm:gap-3 w-full md:w-auto">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleFavorite}
            title={isFavorite ? "Favorilerden çıkar" : "Favorilere ekle"}
            className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 transition-colors cursor-pointer"
          >
            <Star
              size={14}
              className={isFavorite ? "text-amber-400 fill-amber-400" : "text-gray-500 hover:text-gray-300"}
            />
          </button>
          <button
            type="button"
            onClick={onOpenCoinPicker}
            className="text-left lg:cursor-default group"
          >
            <div className="flex items-center gap-1.5">
              <span className="text-base font-black tracking-tight text-white group-active:text-emerald-300">
                {base}
              </span>
              <span className="text-[10px] font-mono text-gray-400 px-1.5 py-0.5 rounded bg-white/5 border border-white/10">
                /USDT
              </span>
              <ChevronDown size={13} className="lg:hidden text-emerald-400" />
            </div>
            <span className="text-[10px] text-gray-500 font-mono block">
              Binance Spot Canlı
            </span>
          </button>
        </div>

        {/* Mobil Sinyal Rozeti (md altında sağ üstte kompakt) */}
        <div
          className={`md:hidden flex items-center gap-1.5 px-2.5 py-1 rounded-xl border font-mono text-[11px] font-bold ${
            score >= 60
              ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/35"
              : score < 40
              ? "bg-rose-500/15 text-rose-400 border-rose-500/35"
              : "bg-amber-500/15 text-amber-300 border-amber-500/35"
          }`}
        >
          <span className="font-extrabold">{score}P</span>
          <span className="text-white/30">•</span>
          <span className="font-sans uppercase tracking-wider text-[10px]">{label}</span>
        </div>

        {/* Canlı Fiyat (Flash Efektli) */}
        <div
          className={`w-full sm:w-auto px-3 py-1.5 rounded-xl border transition-colors flex items-center justify-between sm:block ${
            flashDir === "up"
              ? "flash-up border-emerald-500/50 text-emerald-300"
              : flashDir === "down"
              ? "flash-down border-rose-500/50 text-rose-300"
              : "border-white/5 bg-black/25 text-white"
          }`}
        >
          <div className="text-[10px] text-gray-400 font-sans uppercase tracking-wider leading-none sm:mb-0.5">
            Anlık Fiyat
          </div>
          <div className="font-mono text-lg sm:text-xl md:text-2xl font-bold tabular-nums leading-tight flex items-center gap-1.5">
            <span>${livePrice > 0 ? formatPrice(livePrice) : "—"}</span>
            {stats && (
              <span
                className={`inline-flex items-center gap-0.5 text-[11px] sm:text-xs font-bold px-1.5 sm:px-2 py-0.5 rounded-md border ${
                  isUp
                    ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                    : "bg-rose-500/15 text-rose-400 border-rose-500/30"
                }`}
              >
                {isUp ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                {isUp ? "+" : ""}
                {changePct.toFixed(2)}%
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Orta: 24s Dip / Tavan Menzil Barı & 24s Hacim (Mobil + Masaüstü) */}
      {stats && (
        <div className="flex items-center justify-between md:justify-start gap-3 md:gap-5 text-xs font-mono w-full md:w-auto pt-1 md:pt-0 border-t border-white/5 md:border-t-0">
          <div className="flex-1 md:flex-initial flex flex-col gap-1 min-w-0 md:min-w-[180px]">
            <div className="flex justify-between text-[10px] text-gray-400 gap-2">
              <span className="truncate">Dip: <b className="text-gray-200">${formatPrice(stats.low24h)}</b></span>
              <span className="truncate">Tavan: <b className="text-gray-200">${formatPrice(stats.high24h)}</b></span>
            </div>
            <div className="relative h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-rose-500 via-amber-400 to-emerald-400"
                style={{ width: `${rangePos}%` }}
              />
            </div>
          </div>

          <div className="pl-3 md:pl-4 border-l border-white/10 shrink-0 text-right md:text-left">
            <span className="text-[9px] md:text-[10px] text-gray-400 font-sans uppercase block">24s Hacim</span>
            <span className="text-xs md:text-sm font-bold text-white tabular-nums">${formatVolume(stats.quoteVol24h)}</span>
          </div>
        </div>
      )}

      {/* Sağ: Masaüstü Anlık Sinyal Puanı & Yön Özeti */}
      <div className="hidden md:flex items-center gap-2.5">
        <div
          className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border font-mono text-xs font-bold ${
            score >= 60
              ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/35"
              : score < 40
              ? "bg-rose-500/15 text-rose-300 border-rose-500/35"
              : "bg-amber-500/15 text-amber-300 border-amber-500/35"
          }`}
        >
          <span className="text-sm font-extrabold">{score}P</span>
          <span className="text-white/30">•</span>
          <span className="font-sans uppercase tracking-wider text-[11px]">{label}</span>
        </div>
      </div>
    </div>
  );
}

// ──────────────────────────────────────────────
// Header Market Pulse (Live BTC & ETH Ticker + Shield Status)
// ──────────────────────────────────────────────

interface PulseCoin {
  symbol: "BTCUSDT" | "ETHUSDT";
  label: "BTC" | "ETH";
  price: number;
  change24h: number;
}

function HeaderMarketPulse({
  activeSymbol,
  onSelectSymbol,
}: {
  activeSymbol: string;
  onSelectSymbol: (symbol: string) => void;
}) {
  const [pulse, setPulse] = useState<Record<string, PulseCoin>>({});

  useEffect(() => {
    let cancelled = false;

    const fetchPulse = async () => {
      const endpoints = [
        "https://data-api.binance.vision/api/v3/ticker/24hr?symbols=%5B%22BTCUSDT%22,%22ETHUSDT%22%5D",
        "https://api.binance.com/api/v3/ticker/24hr?symbols=%5B%22BTCUSDT%22,%22ETHUSDT%22%5D",
      ];
      for (const url of endpoints) {
        try {
          const res = await fetch(url);
          if (!res.ok) continue;
          const arr = (await res.json()) as Array<{
            symbol: string;
            lastPrice: string;
            priceChangePercent: string;
          }>;
          if (!Array.isArray(arr) || cancelled) continue;
          const next: Record<string, PulseCoin> = {};
          for (const item of arr) {
            if (item.symbol === "BTCUSDT" || item.symbol === "ETHUSDT") {
              next[item.symbol] = {
                symbol: item.symbol,
                label: item.symbol === "BTCUSDT" ? "BTC" : "ETH",
                price: parseFloat(item.lastPrice) || 0,
                change24h: parseFloat(item.priceChangePercent) || 0,
              };
            }
          }
          setPulse(next);
          break;
        } catch {
          // try next endpoint
        }
      }
    };

    fetchPulse();
    const timer = window.setInterval(fetchPulse, 12000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  const btc = pulse["BTCUSDT"];
  const eth = pulse["ETHUSDT"];
  if (!btc && !eth) return null;

  const btcSafe = (btc?.change24h ?? 0) > -2.5;

  return (
    <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.03] border border-white/10 text-[11px] font-mono">
      {[btc, eth].map((c) => {
        if (!c) return null;
        const isUp = c.change24h >= 0;
        const isCurrent = activeSymbol === c.symbol;
        return (
          <button
            key={c.symbol}
            type="button"
            onClick={() => onSelectSymbol(c.symbol)}
            title={`${c.label}/USDT grafiğine geç`}
            className={`flex items-center gap-1.5 px-2 py-0.5 rounded-full transition-colors cursor-pointer ${
              isCurrent ? "bg-white/10 text-white" : "hover:bg-white/5 text-gray-300"
            }`}
          >
            <span className="font-sans font-bold text-white">{c.label}</span>
            <span className="tabular-nums">
              ${c.price.toLocaleString("en-US", { maximumFractionDigits: c.price > 100 ? 0 : 2 })}
            </span>
            <span className={`text-[10px] font-bold ${isUp ? "text-emerald-400" : "text-rose-400"}`}>
              {isUp ? "+" : ""}
              {c.change24h.toFixed(1)}%
            </span>
          </button>
        );
      })}

      {btc && (
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-sans font-bold border ${
            btcSafe
              ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
              : "bg-rose-500/15 text-rose-300 border-rose-500/35"
          }`}
          title={
            btcSafe
              ? "BTC 24s değişimi dengeli; altcoin işlemleri için piyasa zemini güvenli."
              : "BTC sert satış baskısında; altcoin long işlemlerinde dikkatli olunmalı."
          }
        >
          <ShieldCheck size={11} />
          {btcSafe ? "BTC Güvenli" : "BTC Baskılı"}
        </span>
      )}
    </div>
  );
}

// ──────────────────────────────────────────────
// Live Clock Component
// ──────────────────────────────────────────────

function LiveClock() {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const update = () => {
      if (ref.current) {
        ref.current.textContent = new Date().toLocaleTimeString("tr-TR", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        });
      }
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.03] border border-white/5">
      <Clock size={11} className="text-gray-500" />
      <span ref={ref} className="text-[11px] text-gray-400 font-mono tabular-nums" />
    </div>
  );
}

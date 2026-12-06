"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  Crown,
  LayoutGrid,
  PanelsTopLeft,
  Wifi,
  WifiOff,
  Activity,
  RotateCcw,
} from "lucide-react";
import { useDashboardStore } from "@/lib/store";
import type { CandleData } from "@/lib/utils";
import type {
  QuadExchange,
  QuadSlot,
  QuadTickerStats,
} from "@/components/quad/QuadChartTile";
import MobileBottomNav from "@/components/MobileBottomNav";

const QuadChartTile = dynamic(() => import("@/components/quad/QuadChartTile"), {
  ssr: false,
  loading: () => (
    <div className="rounded-2xl border border-white/10 bg-[#0b0d13] h-[280px] lg:h-[calc((100vh-210px)/2)] flex items-center justify-center text-xs font-mono text-gray-500">
      <Activity size={16} className="mr-2 animate-pulse text-amber-400" />
      Grafik hazırlanıyor...
    </div>
  ),
});

type FourSlots = [QuadSlot, QuadSlot, QuadSlot, QuadSlot];

interface QuadPreset {
  id: string;
  label: string;
  slots: FourSlots;
}

const bn = (symbol: string): QuadSlot => ({ symbol, exchange: "BINANCE" });
const mx = (symbol: string): QuadSlot => ({ symbol, exchange: "MEXC" });

const VIP_PRESETS: QuadPreset[] = [
  { id: "majors", label: "👑 Majörler", slots: [bn("BTCUSDT"), bn("ETHUSDT"), bn("SOLUSDT"), bn("BNBUSDT")] },
  { id: "momentum", label: "⚡ Momentum", slots: [bn("SOLUSDT"), bn("SUIUSDT"), bn("XRPUSDT"), bn("DOGEUSDT")] },
  { id: "mexc_gems", label: "💎 MEXC Gems", slots: [mx("KASUSDT"), mx("MXUSDT"), mx("BRETTUSDT"), mx("POPCATUSDT")] },
  { id: "ai", label: "🤖 AI & L1", slots: [bn("FETUSDT"), bn("RENDERUSDT"), bn("NEARUSDT"), bn("TAOUSDT")] },
  { id: "meme", label: "🔥 Meme & Yeni", slots: [bn("PEPEUSDT"), bn("WIFUSDT"), mx("MOODENGUSDT"), mx("MOGUSDT")] },
];

const INTERVALS = ["1m", "5m", "15m", "1h", "4h"] as const;
const DEFAULT_SLOTS: FourSlots = [
  bn("BTCUSDT"),
  bn("ETHUSDT"),
  bn("SOLUSDT"),
  bn("XRPUSDT"),
];
const STORAGE_KEY = "vip-quad-slots-v2";

function slotKey(exchange: QuadExchange, symbol: string): string {
  return `${exchange}:${symbol}`;
}

interface BinanceCombinedFrame {
  stream?: string;
  data?: {
    e?: string;
    s?: string;
    c?: string;
    P?: string;
    h?: string;
    l?: string;
    q?: string;
    k?: {
      t: number;
      o: string;
      h: string;
      l: string;
      c: string;
      v: string;
      V: string;
    };
  };
}

interface Exchange24hTickerRaw {
  symbol: string;
  lastPrice: string;
  priceChangePercent: string;
  highPrice: string;
  lowPrice: string;
  quoteVolume: string;
}

export default function QuadTerminalPage() {
  const router = useRouter();
  const setGlobalSymbol = useDashboardStore((s) => s.setSymbol);

  const [slots, setSlots] = useState<FourSlots>(DEFAULT_SLOTS);
  const [interval, setInterval] = useState<(typeof INTERVALS)[number]>("15m");
  const [layout, setLayout] = useState<"quad" | "hero">("quad");
  const [showEma, setShowEma] = useState<boolean>(true);
  const [expandedSlot, setExpandedSlot] = useState<number | null>(null);
  const [binanceWsConnected, setBinanceWsConnected] = useState<boolean>(false);
  const [mexcPollOk, setMexcPollOk] = useState<boolean>(false);

  // Scoped maps: "BINANCE:BTCUSDT" / "MEXC:KASUSDT" — exchanges never collide
  const [candlesMap, setCandlesMap] = useState<Record<string, CandleData[]>>({});
  const [statsMap, setStatsMap] = useState<Record<string, QuadTickerStats>>({});

  // Load persisted slots after mount (supports migrating legacy v1 string array too)
  useEffect(() => {
    try {
      const savedV2 = window.localStorage.getItem(STORAGE_KEY);
      if (savedV2) {
        const parsed = JSON.parse(savedV2) as QuadSlot[];
        if (
          Array.isArray(parsed) &&
          parsed.length === 4 &&
          parsed.every(
            (x) =>
              x &&
              typeof x.symbol === "string" &&
              (x.exchange === "BINANCE" || x.exchange === "MEXC")
          )
        ) {
          const timer = window.setTimeout(() => setSlots(parsed as FourSlots), 0);
          return () => window.clearTimeout(timer);
        }
      }
      const savedV1 = window.localStorage.getItem("vip-quad-symbols-v1");
      if (savedV1) {
        const parsed = JSON.parse(savedV1) as string[];
        if (Array.isArray(parsed) && parsed.length === 4 && parsed.every((s) => typeof s === "string")) {
          const migrated: FourSlots = [
            bn(parsed[0]),
            bn(parsed[1]),
            bn(parsed[2]),
            bn(parsed[3]),
          ];
          const timer = window.setTimeout(() => setSlots(migrated), 0);
          return () => window.clearTimeout(timer);
        }
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const persistSlots = useCallback((next: FourSlots) => {
    setSlots(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const handleChangeSlot = useCallback(
    (slotIdx: number, nextSlot: QuadSlot) => {
      const next = [...slots] as FourSlots;
      next[slotIdx] = nextSlot;
      persistSlots(next);
    },
    [slots, persistSlots]
  );

  // Separate unique symbols cleanly per isolated exchange channel
  const binanceSymbolsKey = useMemo(
    () =>
      Array.from(new Set(slots.filter((s) => s.exchange === "BINANCE").map((s) => s.symbol)))
        .sort()
        .join(","),
    [slots]
  );

  const mexcSymbolsKey = useMemo(
    () =>
      Array.from(new Set(slots.filter((s) => s.exchange === "MEXC").map((s) => s.symbol)))
        .sort()
        .join(","),
    [slots]
  );

  // ── CHANNEL 1A: Binance initial klines + 24h stats (+ auto-fallback to MEXC if not on Binance) ──
  useEffect(() => {
    const binanceSymbols = binanceSymbolsKey.split(",").filter(Boolean);
    if (binanceSymbols.length === 0) return;

    let cancelled = false;
    const controller = new AbortController();

    const klineBases = [
      "https://data-api.binance.vision/api/v3/klines",
      "https://api.binance.com/api/v3/klines",
    ];
    const tickerBases = [
      "https://data-api.binance.vision/api/v3/ticker/24hr",
      "https://api.binance.com/api/v3/ticker/24hr",
    ];

    const loadBinanceKlines = async (sym: string): Promise<{ sym: string; candles: CandleData[] | null; notFound: boolean }> => {
      let saw400 = false;
      for (const base of klineBases) {
        try {
          const res = await fetch(
            `${base}?symbol=${sym}&interval=${interval}&limit=160`,
            { signal: controller.signal }
          );
          if (res.status === 400) {
            saw400 = true;
            break;
          }
          if (!res.ok) continue;
          const raw = (await res.json()) as unknown[][];
          if (!Array.isArray(raw) || raw.length === 0) continue;
          const parsed: CandleData[] = raw.map((k) => ({
            time: Math.floor(Number(k[0]) / 1000),
            open: parseFloat(String(k[1])),
            high: parseFloat(String(k[2])),
            low: parseFloat(String(k[3])),
            close: parseFloat(String(k[4])),
            volume: parseFloat(String(k[5])),
            taker_buy_volume: parseFloat(String(k[9])),
          }));
          return { sym, candles: parsed, notFound: false };
        } catch {
          // try next endpoint
        }
      }
      return { sym, candles: null, notFound: saw400 };
    };

    const loadBinanceTickers = async () => {
      const param = encodeURIComponent(JSON.stringify(binanceSymbols));
      for (const base of tickerBases) {
        try {
          const res = await fetch(`${base}?symbols=${param}`, {
            signal: controller.signal,
          });
          if (!res.ok) continue;
          const rows = (await res.json()) as Exchange24hTickerRaw[];
          if (!Array.isArray(rows) || cancelled) continue;
          const nextStats: Record<string, QuadTickerStats> = {};
          for (const r of rows) {
            nextStats[slotKey("BINANCE", r.symbol)] = {
              price: parseFloat(r.lastPrice) || 0,
              changePct: parseFloat(r.priceChangePercent) || 0,
              high24h: parseFloat(r.highPrice) || 0,
              low24h: parseFloat(r.lowPrice) || 0,
              quoteVol24h: parseFloat(r.quoteVolume) || 0,
            };
          }
          setStatsMap((prev) => ({ ...prev, ...nextStats }));
          break;
        } catch {
          // try next
        }
      }
    };

    const run = async () => {
      const [results] = await Promise.all([
        Promise.all(binanceSymbols.map((s) => loadBinanceKlines(s))),
        loadBinanceTickers(),
      ]);
      if (cancelled) return;

      const nextCandles: Record<string, CandleData[]> = {};
      const notOnBinance: string[] = [];
      for (const r of results) {
        if (r.candles) {
          nextCandles[slotKey("BINANCE", r.sym)] = r.candles;
        } else if (r.notFound) {
          notOnBinance.push(r.sym);
        }
      }
      if (Object.keys(nextCandles).length > 0) {
        setCandlesMap((prev) => ({ ...prev, ...nextCandles }));
      }

      // Auto-switch any symbol missing on Binance over to the isolated MEXC channel
      if (notOnBinance.length > 0) {
        setSlots((prev) => {
          const updated = prev.map((s) =>
            s.exchange === "BINANCE" && notOnBinance.includes(s.symbol)
              ? { ...s, exchange: "MEXC" as QuadExchange }
              : s
          ) as FourSlots;
          try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
          } catch {
            // ignore
          }
          return updated;
        });
        toast.info(
          `${notOnBinance.map((s) => s.replace("USDT", "")).join(", ")} Binance'te yok → MEXC kanalına aktarıldı`
        );
      }
    };

    void run();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [binanceSymbolsKey, interval]);

  // ── CHANNEL 1B: Binance Multiplexed WebSocket (with exponential backoff) ──
  const reconnectAttemptRef = useRef<number>(0);

  useEffect(() => {
    const binanceSymbols = binanceSymbolsKey.split(",").filter(Boolean);
    if (binanceSymbols.length === 0) {
      const t = window.setTimeout(() => setBinanceWsConnected(false), 0);
      return () => window.clearTimeout(t);
    }

    let disposed = false;
    let ws: WebSocket | null = null;
    let retryTimer: number | null = null;
    let hostIdx = 0;
    const hosts = [
      "wss://data-stream.binance.vision/stream",
      "wss://stream.binance.com:9443/stream",
    ];

    const streams = binanceSymbols
      .flatMap((s) => {
        const lower = s.toLowerCase();
        return [`${lower}@kline_${interval}`, `${lower}@ticker`];
      })
      .join("/");

    const connect = () => {
      if (disposed) return;
      try {
        const socket = new WebSocket(`${hosts[hostIdx]}?streams=${streams}`);
        ws = socket;

        socket.onopen = () => {
          if (disposed) return;
          reconnectAttemptRef.current = 0;
          setBinanceWsConnected(true);
        };

        socket.onmessage = (event) => {
          if (disposed) return;
          try {
            const frame = JSON.parse(event.data) as BinanceCombinedFrame;
            const d = frame?.data;
            if (!d || !d.s) return;
            const key = slotKey("BINANCE", d.s);

            if (d.e === "kline" && d.k) {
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
              setCandlesMap((prev) => {
                const existing = prev[key];
                if (!existing || existing.length === 0) return { ...prev, [key]: [candle] };
                const last = existing[existing.length - 1];
                if (last.time === candle.time) {
                  const updated = existing.slice();
                  updated[updated.length - 1] = candle;
                  return { ...prev, [key]: updated };
                }
                if (candle.time > last.time) {
                  const nextArr = [...existing, candle];
                  if (nextArr.length > 200) nextArr.shift();
                  return { ...prev, [key]: nextArr };
                }
                return prev;
              });
            } else if (d.e === "24hrTicker") {
              setStatsMap((prev) => ({
                ...prev,
                [key]: {
                  price: parseFloat(d.c ?? "0") || prev[key]?.price || 0,
                  changePct: parseFloat(d.P ?? "0") || 0,
                  high24h: parseFloat(d.h ?? "0") || prev[key]?.high24h || 0,
                  low24h: parseFloat(d.l ?? "0") || prev[key]?.low24h || 0,
                  quoteVol24h: parseFloat(d.q ?? "0") || prev[key]?.quoteVol24h || 0,
                },
              }));
            }
          } catch {
            // ignore malformed frame
          }
        };

        socket.onerror = () => {
          hostIdx = (hostIdx + 1) % hosts.length;
        };

        socket.onclose = () => {
          if (disposed) return;
          setBinanceWsConnected(false);
          const delay = Math.min(15_000, 1200 * Math.pow(1.7, reconnectAttemptRef.current));
          reconnectAttemptRef.current += 1;
          retryTimer = window.setTimeout(connect, delay);
        };
      } catch {
        setBinanceWsConnected(false);
      }
    };

    connect();

    return () => {
      disposed = true;
      setBinanceWsConnected(false);
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      if (ws) {
        ws.onopen = null;
        ws.onmessage = null;
        ws.onerror = null;
        ws.onclose = null;
        ws.close();
      }
    };
  }, [binanceSymbolsKey, interval]);

  // ── CHANNEL 2: Isolated MEXC Server Proxy Polling (4s live refresh) ──
  useEffect(() => {
    const mexcSymbols = mexcSymbolsKey.split(",").filter(Boolean);
    if (mexcSymbols.length === 0) {
      const t = window.setTimeout(() => setMexcPollOk(false), 0);
      return () => window.clearTimeout(t);
    }

    let cancelled = false;
    const controller = new AbortController();

    const pollMexc = async () => {
      try {
        const results = await Promise.all(
          mexcSymbols.map(async (sym) => {
            const [kRes, tRes] = await Promise.all([
              fetch(
                `/api/mexc?endpoint=klines&symbol=${encodeURIComponent(sym)}&interval=${encodeURIComponent(interval)}&limit=160`,
                { signal: controller.signal }
              ),
              fetch(
                `/api/mexc?endpoint=ticker&symbol=${encodeURIComponent(sym)}`,
                { signal: controller.signal }
              ),
            ]);

            let candles: CandleData[] | null = null;
            if (kRes.ok) {
              const raw = (await kRes.json()) as unknown[][];
              if (Array.isArray(raw) && raw.length > 0) {
                candles = raw.map((k) => ({
                  time: Math.floor(Number(k[0]) / 1000),
                  open: parseFloat(String(k[1])),
                  high: parseFloat(String(k[2])),
                  low: parseFloat(String(k[3])),
                  close: parseFloat(String(k[4])),
                  volume: parseFloat(String(k[5])),
                }));
              }
            }

            let stats: QuadTickerStats | null = null;
            if (tRes.ok) {
              const rawT = (await tRes.json()) as Exchange24hTickerRaw | Exchange24hTickerRaw[];
              const row = Array.isArray(rawT) ? rawT[0] : rawT;
              if (row && row.lastPrice) {
                stats = {
                  price: parseFloat(row.lastPrice) || 0,
                  changePct: (parseFloat(row.priceChangePercent) || 0) * 100,
                  high24h: parseFloat(row.highPrice) || 0,
                  low24h: parseFloat(row.lowPrice) || 0,
                  quoteVol24h: parseFloat(row.quoteVolume) || 0,
                };
              }
            }

            return { sym, candles, stats };
          })
        );

        if (cancelled) return;
        const nextCandles: Record<string, CandleData[]> = {};
        const nextStats: Record<string, QuadTickerStats> = {};
        let anyOk = false;

        for (const r of results) {
          const key = slotKey("MEXC", r.sym);
          if (r.candles) {
            nextCandles[key] = r.candles;
            anyOk = true;
          }
          if (r.stats) {
            nextStats[key] = r.stats;
            anyOk = true;
          }
        }

        if (Object.keys(nextCandles).length > 0) {
          setCandlesMap((prev) => ({ ...prev, ...nextCandles }));
        }
        if (Object.keys(nextStats).length > 0) {
          setStatsMap((prev) => ({ ...prev, ...nextStats }));
        }
        setMexcPollOk(anyOk);
      } catch {
        // graceful fallback: retain last candles
      }
    };

    void pollMexc();
    const timer = window.setInterval(() => void pollMexc(), 4_000);

    return () => {
      cancelled = true;
      controller.abort();
      window.clearInterval(timer);
    };
  }, [mexcSymbolsKey, interval]);

  const isLive = binanceWsConnected || mexcPollOk;

  const openInFullTerminal = (slot: QuadSlot) => {
    if (slot.exchange === "MEXC") {
      router.push("/mexc");
      return;
    }
    setGlobalSymbol(slot.symbol);
    router.push("/");
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#050609] text-white selection:bg-amber-400/30">
      {/* Subtle VIP Ambient Gold/Emerald Glow */}
      <div className="fixed inset-0 pointer-events-none z-0">
        <div className="absolute top-0 left-1/4 w-[480px] h-[220px] bg-amber-500/[0.04] blur-[110px] rounded-full" />
        <div className="absolute bottom-0 right-1/4 w-[480px] h-[240px] bg-emerald-500/[0.04] blur-[120px] rounded-full" />
      </div>

      {/* ── VIP COMMAND BAR (Sticky Header) ── */}
      <header className="sticky top-0 z-30 border-b border-amber-400/15 bg-[#07080d]/90 backdrop-blur-xl px-3 sm:px-5 py-2.5 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          {/* Left: Back + VIP Branding */}
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              href="/"
              className="p-2 rounded-xl bg-white/[0.05] hover:bg-white/10 border border-white/10 text-gray-300 hover:text-white transition-colors shrink-0"
              aria-label="Ana terminale dön"
            >
              <ArrowLeft size={15} />
            </Link>

            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-amber-300 via-amber-500 to-yellow-700 flex items-center justify-center shadow-[0_0_20px_rgba(245,158,11,0.35)] border border-amber-200/40 shrink-0">
              <Crown size={16} className="text-black" />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="text-sm sm:text-base font-black tracking-tight truncate">
                  <span className="bg-clip-text text-transparent bg-gradient-to-r from-amber-200 via-amber-400 to-yellow-200">
                    VIP QUAD
                  </span>{" "}
                  <span className="text-white">DESK</span>
                </h1>
                <span className="hidden sm:inline-block text-[9px] font-mono font-bold uppercase tracking-widest px-1.5 py-0.5 rounded bg-amber-400/15 border border-amber-400/35 text-amber-300">
                  BINANCE + MEXC
                </span>
              </div>
              <p className="hidden md:block text-[10px] text-gray-500 font-mono">
                Eş Zamanlı 4 Parite · İzole Çoklu Borsa Akışı · Canlı Sinyal &amp; Emir Baskısı
              </p>
            </div>
          </div>

          {/* Right: Timeframe Sync + EMA + Layout + Live Pill */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Global Timeframe Sync */}
            <div className="flex items-center bg-black/50 border border-white/10 rounded-xl p-0.5">
              {INTERVALS.map((tf) => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => setInterval(tf)}
                  className={`px-2 sm:px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold transition-all cursor-pointer ${
                    interval === tf
                      ? "bg-amber-400/20 text-amber-200 border border-amber-400/40 shadow-sm"
                      : "text-gray-400 hover:text-white"
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>

            {/* EMA Toggle */}
            <button
              type="button"
              onClick={() => setShowEma((v) => !v)}
              className={`hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[10px] font-mono font-bold transition-colors cursor-pointer ${
                showEma
                  ? "bg-cyan-500/15 border-cyan-400/40 text-cyan-300"
                  : "bg-white/[0.04] border-white/10 text-gray-400 hover:text-white"
              }`}
              title="EMA 20 & EMA 50 çizgilerini aç/kapat"
            >
              EMA 20/50
            </button>

            {/* Desktop Layout Switcher (2x2 vs 1+3 Hero) */}
            <div className="hidden lg:flex items-center bg-black/50 border border-white/10 rounded-xl p-0.5">
              <button
                type="button"
                onClick={() => {
                  setExpandedSlot(null);
                  setLayout("quad");
                }}
                className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold transition-colors cursor-pointer ${
                  layout === "quad" && expandedSlot === null
                    ? "bg-white/12 text-white"
                    : "text-gray-400 hover:text-white"
                }`}
                title="2×2 Eşit İzleme"
              >
                <LayoutGrid size={12} /> 2×2
              </button>
              <button
                type="button"
                onClick={() => {
                  setExpandedSlot(null);
                  setLayout("hero");
                }}
                className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold transition-colors cursor-pointer ${
                  layout === "hero" && expandedSlot === null
                    ? "bg-white/12 text-white"
                    : "text-gray-400 hover:text-white"
                }`}
                title="1 Ana + 3 Alt Grafik"
              >
                <PanelsTopLeft size={12} /> 1+3
              </button>
            </div>

            {/* Live Connection Badge */}
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/[0.04] border border-white/10">
              {isLive ? (
                <>
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
                  </span>
                  <span className="hidden sm:inline text-[10px] font-mono font-bold text-emerald-400">
                    4× CANLI
                  </span>
                  <Wifi size={11} className="text-emerald-400 sm:hidden" />
                </>
              ) : (
                <>
                  <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                  <span className="hidden sm:inline text-[10px] font-mono font-bold text-amber-300">
                    BAĞLANIYOR
                  </span>
                  <WifiOff size={11} className="text-amber-300 sm:hidden" />
                </>
              )}
            </div>
          </div>
        </div>

        {/* Preset & Quick Controls Strip (Horizontally scrollable on mobile) */}
        <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[10px] uppercase tracking-wider text-gray-500 font-semibold mr-0.5">
              VIP Paket:
            </span>
            {VIP_PRESETS.map((preset) => {
              const isSelected = preset.slots.every(
                (s, idx) =>
                  slots[idx].symbol === s.symbol && slots[idx].exchange === s.exchange
              );
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setExpandedSlot(null);
                    persistSlots(preset.slots);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all shrink-0 whitespace-nowrap cursor-pointer ${
                    isSelected
                      ? "bg-gradient-to-r from-amber-500/20 to-emerald-500/15 border-amber-400/45 text-amber-200 shadow-[0_0_14px_rgba(245,158,11,0.18)]"
                      : "bg-white/[0.03] border-white/10 text-gray-400 hover:text-white hover:border-white/20"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowEma((v) => !v)}
              className={`sm:hidden px-2 py-1 rounded-lg border text-[10px] font-mono font-bold ${
                showEma
                  ? "bg-cyan-500/15 border-cyan-400/40 text-cyan-300"
                  : "bg-white/5 border-white/10 text-gray-400"
              }`}
            >
              EMA
            </button>

            {expandedSlot !== null && (
              <button
                type="button"
                onClick={() => setExpandedSlot(null)}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-400/20 border border-amber-400/40 text-amber-200 text-[10px] font-bold cursor-pointer"
              >
                <RotateCcw size={11} /> 4&apos;lü Görünüme Dön
              </button>
            )}
          </div>
        </div>
      </header>

      {/* ── MAIN 4-CHART VIP DESK ── */}
      <main className="relative z-10 flex-1 p-2.5 sm:p-3.5 md:p-4">
        <div
          className={`grid gap-2.5 sm:gap-3.5 ${
            expandedSlot !== null
              ? "grid-cols-1"
              : layout === "hero"
              ? "grid-cols-1 lg:grid-cols-3"
              : "grid-cols-1 lg:grid-cols-2"
          }`}
        >
          {slots.map((slot, idx) => {
            if (expandedSlot !== null && expandedSlot !== idx) return null;
            const isHeroTile = expandedSlot === null && layout === "hero" && idx === 0;
            const key = slotKey(slot.exchange, slot.symbol);
            return (
              <div key={`slot-${idx}`} className={isHeroTile ? "lg:col-span-3" : ""}>
                <QuadChartTile
                  slotIndex={idx}
                  symbol={slot.symbol}
                  exchange={slot.exchange}
                  interval={interval}
                  candles={candlesMap[key] ?? []}
                  stats={statsMap[key]}
                  showEma={showEma}
                  isExpanded={expandedSlot === idx}
                  isHero={isHeroTile}
                  onChangeSlot={(nextSlot) => handleChangeSlot(idx, nextSlot)}
                  onToggleExpand={() =>
                    setExpandedSlot((prev) => (prev === idx ? null : idx))
                  }
                  onOpenFullTerminal={() => openInFullTerminal(slot)}
                />
              </div>
            );
          })}
        </div>
      </main>

      <MobileBottomNav />
    </div>
  );
}

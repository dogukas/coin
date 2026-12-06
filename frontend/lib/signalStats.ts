// Sinyal doğruluk panosu — runSignalBacktest sonuçlarını coin/zaman dilimi bazında saklar.
// Not: Bunlar geçmiş mumlar üzerinde SİMÜLE edilmiş sonuçlardır, gerçek işlem sonucu değildir.

import type { SignalBacktestReport } from "@/lib/chartAnalytics";

export interface SignalStatEntry {
  key: string; // BTCUSDT|15m
  symbol: string;
  interval: string;
  totalTrades: number;
  wins: number;
  losses: number;
  winRatePct: number;
  netReturnPct: number;
  profitFactor: number;
  maxDrawdownPct: number;
  samples: number; // kaç kez güncellendi
  updatedAt: number;
}

const STORAGE_KEY = "signal-stats-v1";
const CHANGE_EVENT = "signal-stats-changed";
const MIN_UPDATE_GAP_MS = 5 * 60_000;
const MAX_ENTRIES = 200;

export function loadStats(): SignalStatEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SignalStatEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveStats(list: SignalStatEntry[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, MAX_ENTRIES)));
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // depolama kapalı
  }
}

export function subscribeStats(cb: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(CHANGE_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

export function clearStats(): void {
  saveStats([]);
}

/** Aynı coin/zaman dilimi için en fazla 5 dakikada bir kaydeder. */
export function recordBacktest(
  symbol: string,
  interval: string,
  report: SignalBacktestReport
): void {
  if (typeof window === "undefined" || report.totalTrades <= 0) return;
  const key = `${symbol}|${interval}`;
  const now = Date.now();
  const list = loadStats();
  const prev = list.find((e) => e.key === key);
  if (prev && now - prev.updatedAt < MIN_UPDATE_GAP_MS) return;

  const entry: SignalStatEntry = {
    key,
    symbol,
    interval,
    totalTrades: report.totalTrades,
    wins: report.wins,
    losses: report.losses,
    winRatePct: report.winRatePct,
    netReturnPct: report.netReturnPct,
    profitFactor: Number.isFinite(report.profitFactor) ? report.profitFactor : 99,
    maxDrawdownPct: report.maxDrawdownPct,
    samples: (prev?.samples ?? 0) + 1,
    updatedAt: now,
  };
  saveStats([entry, ...list.filter((e) => e.key !== key)]);
}

export interface StatsSummary {
  entries: number;
  totalTrades: number;
  wins: number;
  winRatePct: number;
  avgNetReturnPct: number;
}

export function summarize(list: SignalStatEntry[]): StatsSummary {
  const totalTrades = list.reduce((s, e) => s + e.totalTrades, 0);
  const wins = list.reduce((s, e) => s + e.wins, 0);
  return {
    entries: list.length,
    totalTrades,
    wins,
    winRatePct: totalTrades > 0 ? (wins / totalTrades) * 100 : 0,
    avgNetReturnPct: list.length > 0 ? list.reduce((s, e) => s + e.netReturnPct, 0) / list.length : 0,
  };
}

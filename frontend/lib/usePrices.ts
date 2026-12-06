"use client";

import { useEffect, useMemo, useState } from "react";

interface PricesResponse {
  prices: Record<string, number>;
  stale: boolean;
}

/** Verilen sembollerin canlı fiyatlarını /api/market/prices proxy'sinden periyodik çeker. */
export function usePrices(symbols: string[], intervalMs = 10_000): Record<string, number> {
  const [prices, setPrices] = useState<Record<string, number>>({});
  const key = useMemo(() => Array.from(new Set(symbols)).sort().join(","), [symbols]);

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    const controller = new AbortController();

    const load = async () => {
      try {
        const res = await fetch(`/api/market/prices?symbols=${encodeURIComponent(key)}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = (await res.json()) as PricesResponse;
        if (!cancelled) setPrices((prev) => ({ ...prev, ...data.prices }));
      } catch {
        // ağ hatası: son bilinen fiyatlar kalır
      }
    };

    void load();
    const timer = window.setInterval(load, intervalMs);
    return () => {
      cancelled = true;
      controller.abort();
      window.clearInterval(timer);
    };
  }, [key, intervalMs]);

  return prices;
}

export function normalizeSymbol(input: string): string {
  const s = input.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!s) return "";
  return s.endsWith("USDT") ? s : `${s}USDT`;
}

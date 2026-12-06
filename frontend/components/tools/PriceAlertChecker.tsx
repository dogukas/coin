"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { activeSymbols, evaluateAlerts, loadAlerts, subscribeAlerts } from "@/lib/priceAlerts";
import { showSystemNotification } from "@/lib/radarNotify";
import { formatPrice } from "@/lib/utils";

interface PricesResponse {
  prices: Record<string, number>;
}

const CHECK_MS = 10_000;

/** Tüm sayfalarda çalışan arka plan fiyat alarmı denetçisi (UI üretmez). */
export default function PriceAlertChecker() {
  const symbolsRef = useRef<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    const refreshSymbols = () => {
      symbolsRef.current = activeSymbols(loadAlerts());
    };

    const check = async () => {
      if (symbolsRef.current.length === 0) return;
      try {
        const res = await fetch(
          `/api/market/prices?symbols=${encodeURIComponent(symbolsRef.current.join(","))}`,
          { signal: controller.signal }
        );
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as PricesResponse;
        const { fired } = evaluateAlerts(data.prices, Date.now());
        for (const r of fired) {
          const base = r.symbol.replace("USDT", "");
          const title = `🔔 ${base} ${r.direction === "above" ? "yukarı" : "aşağı"} hedefe ulaştı`;
          const body = `Hedef $${formatPrice(r.target)} • Güncel $${formatPrice(r.triggeredPrice ?? r.target)}`;
          toast.success(title, { description: body, duration: 10000 });
          void showSystemNotification(title, body, `price-alert-${r.id}`);
        }
        if (fired.length > 0) refreshSymbols();
      } catch {
        // ağ hatası: sonraki turda tekrar denenir
      }
    };

    refreshSymbols();
    void check();
    const timer = window.setInterval(check, CHECK_MS);
    const unsubscribe = subscribeAlerts(refreshSymbols);

    return () => {
      cancelled = true;
      controller.abort();
      window.clearInterval(timer);
      unsubscribe();
    };
  }, []);

  return null;
}

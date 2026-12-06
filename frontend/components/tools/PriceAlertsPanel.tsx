"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Bell, BellRing, BellOff, Trash2, TrendingUp, TrendingDown, Plus, CheckCircle2 } from "lucide-react";
import {
  addAlert,
  clearTriggered,
  loadAlerts,
  removeAlert,
  subscribeAlerts,
  type AlertDirection,
  type PriceAlertRule,
} from "@/lib/priceAlerts";
import { normalizeSymbol, usePrices } from "@/lib/usePrices";
import { enableNotifications, getNotifyPermission, type NotifyPermission } from "@/lib/radarNotify";
import { formatPrice } from "@/lib/utils";

export default function PriceAlertsPanel() {
  const [rules, setRules] = useState<PriceAlertRule[]>([]);
  const [symbolInput, setSymbolInput] = useState("BTC");
  const [direction, setDirection] = useState<AlertDirection>("above");
  const [targetInput, setTargetInput] = useState("");
  const [perm, setPerm] = useState<NotifyPermission>("default");

  useEffect(() => {
    const sync = () => setRules(loadAlerts());
    sync();
    setPerm(getNotifyPermission());
    return subscribeAlerts(sync);
  }, []);

  const active = useMemo(() => rules.filter((r) => r.triggeredAt === undefined), [rules]);
  const done = useMemo(() => rules.filter((r) => r.triggeredAt !== undefined), [rules]);

  const symbolsForPrices = useMemo(
    () => [...rules.map((r) => r.symbol), normalizeSymbol(symbolInput)].filter(Boolean),
    [rules, symbolInput]
  );
  const prices = usePrices(symbolsForPrices);
  const formSymbol = normalizeSymbol(symbolInput);
  const formPrice = prices[formSymbol];

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const target = parseFloat(targetInput.replace(",", "."));
    if (!formSymbol || !Number.isFinite(target) || target <= 0) {
      toast.error("Geçerli bir coin ve hedef fiyat girin.");
      return;
    }
    if (formPrice !== undefined) {
      if (direction === "above" && target <= formPrice) {
        toast.error("Yukarı alarm için hedef, güncel fiyattan yüksek olmalı.");
        return;
      }
      if (direction === "below" && target >= formPrice) {
        toast.error("Aşağı alarm için hedef, güncel fiyattan düşük olmalı.");
        return;
      }
    }
    addAlert(formSymbol, direction, target);
    setTargetInput("");
    toast.success(`${formSymbol.replace("USDT", "")} alarmı kuruldu`);
  };

  const askPermission = async () => {
    const p = await enableNotifications();
    setPerm(p);
    if (p === "granted") toast.success("Bildirimler açıldı");
    else if (p === "ios-install-needed") toast.warning("iPhone'da önce siteyi Ana Ekrana ekleyin.");
    else if (p === "denied") toast.error("Bildirim izni reddedildi; tarayıcı ayarlarından açın.");
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Bildirim izni */}
      {perm !== "granted" && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-200">
          <span className="flex items-center gap-2">
            <BellOff size={14} /> Uygulama kapalıyken/arka plandayken bildirim almak için izin verin.
          </span>
          <button
            type="button"
            onClick={() => void askPermission()}
            className="px-3 py-1.5 rounded-lg bg-amber-500/25 border border-amber-400/40 font-bold hover:bg-amber-500/35"
          >
            Bildirimleri Aç
          </button>
        </div>
      )}

      {/* Yeni alarm formu */}
      <form
        onSubmit={submit}
        className="rounded-2xl border border-[var(--line)] bg-gradient-to-br from-[var(--card-2)] to-[var(--card)] p-4 flex flex-col gap-3"
      >
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--ink-dim)]">
          <Bell size={14} className="text-emerald-400" /> Yeni Fiyat Alarmı
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-[1fr_auto_1fr_auto] gap-2 items-end">
          <label className="flex flex-col gap-1 col-span-1">
            <span className="text-[10px] uppercase text-gray-500">Coin</span>
            <input
              value={symbolInput}
              onChange={(e) => setSymbolInput(e.target.value)}
              placeholder="BTC"
              className="bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm font-mono uppercase focus:outline-none focus:border-emerald-500/50"
            />
          </label>
          <div className="flex flex-col gap-1 col-span-1">
            <span className="text-[10px] uppercase text-gray-500">Yön</span>
            <div className="flex rounded-lg border border-white/10 bg-black/30 p-0.5">
              <button
                type="button"
                onClick={() => setDirection("above")}
                className={`flex-1 flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-bold ${
                  direction === "above" ? "bg-emerald-500/20 text-emerald-300" : "text-gray-400"
                }`}
              >
                <TrendingUp size={12} /> Üstüne
              </button>
              <button
                type="button"
                onClick={() => setDirection("below")}
                className={`flex-1 flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-bold ${
                  direction === "below" ? "bg-rose-500/20 text-rose-300" : "text-gray-400"
                }`}
              >
                <TrendingDown size={12} /> Altına
              </button>
            </div>
          </div>
          <label className="flex flex-col gap-1 col-span-1">
            <span className="text-[10px] uppercase text-gray-500">
              Hedef ($){formPrice !== undefined ? ` • şu an ${formatPrice(formPrice)}` : ""}
            </span>
            <input
              value={targetInput}
              onChange={(e) => setTargetInput(e.target.value)}
              inputMode="decimal"
              placeholder="0.00"
              className="bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-emerald-500/50"
            />
          </label>
          <button
            type="submit"
            className="col-span-1 flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-extrabold"
          >
            <Plus size={14} /> Alarm Kur
          </button>
        </div>
      </form>

      {/* Aktif alarmlar */}
      <section className="flex flex-col gap-2">
        <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-dim)] flex items-center gap-2">
          <BellRing size={13} className="text-emerald-400" /> Aktif Alarmlar ({active.length})
        </h3>
        {active.length === 0 ? (
          <div className="rounded-xl border border-white/5 bg-[#0d0e12] p-6 text-center text-xs text-gray-500">
            Henüz aktif alarm yok. Yukarıdan bir hedef fiyat belirleyin.
          </div>
        ) : (
          active.map((r) => {
            const price = prices[r.symbol];
            const dist = price !== undefined ? ((r.target - price) / price) * 100 : null;
            return (
              <div
                key={r.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-[#0d0e12] px-3.5 py-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-white">{r.symbol.replace("USDT", "")}</span>
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                        r.direction === "above"
                          ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
                          : "bg-rose-500/10 text-rose-300 border-rose-500/30"
                      }`}
                    >
                      {r.direction === "above" ? "≥" : "≤"} ${formatPrice(r.target)}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-gray-400 tabular-nums mt-0.5">
                    Şu an: {price !== undefined ? `$${formatPrice(price)}` : "—"}
                    {dist !== null && (
                      <span className="ml-2 text-gray-500">
                        ({dist >= 0 ? "+" : ""}
                        {dist.toFixed(2)}% uzakta)
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => removeAlert(r.id)}
                  className="p-2 rounded-lg bg-white/5 hover:bg-rose-500/20 text-gray-400 hover:text-rose-300"
                  aria-label="Alarmı sil"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            );
          })
        )}
      </section>

      {/* Tetiklenenler */}
      {done.length > 0 && (
        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-dim)] flex items-center gap-2">
              <CheckCircle2 size={13} className="text-sky-400" /> Tetiklenenler ({done.length})
            </h3>
            <button
              type="button"
              onClick={() => clearTriggered()}
              className="text-[11px] text-gray-500 hover:text-rose-400 flex items-center gap-1"
            >
              <Trash2 size={11} /> Temizle
            </button>
          </div>
          {done.map((r) => (
            <div
              key={r.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-sky-500/15 bg-sky-500/[0.04] px-3.5 py-2.5 text-xs"
            >
              <span className="font-bold text-white">{r.symbol.replace("USDT", "")}</span>
              <span className="font-mono text-gray-300 tabular-nums">
                {r.direction === "above" ? "≥" : "≤"} ${formatPrice(r.target)} → ${formatPrice(r.triggeredPrice ?? r.target)}
              </span>
              <span className="text-[10px] text-gray-500">
                {r.triggeredAt ? new Date(r.triggeredAt).toLocaleString("tr-TR") : ""}
              </span>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

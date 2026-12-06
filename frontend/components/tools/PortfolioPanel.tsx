"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2, TrendingUp, TrendingDown, Wallet } from "lucide-react";
import {
  buildView,
  loadHoldings,
  removeHolding,
  subscribeHoldings,
  upsertHolding,
  type Holding,
} from "@/lib/portfolio";
import { normalizeSymbol, usePrices } from "@/lib/usePrices";
import { formatPrice } from "@/lib/utils";

function usd(n: number): string {
  return `$${n.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`;
}

function pct(n: number): string {
  return `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`;
}

export default function PortfolioPanel() {
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [symbolInput, setSymbolInput] = useState("");
  const [qtyInput, setQtyInput] = useState("");
  const [costInput, setCostInput] = useState("");

  useEffect(() => {
    const sync = () => setHoldings(loadHoldings());
    sync();
    return subscribeHoldings(sync);
  }, []);

  const symbols = useMemo(
    () => [...holdings.map((h) => h.symbol), normalizeSymbol(symbolInput)].filter(Boolean),
    [holdings, symbolInput]
  );
  const prices = usePrices(symbols);
  const formSymbol = normalizeSymbol(symbolInput);

  const views = useMemo(() => holdings.map((h) => buildView(h, prices[h.symbol])), [holdings, prices]);

  const totals = useMemo(() => {
    let value = 0;
    let cost = 0;
    for (const v of views) {
      cost += v.cost;
      if (v.value !== null) value += v.value;
      else value += v.cost; // fiyat gelene kadar maliyetle say
    }
    const pnl = value - cost;
    return { value, cost, pnl, pnlPct: cost > 0 ? (pnl / cost) * 100 : 0 };
  }, [views]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = parseFloat(qtyInput.replace(",", "."));
    const livePrice = prices[formSymbol];
    const cost = costInput.trim() === "" ? livePrice : parseFloat(costInput.replace(",", "."));
    if (!formSymbol || !Number.isFinite(qty) || qty <= 0) {
      toast.error("Geçerli bir coin ve miktar girin.");
      return;
    }
    if (cost === undefined || !Number.isFinite(cost) || cost <= 0) {
      toast.error("Ortalama maliyet girin (güncel fiyat henüz alınamadı).");
      return;
    }
    upsertHolding(formSymbol, qty, cost);
    setQtyInput("");
    setCostInput("");
    setSymbolInput("");
    toast.success(`${formSymbol.replace("USDT", "")} portföye eklendi`);
  };

  const isUp = totals.pnl >= 0;

  return (
    <div className="flex flex-col gap-4">
      {/* Özet */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
        <div className="rounded-xl border border-white/5 bg-[#0d0e12] p-3.5">
          <div className="text-[10px] uppercase tracking-wider text-gray-500">Toplam Değer</div>
          <div className="font-mono text-lg sm:text-xl font-bold tabular-nums">{usd(totals.value)}</div>
        </div>
        <div className="rounded-xl border border-white/5 bg-[#0d0e12] p-3.5">
          <div className="text-[10px] uppercase tracking-wider text-gray-500">Toplam Maliyet</div>
          <div className="font-mono text-lg sm:text-xl font-bold tabular-nums text-gray-300">{usd(totals.cost)}</div>
        </div>
        <div className="rounded-xl border border-white/5 bg-[#0d0e12] p-3.5">
          <div className="text-[10px] uppercase tracking-wider text-gray-500">Kâr / Zarar</div>
          <div
            className={`font-mono text-lg sm:text-xl font-bold tabular-nums flex items-center gap-1 ${
              isUp ? "text-emerald-400" : "text-rose-400"
            }`}
          >
            {isUp ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
            {usd(totals.pnl)}
          </div>
        </div>
        <div className="rounded-xl border border-white/5 bg-[#0d0e12] p-3.5">
          <div className="text-[10px] uppercase tracking-wider text-gray-500">Getiri</div>
          <div className={`font-mono text-lg sm:text-xl font-bold tabular-nums ${isUp ? "text-emerald-400" : "text-rose-400"}`}>
            {pct(totals.pnlPct)}
          </div>
        </div>
      </div>

      {/* Ekleme formu */}
      <form
        onSubmit={submit}
        className="rounded-2xl border border-[var(--line)] bg-gradient-to-br from-[var(--card-2)] to-[var(--card)] p-4 flex flex-col gap-3"
      >
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--ink-dim)]">
          <Wallet size={14} className="text-emerald-400" /> Varlık Ekle
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase text-gray-500">Coin</span>
            <input
              value={symbolInput}
              onChange={(e) => setSymbolInput(e.target.value)}
              placeholder="ETH"
              className="bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm font-mono uppercase focus:outline-none focus:border-emerald-500/50"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase text-gray-500">Miktar</span>
            <input
              value={qtyInput}
              onChange={(e) => setQtyInput(e.target.value)}
              inputMode="decimal"
              placeholder="0.5"
              className="bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-emerald-500/50"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase text-gray-500">
              Ort. Maliyet ($){prices[formSymbol] !== undefined ? ` • boşsa ${formatPrice(prices[formSymbol])}` : ""}
            </span>
            <input
              value={costInput}
              onChange={(e) => setCostInput(e.target.value)}
              inputMode="decimal"
              placeholder="güncel fiyat"
              className="bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-emerald-500/50"
            />
          </label>
          <button
            type="submit"
            className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-extrabold"
          >
            <Plus size={14} /> Ekle
          </button>
        </div>
      </form>

      {/* Varlık listesi */}
      {views.length === 0 ? (
        <div className="rounded-xl border border-white/5 bg-[#0d0e12] p-8 text-center text-xs text-gray-500">
          Portföyünüz boş. Aynı coini tekrar eklerseniz ortalama maliyet otomatik hesaplanır.
          <div className="mt-1 text-[10px] text-gray-600">Veriler yalnızca bu cihazda saklanır.</div>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {views
            .slice()
            .sort((a, b) => (b.value ?? b.cost) - (a.value ?? a.cost))
            .map((v) => {
              const up = (v.pnl ?? 0) >= 0;
              const share = totals.value > 0 ? ((v.value ?? v.cost) / totals.value) * 100 : 0;
              return (
                <div key={v.id} className="rounded-xl border border-white/5 bg-[#0d0e12] p-3.5 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-bold text-sm text-white">{v.symbol.replace("USDT", "")}</span>
                      <span className="text-[10px] text-gray-500 font-mono tabular-nums">
                        {v.qty.toLocaleString("en-US", { maximumSignificantDigits: 8 })} adet
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="text-right">
                        <div className="font-mono text-sm font-bold tabular-nums">
                          {v.value !== null ? usd(v.value) : "—"}
                        </div>
                        <div
                          className={`font-mono text-[11px] font-bold tabular-nums ${
                            v.pnl === null ? "text-gray-500" : up ? "text-emerald-400" : "text-rose-400"
                          }`}
                        >
                          {v.pnl !== null && v.pnlPct !== null ? `${usd(v.pnl)} (${pct(v.pnlPct)})` : "fiyat bekleniyor"}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeHolding(v.id)}
                        className="p-2 rounded-lg bg-white/5 hover:bg-rose-500/20 text-gray-400 hover:text-rose-300"
                        aria-label="Varlığı sil"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono text-gray-500 tabular-nums">
                    <span>Maliyet ${formatPrice(v.avgCost)}</span>
                    <span>Güncel {v.price !== null ? `$${formatPrice(v.price)}` : "—"}</span>
                    <span>Pay %{share.toFixed(1)}</span>
                  </div>
                  <div className="h-1 rounded-full bg-white/5 overflow-hidden">
                    <div className="h-full bg-emerald-400/70" style={{ width: `${Math.min(100, share)}%` }} />
                  </div>
                </div>
              );
            })}
        </div>
      )}
    </div>
  );
}

// Portföy — localStorage tabanlı. Veri yalnızca kullanıcının cihazında kalır.

export interface Holding {
  id: string;
  symbol: string; // BTCUSDT
  qty: number;
  avgCost: number; // USDT cinsinden ortalama maliyet
  addedAt: number;
}

const STORAGE_KEY = "portfolio-v1";
const CHANGE_EVENT = "portfolio-changed";

export function loadHoldings(): Holding[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Holding[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHoldings(list: Holding[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // depolama kapalı
  }
}

export function subscribeHoldings(cb: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(CHANGE_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

/** Aynı sembol varsa ağırlıklı ortalama maliyetle birleştirir. */
export function upsertHolding(symbol: string, qty: number, avgCost: number): Holding[] {
  const list = loadHoldings();
  const existing = list.find((h) => h.symbol === symbol);
  let next: Holding[];
  if (existing) {
    const totalQty = existing.qty + qty;
    const totalCost = existing.qty * existing.avgCost + qty * avgCost;
    next = list.map((h) =>
      h.id === existing.id ? { ...h, qty: totalQty, avgCost: totalCost / totalQty } : h
    );
  } else {
    next = [{ id: `${symbol}-${Date.now()}`, symbol, qty, avgCost, addedAt: Date.now() }, ...list];
  }
  saveHoldings(next);
  return next;
}

export function removeHolding(id: string): Holding[] {
  const next = loadHoldings().filter((h) => h.id !== id);
  saveHoldings(next);
  return next;
}

export interface HoldingView extends Holding {
  price: number | null;
  value: number | null;
  cost: number;
  pnl: number | null;
  pnlPct: number | null;
}

export function buildView(h: Holding, price: number | undefined): HoldingView {
  const cost = h.qty * h.avgCost;
  if (price === undefined) {
    return { ...h, price: null, value: null, cost, pnl: null, pnlPct: null };
  }
  const value = h.qty * price;
  const pnl = value - cost;
  return { ...h, price, value, cost, pnl, pnlPct: cost > 0 ? (pnl / cost) * 100 : 0 };
}

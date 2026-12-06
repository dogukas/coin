// Kullanıcı tanımlı fiyat alarmları — localStorage tabanlı, tek seferlik tetiklenir.

export type AlertDirection = "above" | "below";

export interface PriceAlertRule {
  id: string;
  symbol: string; // BTCUSDT
  direction: AlertDirection;
  target: number;
  createdAt: number;
  triggeredAt?: number;
  triggeredPrice?: number;
}

const STORAGE_KEY = "price-alerts-v1";
const CHANGE_EVENT = "price-alerts-changed";
const MAX_RULES = 100;

export function loadAlerts(): PriceAlertRule[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as PriceAlertRule[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveAlerts(rules: PriceAlertRule[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(rules.slice(0, MAX_RULES)));
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // depolama dolu / kapalı
  }
}

export function subscribeAlerts(cb: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(CHANGE_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

export function addAlert(
  symbol: string,
  direction: AlertDirection,
  target: number
): PriceAlertRule[] {
  const rule: PriceAlertRule = {
    id: `${symbol}-${direction}-${target}-${Date.now()}`,
    symbol,
    direction,
    target,
    createdAt: Date.now(),
  };
  const next = [rule, ...loadAlerts()];
  saveAlerts(next);
  return next;
}

export function removeAlert(id: string): PriceAlertRule[] {
  const next = loadAlerts().filter((r) => r.id !== id);
  saveAlerts(next);
  return next;
}

export function clearTriggered(): PriceAlertRule[] {
  const next = loadAlerts().filter((r) => r.triggeredAt === undefined);
  saveAlerts(next);
  return next;
}

export function activeSymbols(rules: PriceAlertRule[]): string[] {
  return Array.from(new Set(rules.filter((r) => r.triggeredAt === undefined).map((r) => r.symbol)));
}

/** Aktif kuralları fiyatlarla karşılaştırır; tetiklenenleri işaretleyip döner. */
export function evaluateAlerts(
  prices: Record<string, number>,
  now: number
): { updated: PriceAlertRule[]; fired: PriceAlertRule[] } {
  const rules = loadAlerts();
  const fired: PriceAlertRule[] = [];
  const updated = rules.map((r) => {
    if (r.triggeredAt !== undefined) return r;
    const price = prices[r.symbol];
    if (price === undefined) return r;
    const hit = r.direction === "above" ? price >= r.target : price <= r.target;
    if (!hit) return r;
    const done: PriceAlertRule = { ...r, triggeredAt: now, triggeredPrice: price };
    fired.push(done);
    return done;
  });
  if (fired.length > 0) saveAlerts(updated);
  return { updated, fired };
}

"use client";

// CoinBrowser — tabbed market explorer with Popular, Gainers, Losers, and Search
// Fetches all USDT pairs from Binance via backend API

import { useEffect, useState, useMemo, useCallback, useRef } from "react";
import { useDashboardStore } from "@/lib/store";
import { formatPrice, API_URL } from "@/lib/utils";
import type { MarketCoin, MarketOverview } from "@/lib/utils";
import {
  Search,
  TrendingUp,
  TrendingDown,
  Flame,
  ChevronRight,
  Loader2,
  BarChart3,
  RefreshCw,
  Star,
} from "lucide-react";

type TabKey = "popular" | "favorites" | "strong_buys" | "gainers" | "losers";

const TABS: { key: TabKey; label: string; icon: React.ReactNode }[] = [
  { key: "popular", label: "Popüler", icon: <Flame size={13} /> },
  { key: "favorites", label: "Favori", icon: <Star size={12} className="text-amber-400 fill-amber-400" /> },
  { key: "strong_buys", label: "🔥 Güçlü Al", icon: <TrendingUp size={13} className="text-emerald-400" /> },
  { key: "gainers", label: "Yükselen", icon: <TrendingUp size={13} /> },
  { key: "losers", label: "Düşen", icon: <TrendingDown size={13} /> },
];

export default function CoinBrowser({
  onSelectCoin,
}: {
  onSelectCoin?: () => void;
} = {}) {
  const [overview, setOverview] = useState<MarketOverview | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>("popular");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<MarketCoin[]>([]);
  const [strongBuys, setStrongBuys] = useState<MarketCoin[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [logoMap, setLogoMap] = useState<Record<string, string>>({});
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const activeSymbol = useDashboardStore((s) => s.activeSymbol);
  const setSymbol = useDashboardStore((s) => s.setSymbol);
  const favoriteSymbols = useDashboardStore((s) => s.favoriteSymbols);
  const toggleFavoriteSymbol = useDashboardStore((s) => s.toggleFavoriteSymbol);

  // Ctrl+K / Cmd+K klavye kısayolu ile anında coin arama kutusuna odaklan
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Fetch logo map once
  useEffect(() => {
    fetch("/api/market/coingecko/logo-map")
      .then((res) => (res.ok ? res.json() : {}))
      .then((data) => setLogoMap(data))
      .catch(() => {});
  }, []);

  // Fetch market overview
  const fetchOverview = useCallback(async () => {
    try {
      const urls = [
        "/api/market/overview?limit=30",
        ...(API_URL ? [`${API_URL}/api/market/overview?limit=30`] : []),
      ];
      for (const u of urls) {
        try {
          const res = await fetch(u);
          if (!res.ok) continue;
          const data: MarketOverview = await res.json();
          if (data && Array.isArray(data.popular) && data.popular.length > 0) {
            setOverview(data);
            setLastUpdated(new Date());
            break;
          }
        } catch {
          // try next
        }
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOverview();
    const interval = setInterval(fetchOverview, 60000); // Refresh every 60s
    return () => clearInterval(interval);
  }, [fetchOverview]);

  const fetchStrongBuys = useCallback(async () => {
    try {
      setIsLoading(true);
      const urls = [
        "/api/market/strong-buys?limit=20",
        ...(API_URL ? [`${API_URL}/api/market/strong-buys?limit=20`] : []),
      ];
      for (const u of urls) {
        try {
          const res = await fetch(u);
          if (!res.ok) continue;
          const data = await res.json();
          const list: MarketCoin[] = Array.isArray(data) ? data : data?.signals || [];
          if (list.length > 0) {
            setStrongBuys(list);
            break;
          }
        } catch {
          // try next
        }
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Fetch strong buys when tab is selected
  useEffect(() => {
    if (activeTab === "strong_buys" && strongBuys.length === 0) {
      fetchStrongBuys();
    }
  }, [activeTab, fetchStrongBuys, strongBuys.length]);

  // Search with debounce
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);

    searchTimeoutRef.current = setTimeout(async () => {
      try {
        const urls = [
          `/api/market/search?q=${encodeURIComponent(searchQuery)}&limit=20`,
          ...(API_URL
            ? [`${API_URL}/api/market/search?q=${encodeURIComponent(searchQuery)}&limit=20`]
            : []),
        ];
        for (const u of urls) {
          try {
            const res = await fetch(u);
            if (!res.ok) continue;
            const data = await res.json();
            const list: MarketCoin[] = Array.isArray(data) ? data : data?.results || [];
            setSearchResults(list);
            break;
          } catch {
            // try next
          }
        }
      } finally {
        setIsSearching(false);
      }
    }, 300);

    return () => {
      if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    };
  }, [searchQuery]);

  // Current display list
  const displayCoins = useMemo(() => {
    if (searchQuery.trim()) return searchResults;
    if (activeTab === "strong_buys") return strongBuys;
    if (!overview) return [];
    if (activeTab === "favorites") {
      const pool = new Map<string, MarketCoin>();
      for (const c of [...overview.popular, ...overview.gainers, ...overview.losers, ...strongBuys]) {
        pool.set(c.symbol, c);
      }
      return favoriteSymbols
        .map((sym) => pool.get(sym))
        .filter((c): c is MarketCoin => Boolean(c));
    }
    switch (activeTab) {
      case "popular":
        return overview.popular;
      case "gainers":
        return overview.gainers;
      case "losers":
        return overview.losers;
      default:
        return [];
    }
  }, [searchQuery, searchResults, overview, activeTab, strongBuys, favoriteSymbols]);

  const handleSelectCoin = useCallback(
    (symbol: string) => {
      setSymbol(symbol);
      onSelectCoin?.();
    },
    [setSymbol, onSelectCoin]
  );

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="px-3 pt-3 pb-2">
        <div className="flex items-center justify-between mb-2.5">
          <div className="flex items-center gap-2">
            <BarChart3 size={14} className="text-emerald-400" />
            <span className="text-[11px] font-bold text-white uppercase tracking-wider">
              Piyasa
            </span>
            {overview && (
              <span className="text-[9px] text-gray-500 font-mono">
                {overview.total_count} coin
              </span>
            )}
          </div>
          <button
            onClick={() => {
              setIsLoading(true);
              fetchOverview();
            }}
            className="text-gray-500 hover:text-gray-300 transition-colors p-1 rounded-md hover:bg-white/5"
            title="Yenile"
          >
            <RefreshCw
              size={11}
              className={isLoading ? "animate-spin" : ""}
            />
          </button>
        </div>

        {/* Search bar */}
        <div className="relative mb-2.5">
          <Search
            size={13}
            className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-500"
          />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Coin ara... (BTC, DOGE, XRP)"
            className="w-full bg-white/[0.03] border border-white/5 rounded-lg pl-8 pr-14 py-2 text-xs text-white placeholder-gray-600 outline-none focus:border-emerald-500/40 transition-colors"
          />
          {isSearching ? (
            <Loader2
              size={12}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500 animate-spin"
            />
          ) : !searchQuery ? (
            <kbd className="hidden sm:inline-block absolute right-2 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[9px] font-mono text-gray-500 bg-white/[0.04] border border-white/10 rounded pointer-events-none">
              Ctrl+K
            </kbd>
          ) : null}
        </div>

        {/* Tabs (hidden during search) */}
        {!searchQuery.trim() && (
          <div className="flex overflow-x-auto no-scrollbar lg:flex-wrap gap-1 pb-0.5">
            {TABS.map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`
                  flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[10px] font-semibold shrink-0
                  transition-all duration-200 cursor-pointer whitespace-nowrap
                  ${
                    activeTab === tab.key
                      ? "bg-white/[0.08] text-white border border-white/10"
                      : "text-gray-500 hover:text-gray-300 hover:bg-white/[0.03] border border-transparent"
                  }
                `}
              >
                {tab.icon}
                {tab.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Coin list */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden px-1.5 pb-2 custom-scrollbar">
        {isLoading && !overview ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 size={20} className="text-gray-600 animate-spin" />
          </div>
        ) : displayCoins.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 text-gray-600">
            <Search size={20} className="mb-2 opacity-50" />
            <span className="text-[11px]">
              {searchQuery ? "Sonuç bulunamadı" : activeTab === "favorites" ? "Henüz favori coin eklenmedi" : "Veri yükleniyor..."}
            </span>
          </div>
        ) : (
          <div className="space-y-0.5">
            {displayCoins.map((coin) => (
              <CoinRow
                key={coin.symbol}
                coin={coin}
                logo={logoMap[coin.symbol]}
                isActive={coin.symbol === activeSymbol}
                isFavorite={favoriteSymbols.includes(coin.symbol)}
                onToggleFavorite={toggleFavoriteSymbol}
                onClick={handleSelectCoin}
              />
            ))}
          </div>
        )}
      </div>

      {/* Last updated footer */}
      {lastUpdated && (
        <div className="px-3 py-1.5 border-t border-white/5">
          <span className="text-[9px] text-gray-600 font-mono">
            Son: {lastUpdated.toLocaleTimeString("tr-TR")}
          </span>
        </div>
      )}
    </div>
  );
}

// ──────────────────────────────────────────────
// CoinRow Component
// ──────────────────────────────────────────────

function CoinRow({
  coin,
  logo,
  isActive,
  isFavorite,
  onToggleFavorite,
  onClick,
}: {
  coin: MarketCoin;
  logo?: string;
  isActive: boolean;
  isFavorite: boolean;
  onToggleFavorite: (symbol: string) => void;
  onClick: (symbol: string) => void;
}) {
  const baseName = coin.symbol.replace("USDT", "");
  const changeColor = coin.change_24h >= 0 ? "#00e676" : "#ef5350";
  const changeBg = coin.change_24h >= 0 ? "rgba(0, 230, 118, 0.08)" : "rgba(239, 83, 80, 0.08)";

  return (
    <div
      onClick={() => onClick(coin.symbol)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") onClick(coin.symbol);
      }}
      className={`
        w-full flex items-center gap-2 px-3 py-2 rounded-xl
        transition-all duration-300 cursor-pointer group relative overflow-hidden
        ${
          isActive
            ? "bg-gradient-to-r from-emerald-500/10 to-transparent border border-emerald-500/20 shadow-[inset_0_0_20px_rgba(16,185,129,0.05)]"
            : "hover:bg-white/5 border border-transparent hover:border-white/10"
        }
      `}
    >
      {/* Active Indicator Line */}
      {isActive && (
        <div className="absolute left-0 top-0 bottom-0 w-1 bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.8)]" />
      )}
      {/* Favorite Star Button */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleFavorite(coin.symbol);
        }}
        title={isFavorite ? "Favorilerden çıkar" : "Favorilere ekle"}
        className="p-0.5 rounded hover:bg-white/10 transition-colors flex-shrink-0 cursor-pointer"
      >
        <Star
          size={12}
          className={isFavorite ? "text-amber-400 fill-amber-400" : "text-gray-600 hover:text-gray-300"}
        />
      </button>
      {/* Coin logo / icon */}
      {logo ? (
        <img
          src={logo}
          alt={baseName}
          width={28}
          height={28}
          className="w-7 h-7 rounded-full flex-shrink-0 object-contain"
          onError={(e) => {
            (e.target as HTMLImageElement).style.display = "none";
          }}
        />
      ) : (
        <div
          className={`
            w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0
            text-[10px] font-bold
            ${isActive ? "bg-emerald-500/20 text-emerald-400" : "bg-white/[0.05] text-gray-400"}
          `}
        >
          {baseName.slice(0, 2)}
        </div>
      )}

      {/* Name + Symbol */}
      <div className="flex-1 min-w-0 text-left">
        <div className="flex items-center gap-1.5">
          <span
            className={`text-[11px] font-bold truncate ${
              isActive ? "text-white" : "text-gray-300 group-hover:text-white"
            }`}
          >
            {baseName}
          </span>
          <span className="text-[9px] text-gray-600">/USDT</span>
        </div>
        <div className="text-[9px] text-gray-600 font-mono tabular-nums">
          Vol: ${formatVolShort(coin.volume_usd)}
          {coin.buy_pressure_pct !== undefined && (
            <span className="ml-1.5 text-emerald-400 font-bold">
              %{coin.buy_pressure_pct} Alış
            </span>
          )}
        </div>
      </div>

      {/* Price */}
      <div className="text-right flex-shrink-0">
        <div className="text-[11px] font-bold text-white tabular-nums">
          ${formatPrice(coin.price)}
        </div>
        <div
          className="text-[10px] font-semibold tabular-nums px-1.5 py-0.5 rounded-md inline-block mt-0.5"
          style={{ color: changeColor, backgroundColor: changeBg }}
        >
          {coin.change_24h >= 0 ? "+" : ""}
          {coin.change_24h.toFixed(2)}%
        </div>
      </div>

      {/* Arrow */}
      <ChevronRight
        size={12}
        className={`flex-shrink-0 transition-all duration-200 ${
          isActive
            ? "text-emerald-400"
            : "text-gray-700 group-hover:text-gray-400"
        }`}
      />
    </div>
  );
}

// ──────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────

function formatVolShort(vol: number): string {
  if (vol >= 1_000_000_000) return `${(vol / 1_000_000_000).toFixed(1)}B`;
  if (vol >= 1_000_000) return `${(vol / 1_000_000).toFixed(1)}M`;
  if (vol >= 1_000) return `${(vol / 1_000).toFixed(0)}K`;
  return vol.toFixed(0);
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Globe, Flame, Compass } from "lucide-react";
import { useDashboardStore } from "@/lib/store";
import MacroRotationPanel from "@/components/intel/MacroRotationPanel";
import FundingMatrixPanel from "@/components/intel/FundingMatrixPanel";
import DexRadarPanel from "@/components/intel/DexRadarPanel";
import MobileBottomNav from "@/components/MobileBottomNav";

type IntelTab = "macro" | "funding" | "dex";

const TABS: Array<{ key: IntelTab; label: string; icon: typeof Globe }> = [
  { key: "macro", label: "Makro & Sektör", icon: Globe },
  { key: "funding", label: "Funding Matrisi", icon: Flame },
  { key: "dex", label: "DEX On-Chain", icon: Compass },
];

export default function IntelPage() {
  const router = useRouter();
  const setSymbol = useDashboardStore((s) => s.setSymbol);
  const [tab, setTab] = useState<IntelTab>("macro");

  const openCoinInTerminal = (symbol: string) => {
    setSymbol(symbol);
    router.push("/");
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#08090b] text-white">
      <header className="sticky top-0 z-20 flex items-center justify-between gap-2 px-3 sm:px-6 py-2.5 sm:py-3 border-b border-white/5 bg-[#08090b]/90 backdrop-blur-xl">
        <div className="flex items-center gap-2.5 min-w-0">
          <Link
            href="/"
            className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white transition-colors shrink-0"
            aria-label="Ana terminale dön"
          >
            <ArrowLeft size={16} />
          </Link>
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-400 via-indigo-500 to-violet-600 flex items-center justify-center shadow-lg shadow-indigo-500/20 shrink-0">
            <Globe size={15} />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-bold truncate">Piyasa İstihbarat Merkezi</h1>
            <p className="hidden sm:block text-[10px] text-gray-500 truncate">
              Makro Dominans · Vadeli Fonlama Matrisi · On-Chain DEX Radarı
            </p>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-5 flex flex-col gap-4">
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-white/5 border border-white/5">
          {TABS.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-[11px] sm:text-xs font-bold transition-all cursor-pointer ${
                  tab === t.key
                    ? "bg-indigo-500/20 text-indigo-200 border border-indigo-400/40 shadow-sm"
                    : "text-gray-400 hover:text-white"
                }`}
              >
                <Icon size={13} />
                <span className="truncate">{t.label}</span>
              </button>
            );
          })}
        </div>

        {tab === "macro" && <MacroRotationPanel onOpenCoin={openCoinInTerminal} />}
        {tab === "funding" && <FundingMatrixPanel onOpenCoin={openCoinInTerminal} />}
        {tab === "dex" && <DexRadarPanel />}
      </main>

      <MobileBottomNav />
    </div>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Bell, Target, Wallet } from "lucide-react";
import PortfolioPanel from "@/components/tools/PortfolioPanel";
import PriceAlertsPanel from "@/components/tools/PriceAlertsPanel";
import SignalAccuracyPanel from "@/components/tools/SignalAccuracyPanel";
import MobileBottomNav from "@/components/MobileBottomNav";

type Tab = "portfolio" | "alerts" | "accuracy";

const TABS: { key: Tab; label: string; icon: typeof Wallet }[] = [
  { key: "portfolio", label: "Portföy", icon: Wallet },
  { key: "alerts", label: "Alarmlar", icon: Bell },
  { key: "accuracy", label: "Sinyal Karnesi", icon: Target },
];

export default function PortfolioPage() {
  const [tab, setTab] = useState<Tab>("portfolio");

  return (
    <div className="min-h-screen flex flex-col bg-[#08090b] text-white">
      <header className="sticky top-0 z-20 flex items-center gap-2.5 px-3 sm:px-6 py-2.5 sm:py-3 border-b border-white/5 bg-[#08090b]/90 backdrop-blur-xl">
        <Link
          href="/"
          className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white transition-colors"
          aria-label="Ana sayfaya dön"
        >
          <ArrowLeft size={16} />
        </Link>
        <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-400 to-cyan-500 flex items-center justify-center">
          <Wallet size={15} />
        </div>
        <div className="min-w-0">
          <h1 className="text-sm font-bold truncate">Portföy &amp; Alarmlar</h1>
          <p className="hidden sm:block text-[10px] text-gray-500">
            Varlıklarını izle, fiyat alarmı kur, sinyal doğruluğunu ölç
          </p>
        </div>
      </header>

      <main className="flex-1 w-full max-w-4xl mx-auto px-3 sm:px-6 py-4 sm:py-5 flex flex-col gap-4">
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-white/5">
          {TABS.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  tab === t.key ? "bg-emerald-500/20 text-emerald-300" : "text-gray-400 hover:text-white"
                }`}
              >
                <Icon size={13} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {tab === "portfolio" && <PortfolioPanel />}
        {tab === "alerts" && <PriceAlertsPanel />}
        {tab === "accuracy" && <SignalAccuracyPanel />}
      </main>

      <MobileBottomNav />
    </div>
  );
}

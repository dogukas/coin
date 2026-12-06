"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Radar, LayoutGrid, Coins, Wallet } from "lucide-react";

interface NavItem {
  href: string;
  label: string;
  icon: typeof Home;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Terminal", icon: Home },
  { href: "/radar", label: "Pump Radar", icon: Radar },
  { href: "/screener", label: "Tarayıcı", icon: LayoutGrid },
  { href: "/mexc", label: "MEXC", icon: Coins },
  { href: "/portfolio", label: "Portföy", icon: Wallet },
];

export default function MobileBottomNav() {
  const pathname = usePathname();

  return (
    <>
      {/* Spacer so page content is never hidden behind fixed bottom nav on mobile */}
      <div className="sm:hidden h-[68px] shrink-0" aria-hidden="true" />

      <nav
        aria-label="Mobil alt menü"
        className="sm:hidden fixed bottom-0 left-0 right-0 z-50 bg-[#08090b]/95 backdrop-blur-xl border-t border-white/10 grid grid-cols-5 items-center px-1 pt-1.5 safe-area-bottom shadow-[0_-8px_30px_rgba(0,0,0,0.65)]"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive =
            item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl transition-colors ${
                isActive
                  ? "text-emerald-400"
                  : "text-gray-400 hover:text-gray-200 active:bg-white/5"
              }`}
            >
              {isActive && (
                <span className="absolute top-0 left-1/2 -translate-x-1/2 w-6 h-0.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
              )}
              <Icon
                size={18}
                className={
                  item.href === "/radar" && isActive ? "animate-pulse" : ""
                }
              />
              <span className="text-[10px] font-semibold tracking-tight leading-tight">
                {item.label}
              </span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}


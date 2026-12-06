import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import "./globals.css";
import ClientProviders from "@/components/ClientProviders";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: "#08090b",
};

export const metadata: Metadata = {
  title: "Crypto Signal Dashboard | Pump Radar & Canlı Analiz",
  description:
    "Canlı kripto para analizi, Pump Radar erken birikim tarayıcısı ve anlık mobil/masaüstü sinyal bildirimleri.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Pump Radar",
  },
  icons: {
    icon: "/icon-192.png",
    apple: "/icon-192.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr" className="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600;700&family=Sora:wght@400;600;700&family=IBM+Plex+Mono:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans antialiased bg-mesh text-white min-h-screen overflow-x-hidden selection:bg-emerald-500/30">
        {/* Background effects */}
        <div className="fixed inset-0 pointer-events-none z-0">
          <div className="absolute inset-0 bg-grid opacity-30 mix-blend-overlay" />
          <div className="absolute top-0 inset-x-0 h-[800px] bg-gradient-to-b from-emerald-500/5 via-transparent to-transparent opacity-60" />
        </div>

        {/* Content */}
        <div className="relative z-10">{children}</div>
        
        {/* Toast Notifications */}
        <Toaster position="bottom-right" theme="dark" richColors />
        
        {/* Global Client-side Providers (Pump Alerts etc.) */}
        <ClientProviders />
      </body>
    </html>
  );
}

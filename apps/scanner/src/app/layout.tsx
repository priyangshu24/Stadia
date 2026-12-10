import type { Metadata, Viewport } from "next";
import { Inter, Sora } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const sora = Sora({ subsets: ["latin"], variable: "--font-sora", display: "swap", weight: ["500", "600", "700"] });

export const metadata: Metadata = { title: "STADIA Gate Scanner", description: "Gate staff scanner for STADIA (test mode).", robots: { index: false, follow: false } };
export const viewport: Viewport = { themeColor: "#07090c", colorScheme: "dark", width: "device-width", initialScale: 1, maximumScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`dark ${inter.variable} ${sora.variable}`}>
      <body className="min-h-dvh bg-bg text-fg antialiased">
        <div role="note" className="flex h-7 items-center justify-center border-b border-dashed border-warn/40 bg-warn/10 text-[11px] font-semibold uppercase tracking-wider text-warn">Test mode · demo events</div>
        {children}
      </body>
    </html>
  );
}

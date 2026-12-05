import type { Metadata, Viewport } from "next";
import { Archivo, Geist } from "next/font/google";
import "./globals.css";

const text = Geist({ variable: "--font-geist", subsets: ["latin"] });
const display = Archivo({ variable: "--font-archivo", subsets: ["latin"], weight: ["600", "700"] });

export const metadata: Metadata = { title: "TravelClaim", description: "Travel claims from your run sheet" };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f4f6f9" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-AU" className={`${text.variable} ${display.variable}`}>
      <body className="min-h-dvh font-sans">{children}</body>
    </html>
  );
}

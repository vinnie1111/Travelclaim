import type { Metadata, Viewport } from "next";
import { Archivo, Geist } from "next/font/google";
import "./globals.css";

const text = Geist({ variable: "--font-geist", subsets: ["latin"] });
const display = Archivo({ variable: "--font-archivo", subsets: ["latin"], weight: ["600", "700", "800"] });

export const metadata: Metadata = {
  title: "TravelClaim",
  description: "Travel claims from your run sheet",
  manifest: "/manifest.webmanifest",
  // Lets subbies add it to the iPhone home screen and open it like an app (no Safari bars).
  appleWebApp: { capable: true, title: "TravelClaim", statusBarStyle: "default" },
  other: { "apple-mobile-web-app-capable": "yes" },
  icons: { icon: [{ url: "/icons/icon-192.png?v=2", sizes: "192x192" }], apple: [{ url: "/icons/apple-touch-icon.png?v=2", sizes: "180x180" }] },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f2f4f7" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-AU" className={`${text.variable} ${display.variable}`}>
      <body className="min-h-dvh font-sans">
        {/* Android/Chrome fires its install prompt early, before the app loads: keep it for the "Add to Home Screen" pop-up. */}
        <script dangerouslySetInnerHTML={{ __html: `addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__tcInstall=e})` }} />
        {children}
      </body>
    </html>
  );
}

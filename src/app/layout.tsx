import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { StoreProvider } from "@/components/store-provider";
import { Header } from "@/components/header";
import { CartDrawer } from "@/components/cart-drawer";
import { Footer } from "@/components/footer";
import { CookieBanner } from "@/components/cookie-banner";

const display = localFont({
  src: "./fonts/cormorant-garamond-latin.woff2",
  variable: "--font-display",
  weight: "500 600",
  style: "normal",
  display: "swap",
});

const sans = localFont({
  src: "./fonts/dm-sans-latin.woff2",
  variable: "--font-sans",
  weight: "400 700",
  style: "normal",
  display: "swap",
});

export const metadata: Metadata = { title: { default: "LEANGEL VONIX — Better nights start at the table", template: "%s · LEANGEL VONIX" }, description: "Thoughtful accessories for board games, RPGs, cards, and miniature players." };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en" data-scroll-behavior="smooth"><body className={`${display.variable} ${sans.variable}`}><StoreProvider><Header/><main>{children}</main><Footer/><CartDrawer/><CookieBanner/></StoreProvider></body></html>;
}

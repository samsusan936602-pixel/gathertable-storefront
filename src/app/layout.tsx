import type { Metadata } from "next";
import { Cormorant_Garamond, DM_Sans } from "next/font/google";
import "./globals.css";
import { StoreProvider } from "@/components/store-provider";
import { Header } from "@/components/header";
import { CartDrawer } from "@/components/cart-drawer";
import { Footer } from "@/components/footer";
import { CookieBanner } from "@/components/cookie-banner";

const display = Cormorant_Garamond({ subsets: ["latin"], variable: "--font-display", weight: ["500", "600"] });
const sans = DM_Sans({ subsets: ["latin"], variable: "--font-sans", weight: ["400", "500", "600", "700"] });

export const metadata: Metadata = { title: { default: "Gathertable — Better nights start at the table", template: "%s · Gathertable" }, description: "Thoughtful accessories for board games, RPGs, cards, and miniature players." };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body className={`${display.variable} ${sans.variable}`}><StoreProvider><Header/><main>{children}</main><Footer/><CartDrawer/><CookieBanner/></StoreProvider></body></html>;
}

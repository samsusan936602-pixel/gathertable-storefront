"use client";

import Link from "next/link";
import { List, MagnifyingGlass, ShoppingBag, User, X } from "@phosphor-icons/react";
import { useState } from "react";
import { useStore } from "./store-provider";
import { launchConfig } from "@/config/launch";
import { formatMoney } from "@/lib/catalog";

export function Header() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { count, setCartOpen } = useStore();
  const announcements = [
    launchConfig.shipping.freeShippingThreshold === null ? null : `Free shipping from ${formatMoney(launchConfig.shipping.freeShippingThreshold * 100)}`,
    launchConfig.returns.windowDays === null ? null : `${launchConfig.returns.windowDays}-day returns`,
  ].filter((value): value is string => Boolean(value));
  return <>
    {announcements.length > 0 && <div className="announcement">{announcements.map((value, index) => <span key={value}>{index > 0 && " • "}{value}</span>)}</div>}
    <header className="site-header">
      <Link href="/" className="brand" aria-label="LEANGEL VONIX home"><span className="brand-mark">L</span>LEANGEL VONIX</Link>
      <button className="icon-button mobile-menu" onClick={() => setMenuOpen(!menuOpen)} aria-label="Toggle menu">{menuOpen ? <X/> : <List/>}</button>
      <nav className={menuOpen ? "main-nav open" : "main-nav"}>
        <Link href="/shop/">Shop all</Link><Link href="/shop/?category=dice-accessories">Dice</Link><Link href="/shop/?category=card-game-tools">Cards</Link><Link href="/shop/?category=game-night">Organize</Link><Link href="/about/">Our story</Link>
      </nav>
      <div className="header-actions">
        <Link className="icon-button" href="/shop/" aria-label="Search"><MagnifyingGlass/></Link>
        <Link className="icon-button" href="/account/" aria-label="Account"><User/></Link>
        <button className="icon-button cart-button" onClick={() => setCartOpen(true)} aria-label={`Cart with ${count} items`}><ShoppingBag/><span>{count}</span></button>
      </div>
    </header>
  </>;
}

"use client";

import { createContext, useContext, useEffect, useMemo, useReducer, useState } from "react";
import { cartReducer, cartSubtotal, type CartLine } from "@/lib/cart";

type StoreContextValue = {
  lines: CartLine[]; subtotal: number; count: number; cartOpen: boolean; hydrated: boolean;
  add: (line: CartLine) => void; remove: (productId: string, variantId: string) => void;
  setQuantity: (productId: string, variantId: string, quantity: number) => void;
  clear: () => void; setCartOpen: (open: boolean) => void;
};

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [lines, dispatch] = useReducer(cartReducer, []);
  const [cartOpen, setCartOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    try { const saved = localStorage.getItem("gathertable-cart"); if (saved) JSON.parse(saved).forEach((line: CartLine) => dispatch({ type: "add", line })); } catch { /* empty cart */ }
    // Browser hydration intentionally restores persisted cart state after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHydrated(true);
  }, []);
  useEffect(() => { if (hydrated) localStorage.setItem("gathertable-cart", JSON.stringify(lines)); }, [lines, hydrated]);
  const value = useMemo(() => ({
    lines, subtotal: cartSubtotal(lines), count: lines.reduce((sum, line) => sum + line.quantity, 0), cartOpen, hydrated,
    add: (line: CartLine) => { dispatch({ type: "add", line }); setCartOpen(true); },
    remove: (productId: string, variantId: string) => dispatch({ type: "remove", productId, variantId }),
    setQuantity: (productId: string, variantId: string, quantity: number) => dispatch({ type: "setQuantity", productId, variantId, quantity }),
    clear: () => dispatch({ type: "clear" }), setCartOpen,
  }), [lines, cartOpen, hydrated]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const context = useContext(StoreContext);
  if (!context) throw new Error("useStore must be inside StoreProvider");
  return context;
}

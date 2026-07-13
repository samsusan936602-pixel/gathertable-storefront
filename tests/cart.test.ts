import { describe, expect, it } from "vitest";
import { cartReducer, cartSubtotal } from "@/lib/cart";

describe("cart", () => {
  it("combines identical variants and calculates subtotal", () => {
    const line = { productId: "tray", variantId: "walnut", title: "Dice Tray", variant: "Walnut", price: 3999, quantity: 1, image: "/tray.jpg" };
    const state = cartReducer([], { type: "add", line });
    const next = cartReducer(state, { type: "add", line });
    expect(next[0].quantity).toBe(2);
    expect(cartSubtotal(next)).toBe(7998);
  });

  it("removes a line when its quantity becomes zero", () => {
    const state = [{ productId: "tray", variantId: "walnut", title: "Dice Tray", variant: "Walnut", price: 3999, quantity: 1, image: "/tray.jpg" }];
    expect(cartReducer(state, { type: "setQuantity", productId: "tray", variantId: "walnut", quantity: 0 })).toEqual([]);
  });
});

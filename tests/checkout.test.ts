import { describe, expect, it } from "vitest";
import { getCheckoutTotals, validateCheckout } from "@/lib/checkout";

describe("checkout validation", () => {
  it("rejects incomplete contact and address details", () => {
    const result = validateCheckout({ email: "bad", firstName: "", lastName: "", address: "", city: "", state: "", zip: "" });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.flatten().fieldErrors.email).toBeDefined();
  });

  it("accepts a complete US shipping address", () => {
    const result = validateCheckout({ email: "player@example.com", firstName: "Alex", lastName: "Morgan", address: "123 Game Night Ave", city: "Denver", state: "CO", zip: "80202" });
    expect(result.success).toBe(true);
  });
});

describe("checkout totals", () => {
  it("does not invent shipping before a merchant quote exists", () => {
    expect(getCheckoutTotals(0, null)).toEqual({ subtotal: 0, shipping: null, total: 0 });
    expect(getCheckoutTotals(4500, null)).toEqual({ subtotal: 4500, shipping: null, total: 4500 });
  });

  it("uses an explicit non-negative merchant quote", () => {
    expect(getCheckoutTotals(4500, 795)).toEqual({ subtotal: 4500, shipping: 795, total: 5295 });
    expect(getCheckoutTotals(7500, 0)).toEqual({ subtotal: 7500, shipping: 0, total: 7500 });
    expect(getCheckoutTotals(4500, -10)).toEqual({ subtotal: 4500, shipping: 0, total: 4500 });
  });
});

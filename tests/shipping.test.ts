import { describe, expect, it } from "vitest";
import { calculateShippingCents } from "@/lib/shipping";

const pricing = {
  standardShippingCents: 695,
  freeShippingThreshold: 75,
};

describe("calculateShippingCents", () => {
  it("charges standard shipping below the free-shipping threshold", () => {
    expect(calculateShippingCents(7499, pricing)).toBe(695);
  });

  it("waives shipping at the free-shipping threshold", () => {
    expect(calculateShippingCents(7500, pricing)).toBe(0);
  });
});

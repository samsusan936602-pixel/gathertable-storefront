import { describe, expect, it } from "vitest";
import { launchConfig } from "@/config/launch";

describe("payment channel availability", () => {
  it("marks checkout unavailable while Stripe live charges are disabled", () => {
    expect(launchConfig.commerce.checkoutAvailable).toBe(false);
    expect(launchConfig.commerce.conventionalPaymentAvailable).toBe(false);
  });
});

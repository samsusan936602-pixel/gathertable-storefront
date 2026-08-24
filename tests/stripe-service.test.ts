import { beforeEach, describe, expect, it, vi } from "vitest";
import { createEmbeddedCheckoutSession } from "@/server/stripe";

const stripe = vi.hoisted(() => ({
  create: vi.fn(),
}));

vi.mock("stripe", () => ({
  default: vi.fn(function Stripe() {
    return { checkout: { sessions: { create: stripe.create } } };
  }),
}));

describe("createEmbeddedCheckoutSession", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    process.env.STRIPE_SECRET_KEY = "sk_test_123";
    stripe.create.mockResolvedValue({ id: "cs_test_123", client_secret: "cs_test_secret_123" });
  });

  it("uses Stripe's current embedded_page Checkout mode", async () => {
    await createEmbeddedCheckoutSession({
      origin: "https://elvorace.com",
      mode: "payment",
      currency: "usd",
      automaticTax: true,
      allowedCountries: ["US"],
      shippingCents: 695,
      lines: [{ productId: "p1", variantId: "v1", title: "Dice Tray", variant: "Walnut", unitAmountCents: 4500, quantity: 1 }],
    });

    expect(stripe.create).toHaveBeenCalledWith(expect.objectContaining({
      ui_mode: "embedded_page",
      return_url: "https://elvorace.com/order/received?session_id={CHECKOUT_SESSION_ID}",
      automatic_tax: { enabled: true },
      shipping_address_collection: { allowed_countries: ["US"] },
    }));
    expect(stripe.create.mock.calls[0][0]).not.toHaveProperty("customer_update");
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/checkout/route";

const services = vi.hoisted(() => ({
  authorize: vi.fn(),
}));

const catalog = vi.hoisted(() => ({ getProducts: vi.fn() }));
const stripe = vi.hoisted(() => ({
  createEmbeddedCheckoutSession: vi.fn(),
}));

vi.mock("@/server/services", () => ({
  getPaymentService: () => ({ authorize: services.authorize }),
}));

vi.mock("@/lib/products", () => ({ getProducts: catalog.getProducts }));
vi.mock("@/server/stripe", () => ({ createEmbeddedCheckoutSession: stripe.createEmbeddedCheckoutSession }));

const product = {
  id: "tray",
  slug: "dice-tray",
  sku: "tray",
  title: "Dice Tray",
  description: "A dice tray.",
  category: "dice-accessories" as const,
  price: 4500,
  images: ["/tray.jpg"],
  materials: [],
  colors: [],
  specs: {},
  options: [{ name: "Color", values: ["Walnut"] }],
  variants: [{ id: "walnut", sku: "tray-walnut", options: { Color: "Walnut" }, price: 4500, available: true, image: "/tray.jpg" }],
};

const stripeCheckout = {
  lines: [{ productId: "tray", variantId: "walnut", quantity: 1 }],
};

describe("POST /api/checkout", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    catalog.getProducts.mockResolvedValue([product]);
    stripe.createEmbeddedCheckoutSession.mockResolvedValue({ id: "cs_live_123", clientSecret: "cs_live_secret_123" });
    services.authorize.mockResolvedValue({ status: "succeeded", reference: "payment-1" });
  });

  it("creates an embedded Stripe Checkout Session from catalog prices and US-only shipping rules", async () => {
    const response = await POST(new Request("https://elvorace.com/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(stripeCheckout),
    }));

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ clientSecret: "cs_live_secret_123" });
    expect(stripe.createEmbeddedCheckoutSession).toHaveBeenCalledWith(expect.objectContaining({
      currency: "usd",
      mode: "payment",
      automaticTax: true,
      allowedCountries: ["US"],
      origin: "https://elvorace.com",
      shippingCents: 695,
      lines: [expect.objectContaining({ title: "Dice Tray", variant: "Walnut", unitAmountCents: 4500, quantity: 1 })],
    }));
    expect(services.authorize).not.toHaveBeenCalled();
  });

  it("rejects an empty cart before creating a Stripe session", async () => {
    const response = await POST(new Request("https://elvorace.com/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lines: [] }),
    }));

    expect(response.status).toBe(400);
    expect(stripe.createEmbeddedCheckoutSession).not.toHaveBeenCalled();
  });

  it.each([
    ["an unknown product", { productId: "unknown" }],
    ["an invalid quantity", { quantity: 0 }],
    ["a quantity too large to persist", { quantity: 2_147_483_648 }],
  ])("rejects %s", async (_label, lineOverride) => {
    const response = await POST(new Request("http://localhost/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lines: [{ ...stripeCheckout.lines[0], ...lineOverride }] }),
    }));

    expect(response.status).toBe(422);
    expect(services.authorize).not.toHaveBeenCalled();
    expect(stripe.createEmbeddedCheckoutSession).not.toHaveBeenCalled();
  });
});

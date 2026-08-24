import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/checkout/complete/route";

const services = vi.hoisted(() => ({
  getByPaymentRef: vi.fn(),
  create: vi.fn(),
  send: vi.fn(),
}));
const stripe = vi.hoisted(() => ({
  retrievePaidCheckoutSession: vi.fn(),
}));

vi.mock("@/server/services", () => ({
  getOrderService: () => ({ getByPaymentRef: services.getByPaymentRef, create: services.create }),
  getEmailService: () => ({ send: services.send }),
}));
vi.mock("@/server/stripe", () => ({ retrievePaidCheckoutSession: stripe.retrievePaidCheckoutSession }));

const paidSession = {
  id: "cs_live_paid",
  paymentStatus: "paid" as const,
  paymentIntentId: "pi_live_123",
  customerEmail: "buyer@example.com",
  shipping: {
    firstName: "Alex",
    lastName: "Morgan",
    address: "123 Game Night Ave",
    city: "Denver",
    state: "CO",
    zip: "80202",
  },
  subtotalCents: 4500,
  shippingCents: 695,
  taxCents: 411,
  totalCents: 5606,
  lines: [{ productId: "tray", variantId: "walnut", title: "Dice Tray", variant: "Walnut", unitAmountCents: 4500, quantity: 1, image: "/tray.jpg" }],
};

describe("POST /api/checkout/complete", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    services.getByPaymentRef.mockResolvedValue(null);
    stripe.retrievePaidCheckoutSession.mockResolvedValue(paidSession);
    services.create.mockImplementation(async (input) => ({
      ...input,
      orderNumber: "GTH-PAID",
      status: "confirmed",
      createdAt: "2026-07-30T00:00:00.000Z",
    }));
    services.send.mockResolvedValue({ id: "email-1" });
  });

  it("creates one confirmed order from a paid Stripe session and emails buyer plus support", async () => {
    const response = await POST(new Request("https://elvorace.com/api/checkout/complete?session_id=cs_live_paid", { method: "POST" }));

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ order: { orderNumber: "GTH-PAID" }, viewerCanAccessOrder: false });
    expect(services.create).toHaveBeenCalledWith(expect.objectContaining({
      email: "buyer@example.com",
      subtotalCents: 4500,
      shippingCents: 695,
      taxCents: 411,
      totalCents: 5606,
      currency: "USD",
      paymentRef: "cs_live_paid",
      lines: [expect.objectContaining({ productId: "tray", variantId: "walnut", priceCents: 4500 })],
    }));
    expect(services.send).toHaveBeenCalledWith(expect.objectContaining({ to: "buyer@example.com" }));
    expect(services.send).toHaveBeenCalledWith(expect.objectContaining({ to: "support@elvorace.com" }));
  });

  it("returns the existing order without creating duplicate records", async () => {
    services.getByPaymentRef.mockResolvedValue({ orderNumber: "GTH-EXISTING" });

    const response = await POST(new Request("https://elvorace.com/api/checkout/complete?session_id=cs_live_paid", { method: "POST" }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ order: { orderNumber: "GTH-EXISTING" }, viewerCanAccessOrder: false });
    expect(stripe.retrievePaidCheckoutSession).not.toHaveBeenCalled();
    expect(services.create).not.toHaveBeenCalled();
  });

  it("does not create an order for an incomplete payment", async () => {
    stripe.retrievePaidCheckoutSession.mockResolvedValue(null);

    const response = await POST(new Request("https://elvorace.com/api/checkout/complete?session_id=cs_live_unpaid", { method: "POST" }));

    expect(response.status).toBe(409);
    expect(services.create).not.toHaveBeenCalled();
    expect(services.send).not.toHaveBeenCalled();
  });
});

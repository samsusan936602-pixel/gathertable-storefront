import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/checkout/route";

const services = vi.hoisted(() => ({
  authorize: vi.fn(),
  create: vi.fn(),
  send: vi.fn(),
  getUser: vi.fn(),
}));

vi.mock("@/server/services", () => ({
  getPaymentService: () => ({ authorize: services.authorize }),
  getOrderService: () => ({ create: services.create }),
  getEmailService: () => ({ send: services.send }),
  getAuthService: () => ({ getUser: services.getUser }),
}));

vi.mock("@/server/session", () => ({ getSessionUser: vi.fn().mockResolvedValue(null) }));

const checkout = {
  email: "alex@example.com",
  firstName: "Alex",
  lastName: "Morgan",
  address: "123 Game Night Ave",
  city: "Denver",
  state: "CO",
  zip: "80202",
  subtotalCents: 4500,
  shippingCents: 0,
  card: { name: "Alex Morgan", number: "4111 1111 1111 1111", expMonth: 12, expYear: 2027, cvc: "123" },
  lines: [{ productId: "tray", variantId: "walnut", title: "Dice Tray", variant: "Walnut", priceCents: 4500, quantity: 1, image: "/tray.jpg" }],
};

describe("POST /api/checkout", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    services.authorize.mockResolvedValue({ status: "succeeded", reference: "payment-1" });
    services.create.mockImplementation(async (input) => ({
      ...input,
      orderNumber: "GTH-TEST",
      status: "confirmed",
      createdAt: "2026-07-16T00:00:00.000Z",
    }));
    services.send.mockResolvedValue({ id: "email-1" });
  });

  it("charges standard shipping when a client forges zero shipping below the threshold", async () => {
    const response = await POST(new Request("http://localhost/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(checkout),
    }));

    expect(response.status).toBe(201);
    expect(services.authorize).toHaveBeenCalledWith(expect.objectContaining({ amountCents: 5195 }));
    expect(services.create).toHaveBeenCalledWith(expect.objectContaining({ shippingCents: 695, totalCents: 5195 }));
  });
});

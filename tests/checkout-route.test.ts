import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/checkout/route";

const services = vi.hoisted(() => ({
  authorize: vi.fn(),
  create: vi.fn(),
  send: vi.fn(),
  getUser: vi.fn(),
}));
const session = vi.hoisted(() => ({ getSessionUser: vi.fn() }));

const catalog = vi.hoisted(() => ({ getProducts: vi.fn() }));

vi.mock("@/server/services", () => ({
  getPaymentService: () => ({ authorize: services.authorize }),
  getOrderService: () => ({ create: services.create }),
  getEmailService: () => ({ send: services.send }),
  getAuthService: () => ({ getUser: services.getUser }),
}));

vi.mock("@/server/session", () => ({ getSessionUser: session.getSessionUser }));
vi.mock("@/lib/products", () => ({ getProducts: catalog.getProducts }));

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

const checkout = {
  email: "alex@example.com",
  firstName: "Alex",
  lastName: "Morgan",
  address: "123 Game Night Ave",
  city: "Denver",
  state: "CO",
  zip: "80202",
  subtotalCents: 1,
  shippingCents: 0,
  card: { name: "Alex Morgan", number: "4111 1111 1111 1111", expMonth: 12, expYear: 2027, cvc: "123" },
  lines: [{ productId: "tray", variantId: "walnut", title: "Forged title", variant: "Forged variant", priceCents: 1, quantity: 1, image: "/forged.jpg" }],
};

describe("POST /api/checkout", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    catalog.getProducts.mockResolvedValue([product]);
    services.authorize.mockResolvedValue({ status: "succeeded", reference: "payment-1" });
    services.create.mockImplementation(async (input) => ({
      ...input,
      orderNumber: "GTH-TEST",
      status: "confirmed",
      createdAt: "2026-07-16T00:00:00.000Z",
    }));
    services.send.mockResolvedValue({ id: "email-1" });
    session.getSessionUser.mockResolvedValue(null);
  });

  it("only marks an order page accessible when checkout has a valid signed-in buyer", async () => {
    session.getSessionUser.mockResolvedValue({ userId: "user-1", email: "alex@example.com" });
    services.getUser.mockResolvedValue({ id: "user-1", email: "alex@example.com", firstName: "Alex", lastName: "Morgan" });

    const response = await POST(new Request("http://localhost/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(checkout),
    }));

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ order: { orderNumber: "GTH-TEST" }, viewerCanAccessOrder: true });
  });

  it("derives the charge from catalog prices when a client forges subtotal and line prices", async () => {
    const response = await POST(new Request("http://localhost/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(checkout),
    }));

    expect(response.status).toBe(201);
    expect(services.authorize).toHaveBeenCalledWith(expect.objectContaining({ amountCents: 5195 }));
    expect(services.create).toHaveBeenCalledWith(expect.objectContaining({
      subtotalCents: 4500,
      shippingCents: 695,
      totalCents: 5195,
      lines: [expect.objectContaining({ title: "Dice Tray", variant: "Walnut", priceCents: 4500, image: "/tray.jpg" })],
    }));
  });

  it.each([
    ["an unknown product", { productId: "unknown" }],
    ["an invalid quantity", { quantity: 0 }],
    ["a quantity too large to persist", { quantity: 2_147_483_648 }],
  ])("rejects %s", async (_label, lineOverride) => {
    const response = await POST(new Request("http://localhost/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...checkout, lines: [{ ...checkout.lines[0], ...lineOverride }] }),
    }));

    expect(response.status).toBe(422);
    expect(services.authorize).not.toHaveBeenCalled();
  });
});

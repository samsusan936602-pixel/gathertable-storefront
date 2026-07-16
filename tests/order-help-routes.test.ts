import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getOrder } from "@/app/api/orders/[orderNumber]/route";
import { POST as trackOrder } from "@/app/api/orders/track/route";
import { POST as cancelOrder } from "@/app/api/orders/cancel/route";

const services = vi.hoisted(() => ({
  getByNumberForUser: vi.fn(),
  getByNumberAndEmail: vi.fn(),
  submit: vi.fn(),
}));
const session = vi.hoisted(() => ({ getSessionUser: vi.fn() }));

vi.mock("@/server/services", () => ({
  getOrderService: () => ({
    getByNumberForUser: services.getByNumberForUser,
    getByNumberAndEmail: services.getByNumberAndEmail,
  }),
  getSupportService: () => ({ submit: services.submit }),
}));
vi.mock("@/server/session", () => ({ getSessionUser: session.getSessionUser }));

const order = {
  orderNumber: "GTH-123",
  status: "confirmed",
  createdAt: "2026-07-16T00:00:00.000Z",
  email: "alex@example.com",
  firstName: "Alex",
  lastName: "Morgan",
  address: "123 Game Night Ave",
  city: "Denver",
  state: "CO",
  zip: "80202",
  shippingMethod: "standard",
  subtotalCents: 4500,
  shippingCents: 695,
  totalCents: 5195,
  currency: "USD",
  lines: [],
};

function post(path: string, body: unknown) {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("order-help APIs", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("does not disclose whether an order exists when tracking credentials do not match", async () => {
    services.getByNumberAndEmail.mockResolvedValue(null);

    const response = await trackOrder(post("/api/orders/track", { orderNumber: "GTH-123", email: "wrong@example.com" }));

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Order not found." });
  });

  it("returns only safe tracking details for matching credentials", async () => {
    services.getByNumberAndEmail.mockResolvedValue(order);

    const response = await trackOrder(post("/api/orders/track", { orderNumber: "gth-123", email: "ALEX@example.com" }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ order: {
      orderNumber: "GTH-123",
      status: "confirmed",
      shippingMethod: "standard",
    } });
    expect(services.getByNumberAndEmail).toHaveBeenCalledWith("gth-123", "ALEX@example.com");
  });

  it("submits a cancellation request without changing the order", async () => {
    services.getByNumberAndEmail.mockResolvedValue(order);
    services.submit.mockResolvedValue({ id: "support-1" });

    const response = await cancelOrder(post("/api/orders/cancel", { orderNumber: "GTH-123", email: "alex@example.com" }));

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ message: "Cancellation request received. Customer care will confirm whether the order can be cancelled." });
    expect(services.submit).toHaveBeenCalledWith({
      name: "Alex Morgan",
      email: "alex@example.com",
      topic: "Cancel order",
      message: "Order cancellation request\nOrder number: GTH-123\nCurrent status: confirmed\nShipping method: standard",
    });
  });

  it("does not disclose a cancellation lookup mismatch", async () => {
    services.getByNumberAndEmail.mockResolvedValue(null);

    const response = await cancelOrder(post("/api/orders/cancel", { orderNumber: "GTH-123", email: "wrong@example.com" }));

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Order not found." });
    expect(services.submit).not.toHaveBeenCalled();
  });

  it.each([
    ["tracking", trackOrder, "/api/orders/track"],
    ["cancellation", cancelOrder, "/api/orders/cancel"],
  ])("returns a controlled validation response for malformed %s JSON", async (_label, handler, path) => {
    const response = await handler(new Request(`http://localhost${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{",
    }));

    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: "Invalid request body." });
  });

  it("denies an unauthenticated request for an order", async () => {
    session.getSessionUser.mockResolvedValue(null);

    const response = await getOrder(new Request("http://localhost/api/orders/GTH-123"), {
      params: Promise.resolve({ orderNumber: "GTH-123" }),
    });

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Unauthorized." });
    expect(services.getByNumberForUser).not.toHaveBeenCalled();
  });

  it("does not disclose a foreign order to an authenticated user", async () => {
    session.getSessionUser.mockResolvedValue({ userId: "user-2", email: "other@example.com" });
    services.getByNumberForUser.mockResolvedValue(null);

    const response = await getOrder(new Request("http://localhost/api/orders/GTH-123"), {
      params: Promise.resolve({ orderNumber: "GTH-123" }),
    });

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Order not found." });
    expect(services.getByNumberForUser).toHaveBeenCalledWith("GTH-123", "user-2");
  });
});

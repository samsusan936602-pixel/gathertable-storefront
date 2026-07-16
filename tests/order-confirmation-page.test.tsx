import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import OrderConfirmationPage from "@/app/order/[orderNumber]/page";

const services = vi.hoisted(() => ({ getByNumberForUser: vi.fn() }));
const session = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
const navigation = vi.hoisted(() => ({ notFound: vi.fn() }));

vi.mock("@/server/services", () => ({
  getOrderService: () => ({ getByNumberForUser: services.getByNumberForUser }),
}));
vi.mock("@/server/session", () => ({ getSessionUser: session.getSessionUser }));
vi.mock("next/navigation", () => ({ notFound: navigation.notFound }));

describe("OrderConfirmationPage", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    navigation.notFound.mockImplementation(() => { throw new Error("not found"); });
  });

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
    lines: [{ productId: "tray", variantId: "walnut", title: "Dice Tray", variant: "Walnut", priceCents: 4500, quantity: 1, image: "/tray.jpg" }],
  };

  it("does not provide an anonymous order-existence oracle", async () => {
    session.getSessionUser.mockResolvedValue(null);

    await expect(OrderConfirmationPage({ params: Promise.resolve({ orderNumber: "GTH-123" }) })).rejects.toThrow("not found");

    expect(services.getByNumberForUser).not.toHaveBeenCalled();
  });

  it("renders the full confirmation only for the order owner", async () => {
    session.getSessionUser.mockResolvedValue({ userId: "user-1", email: "alex@example.com" });
    services.getByNumberForUser.mockResolvedValue(order);

    const markup = renderToStaticMarkup(await OrderConfirmationPage({ params: Promise.resolve({ orderNumber: "GTH-123" }) }));

    expect(markup).toContain("Alex");
    expect(markup).toContain("alex@example.com");
    expect(markup).toContain("123 Game Night Ave");
    expect(markup).toContain("Dice Tray");
    expect(markup).toContain("$51.95");
    expect(services.getByNumberForUser).toHaveBeenCalledWith("GTH-123", "user-1");
  });

  it("does not render an order outside the signed-in user's ownership", async () => {
    session.getSessionUser.mockResolvedValue({ userId: "user-2", email: "other@example.com" });
    services.getByNumberForUser.mockResolvedValue(null);

    await expect(OrderConfirmationPage({ params: Promise.resolve({ orderNumber: "GTH-123" }) })).rejects.toThrow("not found");

    expect(services.getByNumberForUser).toHaveBeenCalledWith("GTH-123", "user-2");
  });
});

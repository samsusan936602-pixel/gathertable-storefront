import { beforeEach, describe, expect, it, vi } from "vitest";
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

  it("does not look up or render an order for an anonymous visitor", async () => {
    session.getSessionUser.mockResolvedValue(null);

    await expect(OrderConfirmationPage({ params: Promise.resolve({ orderNumber: "GTH-123" }) })).rejects.toThrow("not found");

    expect(services.getByNumberForUser).not.toHaveBeenCalled();
  });

  it("does not render an order outside the signed-in user's ownership", async () => {
    session.getSessionUser.mockResolvedValue({ userId: "user-2", email: "other@example.com" });
    services.getByNumberForUser.mockResolvedValue(null);

    await expect(OrderConfirmationPage({ params: Promise.resolve({ orderNumber: "GTH-123" }) })).rejects.toThrow("not found");

    expect(services.getByNumberForUser).toHaveBeenCalledWith("GTH-123", "user-2");
  });
});

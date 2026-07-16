import { describe, expect, it, vi } from "vitest";
import { PrismaOrderService } from "@/server/services/orders";

const database = vi.hoisted(() => ({
  queryRaw: vi.fn(),
  findUnique: vi.fn(),
  findFirst: vi.fn(),
}));

vi.mock("@/server/db", () => ({
  prisma: {
    $queryRaw: database.queryRaw,
    order: {
      findUnique: database.findUnique,
      findFirst: database.findFirst,
    },
  },
}));

const record = {
  id: "order-1",
  orderNumber: "GTH-123",
  status: "confirmed",
  createdAt: new Date("2026-07-16T00:00:00.000Z"),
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
  items: [],
};

describe("PrismaOrderService", () => {
  it("looks up an order by number and email without case sensitivity", async () => {
    database.queryRaw.mockResolvedValue([{ id: "order-1" }]);
    database.findUnique.mockResolvedValue(record);

    const order = await new PrismaOrderService().getByNumberAndEmail("gth-123", "ALEX@example.com");

    expect(order?.orderNumber).toBe("GTH-123");
    const [strings, orderNumber, email] = database.queryRaw.mock.calls[0];
    expect(strings.join("")).toContain("LOWER(orderNumber) = LOWER(");
    expect(strings.join("")).toContain("LOWER(email) = LOWER(");
    expect(orderNumber).toBe("gth-123");
    expect(email).toBe("ALEX@example.com");
  });

  it("looks up a signed-in user's own order only", async () => {
    database.findFirst.mockResolvedValue(record);

    const order = await new PrismaOrderService().getByNumberForUser("GTH-123", "user-1");

    expect(order?.orderNumber).toBe("GTH-123");
    expect(database.findFirst).toHaveBeenCalledWith({
      where: { orderNumber: "GTH-123", userId: "user-1" },
      include: { items: true },
    });
  });
});

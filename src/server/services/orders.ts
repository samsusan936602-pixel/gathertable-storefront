import { prisma } from "../db";
import type { OrderInput, OrderLineInput, OrderService, OrderSummary } from "./types";

function toSummary(record: {
  id: string;
  orderNumber: string;
  status: string;
  createdAt: Date;
  email: string;
  firstName: string;
  lastName: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  shippingMethod: string;
  subtotalCents: number;
  shippingCents: number;
  taxCents?: number;
  totalCents: number;
  currency: string;
  items: Array<{
    productId: string;
    variantId: string;
    title: string;
    variant: string;
    priceCents: number;
    quantity: number;
    image: string;
  }>;
}): OrderSummary {
  return {
    orderNumber: record.orderNumber,
    status: record.status,
    createdAt: record.createdAt.toISOString(),
    email: record.email,
    firstName: record.firstName,
    lastName: record.lastName,
    address: record.address,
    city: record.city,
    state: record.state,
    zip: record.zip,
    shippingMethod: record.shippingMethod,
    subtotalCents: record.subtotalCents,
    shippingCents: record.shippingCents,
    taxCents: record.taxCents ?? 0,
    totalCents: record.totalCents,
    currency: record.currency,
    lines: record.items.map((l) => ({
      productId: l.productId,
      variantId: l.variantId,
      title: l.title,
      variant: l.variant,
      priceCents: l.priceCents,
      quantity: l.quantity,
      image: l.image,
    })),
  };
}

export class PrismaOrderService implements OrderService {
  async create(input: OrderInput): Promise<OrderSummary> {
    const orderNumber = `GTH-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const record = await prisma.order.create({
      data: {
        orderNumber,
        status: "confirmed",
        email: input.email,
        firstName: input.firstName,
        lastName: input.lastName,
        address: input.address,
        city: input.city,
        state: input.state,
        zip: input.zip,
        shippingMethod: input.shippingMethod,
        subtotalCents: input.subtotalCents,
        shippingCents: input.shippingCents,
        taxCents: input.taxCents ?? 0,
        totalCents: input.totalCents,
        currency: input.currency,
        paymentRef: input.paymentRef,
        userId: input.userId,
        items: {
          create: input.lines.map((l: OrderLineInput) => ({
            productId: l.productId,
            variantId: l.variantId,
            title: l.title,
            variant: l.variant,
            priceCents: l.priceCents,
            quantity: l.quantity,
            image: l.image,
          })),
        },
      },
      include: { items: true },
    });
    return toSummary(record);
  }

  async getByNumber(orderNumber: string): Promise<OrderSummary | null> {
    const record = await prisma.order.findUnique({
      where: { orderNumber },
      include: { items: true },
    });
    return record ? toSummary(record) : null;
  }

  async getByPaymentRef(paymentRef: string): Promise<OrderSummary | null> {
    const record = await prisma.order.findFirst({
      where: { paymentRef },
      include: { items: true },
    });
    return record ? toSummary(record) : null;
  }

  async getByNumberAndEmail(orderNumber: string, email: string): Promise<OrderSummary | null> {
    const matches = await prisma.$queryRaw<Array<{ id: string }>>`
      SELECT id
      FROM "Order"
      WHERE LOWER(orderNumber) = LOWER(${orderNumber})
        AND LOWER(email) = LOWER(${email})
      LIMIT 1
    `;
    const id = matches[0]?.id;
    if (!id) return null;

    const record = await prisma.order.findUnique({
      where: { id },
      include: { items: true },
    });
    return record ? toSummary(record) : null;
  }

  async getByNumberForUser(orderNumber: string, userId: string): Promise<OrderSummary | null> {
    const record = await prisma.order.findFirst({
      where: { orderNumber, userId },
      include: { items: true },
    });
    return record ? toSummary(record) : null;
  }

  async listForUser(userId: string): Promise<OrderSummary[]> {
    const records = await prisma.order.findMany({
      where: { userId },
      include: { items: true },
      orderBy: { createdAt: "desc" },
    });
    return records.map(toSummary);
  }
}

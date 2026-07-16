import { NextResponse } from "next/server";
import { checkoutSchema } from "@/lib/checkout";
import { calculateShippingCents } from "@/lib/shipping";
import { launchConfig } from "@/config/launch";
import { getProducts } from "@/lib/products";
import { getPaymentService, getOrderService, getEmailService, getAuthService, } from "@/server/services";
import { paymentCardSchema, type OrderLineInput } from "@/server/services/types";
import { getSessionUser } from "@/server/session";
import type { ConsumerProduct } from "@/types/catalog";

const MAX_PERSISTED_CENTS = 2_147_483_647;
const validPersistedInt = (value: number) => Number.isSafeInteger(value) && value >= 0 && value <= MAX_PERSISTED_CENTS;

function resolveOrderLines(lines: unknown, products: ConsumerProduct[]): OrderLineInput[] | null {
  if (!Array.isArray(lines) || lines.length === 0) return null;

  const resolved: OrderLineInput[] = [];
  for (const line of lines) {
    if (!line || typeof line !== "object") return null;
    const { productId, variantId, quantity } = line as { productId?: unknown; variantId?: unknown; quantity?: unknown };
    if (typeof productId !== "string" || typeof variantId !== "string" || typeof quantity !== "number" || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > MAX_PERSISTED_CENTS) return null;

    const product = products.find((item) => item.id === productId);
    const variant = product?.variants.find((item) => item.id === variantId && item.available);
    const image = variant?.image ?? product?.images[0];
    if (!product || !variant || !image || !validPersistedInt(variant.price) || !validPersistedInt(variant.price * quantity)) return null;

    resolved.push({
      productId: product.id,
      variantId: variant.id,
      title: product.title,
      variant: product.options.map((option) => variant.options[option.name]).filter(Boolean).join(" / ") || "Item",
      priceCents: variant.price,
      quantity,
      image,
    });
  }

  return resolved;
}

export async function POST(request: Request) {
  const body = await request.json();

  const addressParsed = checkoutSchema.safeParse(body);
  if (!addressParsed.success) {
    return NextResponse.json({ error: addressParsed.error.flatten().fieldErrors }, { status: 422 });
  }

  const cardParsed = paymentCardSchema.safeParse(body.card);
  if (!cardParsed.success) {
    return NextResponse.json({ error: "Payment information is invalid." }, { status: 422 });
  }

  if (!body.lines?.length) {
    return NextResponse.json({ error: "Cart is empty." }, { status: 400 });
  }

  const lines = resolveOrderLines(body.lines, await getProducts());
  if (!lines) {
    return NextResponse.json({ error: "Cart contains invalid items." }, { status: 422 });
  }

  const subtotalCents = lines.reduce((total, line) => total + line.priceCents * line.quantity, 0);
  const shippingCents = calculateShippingCents(subtotalCents, launchConfig.shipping);
  const totalCents = subtotalCents + shippingCents;
  if (!validPersistedInt(subtotalCents) || !validPersistedInt(shippingCents) || !validPersistedInt(totalCents)) {
    return NextResponse.json({ error: "Cart total is invalid." }, { status: 422 });
  }

  const payment = await getPaymentService().authorize({
    amountCents: totalCents,
    currency: "USD",
    card: cardParsed.data,
  });

  if (payment.status === "declined") {
    return NextResponse.json({ error: payment.reason }, { status: 402 });
  }

  const session = await getSessionUser();
  const authService = getAuthService();
  const user = session ? await authService.getUser(session.userId) : null;

  const order = await getOrderService().create({
    email: addressParsed.data.email,
    firstName: addressParsed.data.firstName,
    lastName: addressParsed.data.lastName,
    address: addressParsed.data.address,
    city: addressParsed.data.city,
    state: addressParsed.data.state,
    zip: addressParsed.data.zip,
    shippingMethod: "standard",
    subtotalCents,
    shippingCents,
    totalCents,
    currency: "USD",
    paymentRef: payment.reference,
    userId: user?.id,
    lines,
  });

  await getEmailService().send({
    to: order.email,
    subject: `Order confirmed — ${order.orderNumber}`,
    body: `Thank you for your order ${order.orderNumber}! Your total is $${(order.totalCents / 100).toFixed(2)}.`,
  });

  return NextResponse.json({
    order: { orderNumber: order.orderNumber },
    viewerCanAccessOrder: Boolean(user),
  }, { status: 201 });
}

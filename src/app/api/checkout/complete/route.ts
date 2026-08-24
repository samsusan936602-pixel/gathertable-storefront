import { NextResponse } from "next/server";
import { formatMoney } from "@/lib/catalog";
import { launchConfig } from "@/config/launch";
import { getEmailService, getOrderService } from "@/server/services";
import { retrievePaidCheckoutSession } from "@/server/stripe";
import type { OrderLineInput } from "@/server/services/types";

function sessionIdFrom(request: Request) {
  const value = new URL(request.url).searchParams.get("session_id");
  return value && /^cs_(test|live)_[A-Za-z0-9_]+$/.test(value) ? value : null;
}

function emailBody(orderNumber: string, totalCents: number) {
  return `Thank you for your order ${orderNumber}. Your total is ${formatMoney(totalCents)}.`;
}

export async function POST(request: Request) {
  const sessionId = sessionIdFrom(request);
  if (!sessionId) return NextResponse.json({ error: "Stripe session is required." }, { status: 400 });

  const orderService = getOrderService();
  const existing = await orderService.getByPaymentRef(sessionId);
  if (existing) {
    return NextResponse.json({ order: { orderNumber: existing.orderNumber }, viewerCanAccessOrder: false }, { status: 200 });
  }

  const stripeSession = await retrievePaidCheckoutSession(sessionId);
  if (!stripeSession) return NextResponse.json({ error: "Payment is not complete." }, { status: 409 });
  if (!stripeSession.customerEmail) return NextResponse.json({ error: "Stripe did not provide a customer email." }, { status: 422 });
  if (!stripeSession.lines.length) return NextResponse.json({ error: "Stripe session has no order lines." }, { status: 422 });

  const lines: OrderLineInput[] = stripeSession.lines.map((line) => ({
    productId: line.productId,
    variantId: line.variantId,
    title: line.title,
    variant: line.variant,
    priceCents: line.unitAmountCents,
    quantity: line.quantity,
    image: line.image ?? "",
  }));

  const order = await orderService.create({
    email: stripeSession.customerEmail,
    firstName: stripeSession.shipping.firstName,
    lastName: stripeSession.shipping.lastName,
    address: stripeSession.shipping.address,
    city: stripeSession.shipping.city,
    state: stripeSession.shipping.state,
    zip: stripeSession.shipping.zip,
    shippingMethod: "standard",
    subtotalCents: stripeSession.subtotalCents,
    shippingCents: stripeSession.shippingCents,
    taxCents: stripeSession.taxCents,
    totalCents: stripeSession.totalCents,
    currency: "USD",
    paymentRef: stripeSession.id,
    lines,
  });

  const emailService = getEmailService();
  await emailService.send({
    to: order.email,
    subject: `Order confirmed - ${order.orderNumber}`,
    body: emailBody(order.orderNumber, order.totalCents),
  });
  await emailService.send({
    to: launchConfig.contact.supportEmail,
    subject: `New paid order - ${order.orderNumber}`,
    body: `Paid order ${order.orderNumber} from ${order.email}. Total: ${formatMoney(order.totalCents)}.`,
  });

  return NextResponse.json({ order: { orderNumber: order.orderNumber }, viewerCanAccessOrder: false }, { status: 201 });
}

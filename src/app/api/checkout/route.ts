import { NextResponse } from "next/server";
import { checkoutSchema } from "@/lib/checkout";
import { calculateShippingCents } from "@/lib/shipping";
import { launchConfig } from "@/config/launch";
import { getPaymentService, getOrderService, getEmailService, getAuthService, } from "@/server/services";
import { paymentCardSchema } from "@/server/services/types";
import { getSessionUser } from "@/server/session";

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

  const subtotalCents = Math.round(body.subtotalCents ?? 0);
  const shippingCents = calculateShippingCents(subtotalCents, launchConfig.shipping);
  const totalCents = subtotalCents + shippingCents;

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
    lines: body.lines,
  });

  await getEmailService().send({
    to: order.email,
    subject: `Order confirmed — ${order.orderNumber}`,
    body: `Thank you for your order ${order.orderNumber}! Your total is $${(order.totalCents / 100).toFixed(2)}.`,
  });

  return NextResponse.json({ order }, { status: 201 });
}

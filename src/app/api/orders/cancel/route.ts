import { NextResponse } from "next/server";
import { getOrderService, getSupportService } from "@/server/services";
import { orderHelpLookupSchema } from "@/server/services/types";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 422 });
  }

  const parsed = orderHelpLookupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten().fieldErrors }, { status: 422 });
  }

  const order = await getOrderService().getByNumberAndEmail(parsed.data.orderNumber, parsed.data.email);
  if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });

  await getSupportService().submit({
    name: `${order.firstName} ${order.lastName}`,
    email: order.email,
    topic: "Cancel order",
    message: [
      "Order cancellation request",
      `Order number: ${order.orderNumber}`,
      `Current status: ${order.status}`,
      `Shipping method: ${order.shippingMethod}`,
    ].join("\n"),
  });

  return NextResponse.json(
    { message: "Cancellation request received. Customer care will confirm whether the order can be cancelled." },
    { status: 201 },
  );
}

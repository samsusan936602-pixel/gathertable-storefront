import { NextResponse } from "next/server";
import { getOrderService, getSupportService } from "@/server/services";
import { orderHelpLookupSchema } from "@/server/services/types";

export async function POST(request: Request) {
  const parsed = orderHelpLookupSchema.safeParse(await request.json());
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

  return NextResponse.json({ message: "Cancellation request received." }, { status: 202 });
}

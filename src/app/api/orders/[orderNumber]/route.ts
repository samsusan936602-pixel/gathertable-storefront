import { NextResponse } from "next/server";
import { getOrderService } from "@/server/services";
import { getSessionUser } from "@/server/session";

export async function GET(_request: Request, { params }: { params: Promise<{ orderNumber: string }> }) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const { orderNumber } = await params;
  const order = await getOrderService().getByNumberForUser(orderNumber, session.userId);
  if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });
  return NextResponse.json({ order });
}

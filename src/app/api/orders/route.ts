import { NextResponse } from "next/server";
import { getOrderService } from "@/server/services";
import { getSessionUser } from "@/server/session";

export async function GET() {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ orders: [] });
  const orders = await getOrderService().listForUser(session.userId);
  return NextResponse.json({ orders });
}

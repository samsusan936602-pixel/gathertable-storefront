import { NextResponse } from "next/server";
import { getSessionUser } from "@/server/session";
import { getAuthService } from "@/server/services";

export async function GET() {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ user: null });

  const user = await getAuthService().getUser(session.userId);
  if (!user) return NextResponse.json({ user: null });

  return NextResponse.json({ user });
}

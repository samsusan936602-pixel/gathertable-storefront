import { NextResponse } from "next/server";
import { getAuthService } from "@/server/services";
import { registrationSchema } from "@/server/services/types";
import { createSession } from "@/server/session";

export async function POST(request: Request) {
  const body = await request.json();
  const parsed = registrationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten().fieldErrors }, { status: 422 });
  }

  const result = await getAuthService().register(parsed.data);
  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: 409 });
  }

  await createSession(result.user);
  return NextResponse.json({ user: result.user }, { status: 201 });
}

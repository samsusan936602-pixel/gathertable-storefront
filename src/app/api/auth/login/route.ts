import { NextResponse } from "next/server";
import { getAuthService } from "@/server/services";
import { credentialsSchema } from "@/server/services/types";
import { createSession } from "@/server/session";

export async function POST(request: Request) {
  const body = await request.json();
  const parsed = credentialsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten().fieldErrors }, { status: 422 });
  }

  const result = await getAuthService().login(parsed.data);
  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: 401 });
  }

  await createSession(result.user);
  return NextResponse.json({ user: result.user });
}

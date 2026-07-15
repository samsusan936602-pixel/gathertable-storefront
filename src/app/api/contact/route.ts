import { NextResponse } from "next/server";
import { getSupportService } from "@/server/services";
import { supportRequestSchema } from "@/server/services/types";

export async function POST(request: Request) {
  const body = await request.json();
  const parsed = supportRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten().fieldErrors }, { status: 422 });
  }

  const result = await getSupportService().submit(parsed.data);
  return NextResponse.json({ id: result.id }, { status: 201 });
}

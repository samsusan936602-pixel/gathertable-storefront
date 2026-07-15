import { readFile } from "node:fs/promises";
import { extname } from "node:path";

import { NextResponse } from "next/server";

import { resolvePrivateCandidateAsset } from "@/lib/server/private-candidate-assets";

export const dynamic = "force-static";

export function generateStaticParams() {
  return [{ path: ["_"] }];
}

const contentTypes: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  try {
    const { path } = await context.params;
    const file = resolvePrivateCandidateAsset(path, {
      nodeEnv: process.env.NODE_ENV,
      previewEnabled: process.env.PRIVATE_CANDIDATE_PREVIEW === "1",
    });
    const contentType = contentTypes[extname(file).toLowerCase()];
    if (!contentType) return new NextResponse(null, { status: 404 });
    return new NextResponse(await readFile(file), {
      headers: { "content-type": contentType, "cache-control": "private, no-store" },
    });
  } catch {
    return new NextResponse(null, { status: 404 });
  }
}

import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import type { CandidateImage } from "../../src/types/candidate-catalog";

export type ImageAuditResult = {
  status: "accepted" | "flagged" | "rejected";
  reasons: string[];
  sha256?: string;
  localPath?: string;
  dimensions?: { width: number; height: number };
  format?: string;
};

type ImageInput = Pick<CandidateImage, "sourceUrl" | "sourceImageId" | "alt">;

function safeName(image: ImageInput) {
  const raw = image.sourceImageId || path.basename(new URL(image.sourceUrl).pathname) || "image.png";
  const extension = path.extname(raw).toLowerCase().replace(/[^a-z0-9.]/g, "") || ".bin";
  const stem = path.basename(raw, path.extname(raw)).replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 100);
  return `${stem || "image"}${extension}`;
}

async function bytesFor(image: ImageInput, provided?: Uint8Array) {
  if (provided) return Buffer.from(provided);
  if (image.sourceUrl.startsWith("file://")) return fs.readFile(new URL(image.sourceUrl));
  const response = await fetch(image.sourceUrl);
  if (!response.ok) throw new Error(`Image request failed with ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

async function assertSafeDestination(destination: string) {
  const root = path.resolve(".candidate-catalog", "images");
  const target = path.resolve(destination);
  if (target !== root && !target.startsWith(`${root}${path.sep}`)) throw new Error("destination-outside-candidate-root");
  try { if ((await fs.lstat(root)).isSymbolicLink()) throw new Error("destination-symlink"); } catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
  await fs.mkdir(root, { recursive: true });
  const relative = path.relative(root, target);
  let current = root;
  for (const part of relative ? relative.split(path.sep) : []) {
    current = path.join(current, part);
    try { if ((await fs.lstat(current)).isSymbolicLink()) throw new Error("destination-symlink"); } catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
  }
}

async function filesUnder(root: string): Promise<string[]> {
  const result: string[] = [];
  let entries: import("node:fs").Dirent[];
  try { entries = await fs.readdir(root, { withFileTypes: true }); } catch { return result; }
  for (const entry of entries) {
    const full = path.join(root, entry.name);
    if (entry.isFile()) result.push(full);
    else if (entry.isDirectory() && !entry.isSymbolicLink()) result.push(...await filesUnder(full));
  }
  return result;
}

function isWithin(root: string, candidate: string): boolean {
  const relative = path.relative(root, candidate);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

function currentRunRoot(privateImageRoot: string, destination: string): string {
  const relative = path.relative(privateImageRoot, destination);
  const [runId] = relative.split(path.sep);
  return runId ? path.join(privateImageRoot, runId) : destination;
}

/** Downloads a candidate image into the research destination and performs conservative local checks. */
export async function downloadAndAuditImage(image: ImageInput, destination: string, providedBytes?: Uint8Array): Promise<ImageAuditResult> {
  try { await assertSafeDestination(destination); } catch (error) { return { status: "rejected", reasons: [error instanceof Error ? error.message : "unsafe-destination"] }; }
  await fs.mkdir(destination, { recursive: true });
  let sourcePath: string;
  try { sourcePath = new URL(image.sourceUrl).pathname; } catch { return { status: "rejected", reasons: ["malformed-url"] }; }
  let bytes: Buffer;
  try {
    bytes = await bytesFor(image, providedBytes);
  } catch {
    return { status: "rejected", reasons: ["download-failure"] };
  }
  const hash = crypto.createHash("sha256").update(bytes).digest("hex");
  if (/\.(?:gif|bmp|tiff?)$/i.test(sourcePath)) {
    return { status: "rejected", reasons: ["unsupported-format"], sha256: hash };
  }
  let metadata: sharp.Metadata;
  try {
    metadata = await sharp(bytes, { failOn: "error" }).metadata();
  } catch {
    return { status: "rejected", reasons: ["decode-failure"], sha256: hash };
  }
  const format = metadata.format;
  if (!format || !["png", "jpeg", "webp", "avif"].includes(format)) {
    return { status: "rejected", reasons: ["unsupported-format"], sha256: hash, format };
  }
  const reasons: string[] = [];
  const width = metadata.width ?? 0;
  const height = metadata.height ?? 0;
  if (Math.max(width, height) < 1200) reasons.push("insufficient-resolution");
  if (/\b(text|overlay|watermark|logo)\b/i.test(`${image.sourceImageId ?? ""} ${image.alt ?? ""}`)) reasons.push("possible-text-overlay");

  const privateImageRoot = path.resolve(".candidate-catalog", "images");
  const resolvedDestination = path.resolve(destination);
  const roots = [
    currentRunRoot(privateImageRoot, resolvedDestination),
    path.resolve("public", "images", "products"),
  ];
  let reusablePath: string | undefined;
  for (const existingPath of (await Promise.all(roots.map(filesUnder))).flat()) {
    try {
      const existing = await fs.readFile(existingPath);
      if (crypto.createHash("sha256").update(existing).digest("hex") === hash) {
        if (isWithin(resolvedDestination, existingPath)) {
          reusablePath ??= existingPath;
          continue;
        }
        reasons.push("exact-duplicate");
        break;
      }
    } catch { /* ignore files that disappear during the audit */ }
  }
  if (reusablePath) {
    return {
      status: reasons.length ? "flagged" : "accepted",
      reasons: [...new Set(reasons)],
      sha256: hash,
      localPath: reusablePath,
      dimensions: { width, height },
      format,
    };
  }
  const base = path.join(destination, safeName(image));
  let localPath = base;
  for (let index = 2; ; index += 1) {
    try { await fs.access(localPath); localPath = `${base.replace(/(\.[^.]+)$/, `-${index}$1`)}`; }
    catch { break; }
  }
  await fs.writeFile(localPath, bytes);
  return {
    status: reasons.length ? "flagged" : "accepted",
    reasons: [...new Set(reasons)],
    sha256: hash,
    localPath,
    dimensions: { width, height },
    format,
  };
}

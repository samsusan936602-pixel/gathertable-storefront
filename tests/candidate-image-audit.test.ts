import { afterEach, beforeEach, describe, expect, it } from "vitest";
import path from "node:path";
import fs from "node:fs/promises";
import { tmpdir } from "node:os";
import { downloadAndAuditImage } from "../scripts/candidate-catalog/image-audit";

const fixtures = path.resolve("tests/fixtures/candidate-catalog/images");
const privateImageRoot = path.resolve(".candidate-catalog/images");
let runRoot: string;
let destination: string;
let extraRoots: string[];

beforeEach(async () => {
  await fs.mkdir(privateImageRoot, { recursive: true });
  runRoot = await fs.mkdtemp(path.join(privateImageRoot, "image-audit-test-"));
  destination = path.join(runRoot, "source", "product");
  extraRoots = [];
});

afterEach(async () => {
  await Promise.all([runRoot, ...extraRoots].map((root) => fs.rm(root, { recursive: true, force: true })));
});

describe("candidate image download and audit", () => {
  it("rejects production and traversal destinations", async () => {
    const bytes = await fs.readFile(path.join(fixtures, "clean-product.png"));
    expect((await downloadAndAuditImage({ sourceUrl: "https://example.test/a.png" }, path.resolve("public/images/products"), bytes)).reasons).toContain("destination-outside-candidate-root");
    expect((await downloadAndAuditImage({ sourceUrl: "https://example.test/a.png" }, path.resolve(".candidate-catalog/images/../raw"), bytes)).reasons).toContain("destination-outside-candidate-root");
  });

  it("rejects malformed source URLs", async () => {
    const result = await downloadAndAuditImage({ sourceUrl: "not a url" }, destination, new Uint8Array([1]));
    expect(result.reasons).toContain("malformed-url");
  });

  it("reuses an existing file when the same product image is retried", async () => {
    const bytes = Buffer.concat([
      await fs.readFile(path.join(fixtures, "clean-product.png")),
      Buffer.from("same-product-retry-regression"),
    ]);
    const first = await downloadAndAuditImage({ sourceUrl: "https://example.test/same.png" }, destination, bytes);
    const second = await downloadAndAuditImage({ sourceUrl: "https://example.test/same.png" }, destination, bytes);

    expect(first.status).toBe("accepted");
    expect(second.status).toBe("accepted");
    expect(second.reasons).not.toContain("exact-duplicate");
    expect(second.localPath).toBe(first.localPath);
    expect(await fs.readFile(first.localPath!)).toEqual(bytes);
  }, 15_000);

  it("does not treat a matching image from an earlier private run as a current-run duplicate", async () => {
    const earlierRun = await fs.mkdtemp(path.join(privateImageRoot, "image-audit-earlier-"));
    extraRoots.push(earlierRun);
    const bytes = Buffer.concat([
      await fs.readFile(path.join(fixtures, "clean-product.png")),
      Buffer.from("prior-run-regression"),
    ]);
    await downloadAndAuditImage(
      { sourceUrl: "https://example.test/earlier.png" },
      path.join(earlierRun, "source", "product"),
      bytes,
    );

    const result = await downloadAndAuditImage(
      { sourceUrl: "https://example.test/current.png" },
      destination,
      bytes,
    );

    expect(result.status).toBe("accepted");
    expect(result.reasons).not.toContain("exact-duplicate");
    expect(result.localPath).toContain(runRoot);
  }, 15_000);

  it("detects duplicates already present in the public catalog", async () => {
    const bytes = await fs.readFile(path.resolve("public/images/products/2-pack-dice-storage-box-with-24-compartments-1.webp"));
    const result = await downloadAndAuditImage({ sourceUrl: "https://example.test/catalog-copy.webp" }, destination, bytes);
    expect(result.reasons).toContain("exact-duplicate");
  });

  it("rejects a symlinked candidate root", async () => {
    const outside = await fs.mkdtemp(path.join(tmpdir(), "candidate-image-outside-"));
    const linked = path.join(runRoot, "linked");
    try {
      try {
        await fs.symlink(outside, linked, "junction");
      } catch { return; }
      const result = await downloadAndAuditImage(
        { sourceUrl: "https://example.test/a.png" },
        path.join(linked, "product"),
        new Uint8Array([1]),
      );
      expect(result.reasons).toContain("destination-symlink");
      expect(await fs.readdir(outside)).toEqual([]);
    } finally {
      await fs.rm(linked, { force: true });
      await fs.rm(outside, { recursive: true, force: true });
    }
  });

  it("rejects bytes that Sharp cannot decode", async () => {
    const result = await downloadAndAuditImage({ sourceUrl: "https://example.test/bad.png" }, destination, new Uint8Array([1, 2, 3]));
    expect(result.status).toBe("rejected");
    expect(result.reasons).toContain("decode-failure");
  });

  it("flags images whose longest edge is below 1200px", async () => {
    const bytes = await fs.readFile(path.join(fixtures, "small-product.png"));
    const result = await downloadAndAuditImage({ sourceUrl: "https://example.test/small-product.png" }, destination, bytes);
    expect(result.status).toBe("flagged");
    expect(result.reasons).toContain("insufficient-resolution");
  }, 15_000);

  it("detects exact duplicate bytes by SHA-256", async () => {
    const bytes = Buffer.concat([
      await fs.readFile(path.join(fixtures, "clean-product.png")),
      Buffer.from("same-run-distinct-product-regression"),
    ]);
    await downloadAndAuditImage(
      { sourceUrl: "https://example.test/first.png" },
      path.join(runRoot, "source", "product-a"),
      bytes,
    );
    const result = await downloadAndAuditImage(
      { sourceUrl: "https://example.test/second.png" },
      path.join(runRoot, "source", "product-b"),
      bytes,
    );
    expect(result.reasons).toContain("exact-duplicate");
  }, 15_000);

  it("does not infer a visible text overlay from an arbitrary Comment byte sequence", async () => {
    const bytes = Buffer.concat([
      await fs.readFile(path.join(fixtures, "clean-product.png")),
      Buffer.from("Comment"),
    ]);
    const result = await downloadAndAuditImage(
      { sourceUrl: "https://example.test/metadata-comment.png" },
      destination,
      bytes,
    );

    expect(result.status).toBe("accepted");
    expect(result.reasons).not.toContain("possible-text-overlay");
  });

  it("rejects unsupported formats", async () => {
    const result = await downloadAndAuditImage({ sourceUrl: "https://example.test/clip.gif" }, destination, Buffer.from("GIF89a"));
    expect(result.status).toBe("rejected");
    expect(result.reasons).toContain("unsupported-format");
  });

  it("flags obvious text overlays for visual review", async () => {
    const bytes = await fs.readFile(path.join(fixtures, "text-overlay.png"));
    const result = await downloadAndAuditImage({ sourceUrl: "https://example.test/image.png", alt: "SALE text" }, destination, bytes);
    expect(result.status).toBe("flagged");
    expect(result.reasons).toContain("possible-text-overlay");
  }, 15_000);
});

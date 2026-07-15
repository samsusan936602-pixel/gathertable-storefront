import { afterEach, describe, expect, it } from "vitest";
import { mkdtemp, mkdir, readFile, writeFile, rm, symlink, unlink } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";
import { ingestCandidates, isAllowedImageOutputRelationship, releaseIngestionLock, type IngestionConfig } from "../scripts/candidate-catalog/ingest";
import { approvedSources } from "../scripts/candidate-catalog/sources";
import type { CandidateRecord } from "../src/types/candidate-catalog";
import { fingerprintCandidateSource, type SourceAdmissionDecision } from "../scripts/candidate-catalog/source-admission";
import type { CandidateSource } from "../scripts/candidate-catalog/sources";
import {
  candidateTargets,
  runCandidateAudit,
  selectAdmittedSources,
} from "../scripts/audit-candidate-products";

const temporaryOutputDirs = new Set<string>();
async function temporaryOutput(prefix: string): Promise<string> {
  const outputDir = await mkdtemp(path.join(tmpdir(), `${prefix}-`));
  temporaryOutputDirs.add(outputDir);
  return outputDir;
}
async function temporaryPrivateImageOutput(): Promise<string> {
  const imageOutputDir = path.join(process.cwd(), ".candidate-catalog", "images", `test-${randomUUID()}`);
  await mkdir(imageOutputDir, { recursive: true });
  temporaryOutputDirs.add(imageOutputDir);
  return imageOutputDir;
}
afterEach(async () => {
  await Promise.all([...temporaryOutputDirs].map((outputDir) => rm(outputDir, { recursive: true, force: true })));
  temporaryOutputDirs.clear();
});

const consumerTitle = (id: string): string => {
  const bytes = Buffer.from(id, "utf8");
  const decimal = BigInt(`0x${bytes.toString("hex")}`).toString(10);
  const modelParts = decimal.match(/.{1,5}/g)?.map((part) => `X${part}`).join(" ") ?? "X0";
  return `Generic Accessory X${bytes.length} ${modelParts}`;
};

const record = (id: string, category: CandidateRecord["product"]["category"] = "dice-accessories"): CandidateRecord => ({
  product: { candidateId: id, sourceProductId: id, sourceUrl: `https://shop.example.test/products/${id}`, sourceMerchant: "Example", originalTitle: consumerTitle(id), presentationTitle: consumerTitle(id), category, sourceSku: `SKU-${id}`, material: "Wood" },
  variants: [{ sku: `SKU-${id}`, price: { amount: "10", currency: "USD", capturedAt: "2026-01-01T00:00:00Z" }, options: {}, stock: true }],
  optionValues: {}, purchasableCombinations: [{}], images: [{ sourceUrl: `https://shop.example.test/images/${id}.png` }],
  audit: { capturedAt: "2026-01-01T00:00:00Z", rightsStatus: "unverified-research-only", reviewStatus: "pending", rejectionReasons: [] },
  provenance: { sourceMerchant: "Example", sourceProductUrl: `https://shop.example.test/products/${id}`, capturedAt: "2026-01-01T00:00:00Z" },
});

const fingerprintA = "a".repeat(64);
const fingerprintB = "b".repeat(64);

describe("candidate ingestion", () => {
  it("allows private-root equality only for an implicit image output", () => {
    const privateRoot = path.resolve(tmpdir(), `private-images-${randomUUID()}`);
    expect(isAllowedImageOutputRelationship(privateRoot, privateRoot, false)).toBe(true);
    expect(isAllowedImageOutputRelationship(privateRoot, privateRoot, true)).toBe(false);
    expect(isAllowedImageOutputRelationship(privateRoot, path.join(privateRoot, "run"), false)).toBe(true);
    expect(isAllowedImageOutputRelationship(privateRoot, path.join(privateRoot, "run"), true)).toBe(true);
    expect(isAllowedImageOutputRelationship(privateRoot, path.resolve(privateRoot, "..", "outside"), false)).toBe(false);
  });

  it("defines unique, explicit, HTTPS candidate collection sources", () => {
    expect(new Set(approvedSources.map(({ id }) => id)).size).toBe(approvedSources.length);
    for (const source of approvedSources) {
      expect(source.url).toMatch(/^https:\/\//);
      expect(new URL(source.url!).hostname).toMatch(new RegExp(`${source.domain.replaceAll(".", "\\.")}$`));
      expect(source.context?.category).toBeTruthy();
      if (source.parser === "html-collection") expect(source.productLinkSelector).toBeTruthy();
    }
  });

  it("resumes from records, preserves prior successes, and reports source failures", async () => {
    const outputDir = await temporaryOutput("candidate-ingestion");
    const config: IngestionConfig = { outputDir, sources: [
      { id: "good", domain: "shop.example.test", load: async () => [record("new")] },
      { id: "bad", domain: "bad.example.test", load: async () => { throw new Error("offline"); } },
    ] };
    const first = await ingestCandidates(config);
    expect(first.errors).toHaveLength(1);
    expect(first.records.map((item) => item.product.candidateId)).toContain("new");
    const second = await ingestCandidates({ ...config, sources: [{ id: "good", domain: "shop.example.test", load: async () => { throw new Error("down"); } }] });
    expect(second.records.map((item) => item.product.candidateId)).toContain("new");
  });

  it("removes stale records and owners from sources outside the allowed admission set", async () => {
    const outputDir = await temporaryOutput("candidate-allowed-sources");
    await ingestCandidates({
      outputDir,
      sources: [
        { id: "source-a", domain: "a.example.test", load: async () => [record("from-a")] },
        { id: "source-b", domain: "b.example.test", load: async () => [record("from-b")] },
      ],
    });

    const rerun = await ingestCandidates({
      outputDir,
      sources: [{ id: "source-a", domain: "a.example.test", load: async () => { throw new Error("raw cache should resume"); } }],
      allowedSourceIds: ["source-a"],
      minimumTargets: { "dice-accessories": 2 },
    });

    expect(rerun.records.map(({ product }) => product.candidateId)).toEqual(["from-a"]);
    expect(rerun.counts.accepted).toBe(1);
    expect(rerun.minimumTargetsMet).toBe(false);
    expect(rerun.report).toContain("dice-accessories: 1/2");
    expect(JSON.parse(await readFile(path.join(outputDir, "source-owners.json"), "utf8"))).toEqual({ "from-a": "source-a" });
  });

  it("fails closed for an allowed existing record whose owner is missing", async () => {
    const outputDir = await temporaryOutput("candidate-missing-owner");
    await ingestCandidates({
      outputDir,
      sources: [{ id: "source-a", domain: "a.example.test", load: async () => [record("orphaned")] }],
    });
    await writeFile(path.join(outputDir, "source-owners.json"), "{}\n", "utf8");

    const rerun = await ingestCandidates({
      outputDir,
      sources: [],
      allowedSourceIds: ["source-a"],
      minimumTargets: { "dice-accessories": 1 },
    });

    expect(rerun.records).toEqual([]);
    expect(rerun.counts.accepted).toBe(0);
    expect(rerun.minimumTargetsMet).toBe(false);
    expect(JSON.parse(await readFile(path.join(outputDir, "source-owners.json"), "utf8"))).toEqual({});
  });

  it("resumes an admitted existing record only when its valid owner remains allowed", async () => {
    const outputDir = await temporaryOutput("candidate-admitted-resume");
    await ingestCandidates({
      outputDir,
      sources: [{ id: "source-a", domain: "a.example.test", load: async () => [record("resumed")] }],
    });

    const rerun = await ingestCandidates({
      outputDir,
      sources: [],
      allowedSourceIds: ["source-a"],
      minimumTargets: { "dice-accessories": 1 },
    });

    expect(rerun.records.map(({ product }) => product.candidateId)).toEqual(["resumed"]);
    expect(rerun.minimumTargetsMet).toBe(true);
  });

  it("rejects unsafe or duplicate allowed source IDs before source or lock work", async () => {
    const outputDir = path.join(await temporaryOutput("candidate-invalid-allowed-parent"), "new-output");
    let loads = 0;
    for (const allowedSourceIds of [["../escape"], ["source-a", "source-a"]]) {
      await expect(ingestCandidates({
        outputDir,
        sources: [{ id: "source-a", domain: "a.example.test", load: async () => { loads += 1; return []; } }],
        allowedSourceIds,
      })).rejects.toThrow(/^invalid-ingestion-config$/);
    }
    expect(loads).toBe(0);
    await expect(readFile(path.join(outputDir, ".ingestion.lock"), "utf8")).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("binds resumed records and raw cache entries to the current source fingerprint", async () => {
    const outputDir = path.join(await temporaryOutput("candidate-fingerprint-parent"), "run");
    let loads = 0;
    await ingestCandidates({
      outputDir,
      sources: [{ id: "source-s", domain: "s.example.test", load: async () => {
        loads += 1;
        return [record("from-a")];
      } }],
      allowedSourceIds: ["source-s"],
      sourceFingerprints: { "source-s": fingerprintA },
      minimumTargets: { "dice-accessories": 1 },
    });

    const drifted = await ingestCandidates({
      outputDir,
      sources: [{ id: "source-s", domain: "s.example.test", load: async () => {
        loads += 1;
        return [record("from-b")];
      } }],
      allowedSourceIds: ["source-s"],
      sourceFingerprints: { "source-s": fingerprintB },
      minimumTargets: { "dice-accessories": 1 },
    });
    const resumed = await ingestCandidates({
      outputDir,
      sources: [{ id: "source-s", domain: "s.example.test", load: async () => {
        throw new Error("matching fingerprint raw cache should resume");
      } }],
      allowedSourceIds: ["source-s"],
      sourceFingerprints: { "source-s": fingerprintB },
      minimumTargets: { "dice-accessories": 1 },
    });

    expect(loads).toBe(2);
    expect(drifted.records.map(({ product }) => product.candidateId)).toEqual(["from-b"]);
    expect(drifted.minimumTargetsMet).toBe(true);
    expect(resumed.records.map(({ product }) => product.candidateId)).toEqual(["from-b"]);
    expect(resumed.minimumTargetsMet).toBe(true);
    expect(JSON.parse(await readFile(path.join(outputDir, "source-owners.json"), "utf8"))).toEqual({
      "from-b": { sourceId: "source-s", sourceFingerprint: fingerprintB },
    });
    expect(JSON.parse(await readFile(path.join(outputDir, "raw", "source-s.json"), "utf8"))).toMatchObject({
      version: 1,
      sourceId: "source-s",
      sourceFingerprint: fingerprintB,
      records: [{ product: { candidateId: "from-b" } }],
    });
  }, 15_000);

  it("reloads legacy raw data and prunes legacy ownership in fingerprint-bound mode", async () => {
    const outputDir = await temporaryOutput("candidate-fingerprint-legacy");
    await ingestCandidates({
      outputDir,
      sources: [{ id: "source-s", domain: "s.example.test", load: async () => [record("legacy")] }],
    });
    let loads = 0;
    const result = await ingestCandidates({
      outputDir,
      sources: [{ id: "source-s", domain: "s.example.test", load: async () => {
        loads += 1;
        return [record("fresh")];
      } }],
      allowedSourceIds: ["source-s"],
      sourceFingerprints: { "source-s": fingerprintA },
      minimumTargets: { "dice-accessories": 1 },
    });

    expect(loads).toBe(1);
    expect(result.records.map(({ product }) => product.candidateId)).toEqual(["fresh"]);
    expect(result.minimumTargetsMet).toBe(true);
    expect(JSON.parse(await readFile(path.join(outputDir, "source-owners.json"), "utf8"))).toEqual({
      fresh: { sourceId: "source-s", sourceFingerprint: fingerprintA },
    });
  });

  it("rejects missing, unknown, and malformed source fingerprint mappings before lock or source work", async () => {
    const parent = await temporaryOutput("candidate-invalid-fingerprint-parent");
    let loads = 0;
    const source = { id: "source-s", domain: "s.example.test", load: async () => {
      loads += 1;
      return [record("must-not-load")];
    } };
    const inherited = Object.create({ "source-s": fingerprintA }) as Record<string, string>;
    const withGetter = {} as Record<string, string>;
    Object.defineProperty(withGetter, "source-s", { enumerable: true, get: () => fingerprintA });
    const withSymbol = { "source-s": fingerprintA } as Record<string, string>;
    Object.defineProperty(withSymbol, Symbol("unknown"), { enumerable: true, value: fingerprintB });
    const invalidMappings: unknown[] = [
      {},
      { "source-s": fingerprintA, unknown: fingerprintB },
      { "source-s": "A".repeat(64) },
      { "source-s": "short" },
      { "../escape": fingerprintA },
      inherited,
      withGetter,
      withSymbol,
      [],
      null,
    ];
    for (const [index, sourceFingerprints] of invalidMappings.entries()) {
      const outputDir = path.join(parent, `run-${index}`);
      await expect(ingestCandidates({
        outputDir,
        sources: [source],
        allowedSourceIds: ["source-s"],
        sourceFingerprints: sourceFingerprints as Record<string, string>,
      })).rejects.toThrow(/^invalid-ingestion-config$/);
      await expect(readFile(path.join(outputDir, ".ingestion.lock"), "utf8")).rejects.toMatchObject({ code: "ENOENT" });
    }
    const duplicateOutput = path.join(parent, "duplicate-sources");
    await expect(ingestCandidates({
      outputDir: duplicateOutput,
      sources: [source, source],
      allowedSourceIds: ["source-s"],
      sourceFingerprints: { "source-s": fingerprintA },
    })).rejects.toThrow(/^invalid-ingestion-config$/);
    await expect(readFile(path.join(duplicateOutput, ".ingestion.lock"), "utf8")).rejects.toMatchObject({ code: "ENOENT" });
    expect(loads).toBe(0);
  });

  it("applies category caps and writes a sanitized audit report", async () => {
    const result = await ingestCandidates({ outputDir: await temporaryOutput("candidate-cap"), categoryCaps: { "dice-accessories": 1 }, sources: [
      { id: "one", domain: "one.example.test", load: async () => [record("one"), record("two")] },
    ] });
    expect(result.counts.accepted + result.counts.flagged + result.counts.rejected).toBe(2);
    expect(result.report).toContain("shop.example.test");
    expect(result.report).not.toContain("https://");
  });

  it("counts only accepted records toward caps and leaves fact rejections unchanged", async () => {
    const rejected = record("rejected");
    rejected.product.presentationTitle = "Star Wars dice tray";
    const flagged = record("flagged");
    flagged.audit.reviewStatus = "flagged";
    let imageCalls = 0;
    const result = await ingestCandidates({
      outputDir: await temporaryOutput("candidate-accepted-cap"),
      imageOutputDir: await temporaryPrivateImageOutput(),
      categoryCaps: { "dice-accessories": 1 },
      sources: [{ id: "quota", domain: "shop.example.test", load: async () => [
        rejected, flagged, record("accepted"), record("over-cap"),
      ] }],
      imageAuditor: async (_image, destination) => {
        imageCalls += 1;
        return { status: "accepted", reasons: [], sha256: "abc", localPath: `${destination}/accepted.webp`, dimensions: { width: 1600, height: 1600 }, format: "webp" };
      },
    });
    expect(result.records.find((item) => item.product.candidateId === "rejected")?.audit.rejectionReasons).toEqual(["protected-franchise"]);
    expect(result.records.find((item) => item.product.candidateId === "flagged")?.audit.reviewStatus).toBe("flagged");
    expect(result.records.find((item) => item.product.candidateId === "accepted")?.audit.reviewStatus).toBe("accepted");
    expect(result.records.find((item) => item.product.candidateId === "over-cap")?.audit.rejectionReasons).toContain("category-imbalance");
    expect(imageCalls).toBe(1);
  });

  it("lets an image rejection free the category slot for a later candidate", async () => {
    const calls: string[] = [];
    const result = await ingestCandidates({
      outputDir: await temporaryOutput("candidate-image-frees-slot"),
      imageOutputDir: await temporaryPrivateImageOutput(),
      categoryCaps: { "dice-accessories": 1 },
      sources: [{ id: "quota", domain: "shop.example.test", load: async () => [record("bad-image"), record("accepted-later"), record("over-cap")] }],
      imageAuditor: async (image, destination) => {
        calls.push(image.sourceUrl);
        if (image.sourceUrl.includes("bad-image")) return { status: "rejected", reasons: ["image-fetch-failure"] };
        return { status: "accepted", reasons: [], sha256: "abc", localPath: `${destination}/accepted.webp`, dimensions: { width: 1600, height: 1600 }, format: "webp" };
      },
    });
    expect(result.records.find((item) => item.product.candidateId === "bad-image")?.audit.reviewStatus).toBe("rejected");
    expect(result.records.find((item) => item.product.candidateId === "accepted-later")?.audit.reviewStatus).toBe("accepted");
    expect(result.records.find((item) => item.product.candidateId === "over-cap")?.audit.rejectionReasons).toContain("category-imbalance");
    expect(calls).toHaveLength(2);
    expect(calls.some((url) => url.includes("over-cap"))).toBe(false);
  });

  it("makes exactly the capped number of image calls once accepted quota is full", async () => {
    let imageCalls = 0;
    const result = await ingestCandidates({
      outputDir: await temporaryOutput("candidate-image-call-cap"),
      imageOutputDir: await temporaryPrivateImageOutput(),
      categoryCaps: { "dice-accessories": 2 },
      sources: [{ id: "quota", domain: "shop.example.test", load: async () => [record("one"), record("two"), record("three"), record("four")] }],
      imageAuditor: async (_image, destination) => {
        imageCalls += 1;
        return { status: "accepted", reasons: [], sha256: "abc", localPath: `${destination}/accepted.webp`, dimensions: { width: 1600, height: 1600 }, format: "webp" };
      },
    });
    expect(imageCalls).toBe(2);
    expect(result.records.filter((item) => item.audit.reviewStatus === "accepted")).toHaveLength(2);
    expect(result.records.filter((item) => item.audit.rejectionReasons.includes("category-imbalance"))).toHaveLength(2);
  });

  it("sanitizes source failures and rejects unsafe source ids", async () => {
    const result = await ingestCandidates({ outputDir: await temporaryOutput("candidate-safe"), sources: [
      { id: "../escape", domain: "safe.example.test", load: async () => { throw new Error("https://secret.example/x description"); } },
    ] });
    expect(result.report).not.toContain("https://");
    expect(result.report).not.toContain("description");
    expect(result.report).toContain("One or more sources failed");
    expect(result.errors[0].message).toBe("source-failure");
  });

  it("reports unmet minimums when sources are empty", async () => {
    const result = await ingestCandidates({ outputDir: await temporaryOutput("candidate-empty"), sources: [], minimumTargets: { "dice-accessories": 1 } });
    expect(result.minimumTargetsMet).toBe(false);
    expect(result.report).toContain("dice-accessories: 0/1");
  });

  it("replaces the same id but deterministically rejects duplicate ids from another source", async () => {
    const result = await ingestCandidates({ outputDir: await temporaryOutput("candidate-duplicates"), sources: [
      { id: "a", domain: "a.example.test", load: async () => [record("same")] },
      { id: "b", domain: "b.example.test", load: async () => [record("same")] },
    ] });
    expect(result.records).toHaveLength(1);
    expect(result.records[0].audit.rejectionReasons).toContain("duplicate-source-id");
  });

  it("rejects a same-domain candidate id owned by a different source before image auditing", async () => {
    const outputDir = await temporaryOutput("candidate-source-owner");
    await ingestCandidates({
      outputDir,
      sources: [{ id: "source-a", domain: "shop.example.test", load: async () => [record("owned")] }],
    });
    await rm(path.join(outputDir, "raw", "source-a.json"), { force: true });
    let imageCalls = 0;
    const result = await ingestCandidates({
      outputDir,
      imageOutputDir: await temporaryPrivateImageOutput(),
      sources: [{ id: "source-b", domain: "shop.example.test", load: async () => [record("owned")] }],
      imageAuditor: async () => {
        imageCalls += 1;
        throw new Error("must-not-run");
      },
    });
    expect(result.records).toHaveLength(1);
    expect(result.records[0].audit.rejectionReasons).toContain("duplicate-source-id");
    expect(imageCalls).toBe(0);
  });

  it("recovers prior records from a backup when records.json is malformed", async () => {
    const outputDir = await temporaryOutput("candidate-backup");
    await writeFile(`${outputDir}/records.json.bak`, JSON.stringify([record("backup")]), "utf8");
    await writeFile(`${outputDir}/records.json`, "{broken", "utf8");
    const result = await ingestCandidates({ outputDir, sources: [] });
    expect(result.records.map((item) => item.product.candidateId)).toContain("backup");
    await rm(outputDir, { recursive: true, force: true });
  });

  it("runs the configured parser through injected access/fetch and scopes cache to outputDir", async () => {
    let cacheDir = ""; const outputDir = await temporaryOutput("candidate-adapter");
    const payload = { id: "p1", title: "Tray", options: [{ name: "Title", values: ["Default Title"] }], variants: [{ id: 1, sku: "P1", price: "10", available: true }], images: ["https://img.test/p.png"] };
    const result = await ingestCandidates({ outputDir, sources: [{ id: "shop", domain: "shop.test", url: "https://shop.test/products/p1", parser: "shopify", context: { merchant: "Shop", currency: "USD", category: "dice-accessories" } }], accessCheck: async () => ({ allowed: true, reason: "allowed-by-robots", robotsUrl: "https://shop.test/robots.txt" }), fetcher: async (_url, options) => { cacheDir = options?.cacheDir ?? ""; return { url: _url, status: 200, headers: {}, body: JSON.stringify(payload), fetchedAt: "2026-01-01T00:00:00Z", cacheKey: "x", fromCache: false }; } });
    expect(result.records[0].product.sourceProductId).toBe("p1");
    expect(cacheDir.replaceAll("\\", "/")).toBe(`${outputDir.replaceAll("\\", "/")}/cache`);
  });

  it("records access denial without invoking the fetcher", async () => {
    let called = false;
    const result = await ingestCandidates({ outputDir: await temporaryOutput("candidate-denied"), sources: [{ id: "denied", domain: "denied.test", url: "https://denied.test/p", parser: "shopify", context: { merchant: "Denied", currency: "USD", category: "dice-accessories" } }], accessCheck: async () => ({ allowed: false, reason: "disallowed-by-robots", robotsUrl: "https://denied.test/robots.txt" }), fetcher: async () => { called = true; throw new Error("must not call"); } });
    expect(called).toBe(false); expect(result.errors[0].message).toBe("source-access-denied");
  });

  it("does not apply a category cap to a same-id replacement", async () => {
    const outputDir = await temporaryOutput("candidate-replace");
    await ingestCandidates({ outputDir, categoryCaps: { "dice-accessories": 1 }, sources: [{ id: "s", domain: "shop.test", load: async () => [record("same")] }] });
    await rm(path.join(outputDir, "raw", "s.json"), { force: true });
    const replacement = record("same");
    replacement.product.presentationTitle = "Fresh replacement";
    replacement.product.originalTitle = "Fresh replacement";
    const result = await ingestCandidates({ outputDir, categoryCaps: { "dice-accessories": 1 }, sources: [{ id: "s", domain: "shop.test", load: async () => [replacement] }] });
    expect(result.records[0].audit.rejectionReasons).not.toContain("category-imbalance");
    expect(result.records[0].audit.reviewStatus).toBe("accepted");
    expect(result.records[0].product.presentationTitle).toBe("Fresh replacement");
    expect(JSON.parse(await readFile(path.join(outputDir, "source-owners.json"), "utf8"))).toEqual({ same: "s" });
    await rm(outputDir, { recursive: true, force: true });
  });

  it("counts only accepted records toward explicit category targets", async () => {
    const categories = [
      "dice-accessories",
      "card-game-tools",
      "game-night-accessories",
      "miniature-gaming-accessories",
      "rpg-accessories",
    ] as const;
    const sources = categories.map((category) => ({
      id: category,
      domain: "shop.example.test",
      load: async () => [record(`${category}-1`, category), record(`${category}-2`, category)],
    }));
    const targets = Object.fromEntries(categories.map((category) => [category, 2]));
    const outputDir = await temporaryOutput("candidate-five-targets");
    const result = await ingestCandidates({
      outputDir,
      sources,
      categoryCaps: targets,
      minimumTargets: targets,
    });
    expect(result.minimumTargetsMet).toBe(true);
    for (const category of categories) {
      expect(result.records.filter((item) =>
        item.product.category === category && item.audit.reviewStatus === "accepted",
      )).toHaveLength(2);
    }
    await rm(outputDir, { recursive: true, force: true });
  });

  it("fetches Shopify collection products through the injected cache", async () => {
    const payload = { products: [{
      id: "p1", handle: "tray", title: "Tray",
      body_html: "<p>Material: Wood</p><p>Dimensions: 12 x 12 inches</p>",
      options: [{ name: "Title", values: ["Default Title"] }],
      variants: [{ id: 1, sku: "P1", price: "10", available: true }],
      images: ["https://img.test/p.png"],
    }] };
    const outputDir = await temporaryOutput("candidate-shopify-collection");
    const result = await ingestCandidates({
      outputDir,
      sources: [{
        id: "shop-collection", domain: "shop.test",
        url: "https://shop.test/collections/trays/products.json?limit=250",
        parser: "shopify-collection",
        context: { merchant: "Shop", currency: "USD", category: "dice-accessories" },
      }],
      accessCheck: async () => ({ allowed: true, reason: "allowed-by-robots", robotsUrl: "https://shop.test/robots.txt" }),
      fetcher: async (url) => ({ url, status: 200, headers: {}, body: JSON.stringify(payload), fetchedAt: "2026-07-14T00:00:00.000Z", cacheKey: "x", fromCache: false }),
    });
    expect(result.records[0].product.sourceUrl).toBe("https://shop.test/products/tray");
    await rm(outputDir, { recursive: true, force: true });
  });

  it("checks access for an HTML listing and every discovered product before fetching", async () => {
    const listingUrl = "https://shop.test/collections/trays";
    const productUrls = ["https://shop.test/products/one", "https://shop.test/products/two"];
    const accessCalls: string[] = [];
    const fetchCalls: string[] = [];
    const productHtml = (id: string) => `<script type="application/ld+json">${JSON.stringify({
      "@type": "Product", productID: id, name: `Tray ${id}`, sku: `SKU-${id}`,
      image: `https://img.test/${id}.png`,
      offers: { "@type": "Offer", sku: `SKU-${id}`, price: "10", priceCurrency: "USD", availability: "InStock" },
    })}</script><table class="product-specifications"><tr><th>Material</th><td>Wood</td></tr></table>`;
    const outputDir = await temporaryOutput("candidate-html-collection");
    const result = await ingestCandidates({
      outputDir,
      sources: [{
        id: "html-collection", domain: "shop.test", url: listingUrl,
        parser: "html-collection", productLinkSelector: ".card-title",
        context: { merchant: "Shop", currency: "USD", category: "dice-accessories" },
      }],
      accessCheck: async (url) => {
        accessCalls.push(url);
        return { allowed: true, reason: "allowed-by-robots", robotsUrl: "https://shop.test/robots.txt" };
      },
      fetcher: async (url) => {
        fetchCalls.push(url);
        const body = url === listingUrl
          ? productUrls.map((productUrl) => `<a class="card-title" href="${productUrl}">Product</a>`).join("")
          : productHtml(url.endsWith("one") ? "one" : "two");
        return { url, status: 200, headers: {}, body, fetchedAt: "2026-07-14T00:00:00.000Z", cacheKey: url, fromCache: false };
      },
    });
    expect(accessCalls).toEqual([listingUrl, ...productUrls]);
    expect(fetchCalls).toEqual([listingUrl, ...productUrls]);
    expect(result.records.filter((item) => item.audit.reviewStatus === "accepted")).toHaveLength(2);
    await rm(outputDir, { recursive: true, force: true });
  });

  it("runs private image auditing only after product acceptance", async () => {
    const outputDir = await temporaryOutput("candidate-image-stage");
    const imageOutputDir = await temporaryPrivateImageOutput();
    const destinations: string[] = [];
    const result = await ingestCandidates({
      outputDir,
      imageOutputDir,
      sources: [{ id: "images", domain: "shop.example.test", load: async () => [record("with-image")] }],
      imageAuditor: async (_image, destination) => {
        destinations.push(destination);
        return {
          status: "accepted", reasons: [], sha256: "abc",
          localPath: `${destination}/accepted.webp`,
          dimensions: { width: 1600, height: 1600 }, format: "webp",
        };
      },
    });
    expect(destinations).toHaveLength(1);
    expect(path.dirname(destinations[0])).toBe(path.resolve(imageOutputDir, "images"));
    expect(result.records[0].images[0].localPath).toBe(`${destinations[0]}/accepted.webp`);
    await rm(outputDir, { recursive: true, force: true });
  });

  it("writes audited images to an explicit private image root split from the run output", async () => {
    const outputDir = await temporaryOutput("candidate-split-run");
    const imageOutputDir = await temporaryPrivateImageOutput();
    const destinations: string[] = [];
    await ingestCandidates({
      outputDir,
      imageOutputDir,
      sources: [{ id: "images", domain: "shop.example.test", load: async () => [record("split-root")] }],
      imageAuditor: async (_image, destination) => {
        destinations.push(destination);
        return { status: "accepted", reasons: [], sha256: "abc", localPath: `${destination}/accepted.webp`, dimensions: { width: 1600, height: 1600 }, format: "webp" };
      },
    });
    expect(destinations).toHaveLength(1);
    expect(path.dirname(destinations[0])).toBe(path.resolve(imageOutputDir, "images"));
    expect(path.relative(path.resolve(imageOutputDir), destinations[0]).startsWith("..")).toBe(false);
    const defaultRootRelative = path.relative(path.resolve(outputDir, "images"), destinations[0]);
    expect(path.isAbsolute(defaultRootRelative) || defaultRootRelative.startsWith("..")).toBe(true);
  });

  it("rejects an explicit public image root before invoking the auditor", async () => {
    let imageCalls = 0;
    await expect(ingestCandidates({
      outputDir: await temporaryOutput("candidate-unsafe-image-root"),
      imageOutputDir: path.join(process.cwd(), "public", "candidate-images"),
      sources: [{ id: "images", domain: "shop.example.test", load: async () => [record("unsafe-root")] }],
      imageAuditor: async () => {
        imageCalls += 1;
        return { status: "rejected", reasons: ["image-fetch-failure"] };
      },
    })).rejects.toThrow(/^unsafe-image-output-dir$/);
    expect(imageCalls).toBe(0);
  });

  it.each(["temporary", "public"])("rejects an unsafe %s default image root before loading sources", async (kind) => {
    const outputDir = kind === "temporary"
      ? await temporaryOutput("candidate-unsafe-default")
      : path.join(process.cwd(), "public", `candidate-test-${randomUUID()}`);
    temporaryOutputDirs.add(outputDir);
    let loads = 0;
    let imageCalls = 0;
    await expect(ingestCandidates({
      outputDir,
      sources: [{ id: "images", domain: "shop.example.test", load: async () => {
        loads += 1;
        return [record("unsafe-default")];
      } }],
      imageAuditor: async () => {
        imageCalls += 1;
        return { status: "rejected", reasons: ["image-fetch-failure"] };
      },
    })).rejects.toThrow(/^unsafe-image-output-dir$/);
    expect(loads).toBe(0);
    expect(imageCalls).toBe(0);
  });

  it("rejects a junction image root that escapes the private hierarchy", async () => {
    const target = await temporaryOutput("candidate-junction-target");
    const privateRoot = path.join(process.cwd(), ".candidate-catalog", "images");
    await mkdir(privateRoot, { recursive: true });
    const junction = path.join(privateRoot, `test-junction-${randomUUID()}`);
    await symlink(target, junction, "junction");
    let loads = 0;
    let imageCalls = 0;
    try {
      await expect(ingestCandidates({
        outputDir: await temporaryOutput("candidate-junction-run"),
        imageOutputDir: junction,
        sources: [{ id: "images", domain: "shop.example.test", load: async () => {
          loads += 1;
          return [record("junction")];
        } }],
        imageAuditor: async () => {
          imageCalls += 1;
          return { status: "rejected", reasons: ["image-fetch-failure"] };
        },
      })).rejects.toThrow(/^unsafe-image-output-dir$/);
      expect(loads).toBe(0);
      expect(imageCalls).toBe(0);
    } finally {
      await unlink(junction).catch(() => undefined);
    }
  });

  it("rechecks private-root containment if the image root is swapped during source loading", async () => {
    const imageOutputDir = await temporaryPrivateImageOutput();
    const target = await temporaryOutput("candidate-swapped-root-target");
    let imageCalls = 0;
    try {
      const result = await ingestCandidates({
        outputDir: await temporaryOutput("candidate-swapped-root-run"),
        imageOutputDir,
        sources: [{ id: "images", domain: "shop.example.test", load: async () => {
          await rm(imageOutputDir, { recursive: true, force: true });
          await symlink(target, imageOutputDir, "junction");
          return [record("swapped-root")];
        } }],
        imageAuditor: async () => {
          imageCalls += 1;
          return { status: "rejected", reasons: ["image-fetch-failure"] };
        },
      });
      expect(result.records[0].audit.rejectionReasons).toContain("image-audit-failure");
      expect(imageCalls).toBe(0);
    } finally {
      await unlink(imageOutputDir).catch(() => undefined);
    }
  });

  it("turns an image pipeline exception into a candidate rejection and continues filling quota", async () => {
    const outputDir = await temporaryOutput("candidate-image-exception");
    const calls: string[] = [];
    const result = await ingestCandidates({
      outputDir,
      imageOutputDir: await temporaryPrivateImageOutput(),
      categoryCaps: { "dice-accessories": 1 },
      sources: [{ id: "images", domain: "shop.example.test", load: async () => [record("throws"), record("fills-slot"), record("over-cap")] }],
      imageAuditor: async (image, destination) => {
        calls.push(image.sourceUrl);
        if (image.sourceUrl.includes("throws")) throw new Error("private-auditor-detail");
        return { status: "accepted", reasons: [], sha256: "abc", localPath: `${destination}/accepted.webp`, dimensions: { width: 1600, height: 1600 }, format: "webp" };
      },
    });
    expect(result.records.find((item) => item.product.candidateId === "throws")?.audit.rejectionReasons).toContain("image-audit-failure");
    expect(result.records.find((item) => item.product.candidateId === "fills-slot")?.audit.reviewStatus).toBe("accepted");
    expect(result.records.find((item) => item.product.candidateId === "over-cap")?.audit.rejectionReasons).toContain("category-imbalance");
    expect(calls).toHaveLength(2);
    await ingestCandidates({ outputDir, sources: [] });
  });

  it("rejects invalid cap and minimum target values before lock or source work", async () => {
    const invalidValues = [Number.NaN, Number.POSITIVE_INFINITY, -1, 0.5];
    let loads = 0;
    let imageCalls = 0;
    for (const invalid of invalidValues) {
      for (const field of ["categoryCaps", "minimumTargets"] as const) {
        await expect(ingestCandidates({
          outputDir: await temporaryOutput(`candidate-invalid-${field}`),
          [field]: { "dice-accessories": invalid },
          sources: [{ id: "invalid", domain: "shop.example.test", load: async () => {
            loads += 1;
            return [record("invalid")];
          } }],
          imageAuditor: async () => {
            imageCalls += 1;
            return { status: "rejected", reasons: ["image-fetch-failure"] };
          },
        })).rejects.toThrow(/^invalid-ingestion-config$/);
      }
    }
    expect(loads).toBe(0);
    expect(imageCalls).toBe(0);
  });

  it("meets minimum targets from accepted records only", async () => {
    const rejected = record("minimum-rejected");
    rejected.product.presentationTitle = "Pokemon dice tray";
    const flagged = record("minimum-flagged");
    flagged.audit.reviewStatus = "flagged";
    const result = await ingestCandidates({
      outputDir: await temporaryOutput("candidate-minimum-accepted"),
      sources: [{ id: "minimum", domain: "shop.example.test", load: async () => [rejected, flagged, record("minimum-accepted")] }],
      minimumTargets: { "dice-accessories": 2 },
    });
    expect(result.minimumTargetsMet).toBe(false);
    expect(result.report).toContain("dice-accessories: 1/2");
  });

  it("contains image destinations when a source product id is a traversal payload", async () => {
    const outputDir = await mkdtemp(path.join(tmpdir(), "candidate-image-containment-"));
    const imageOutputDir = await temporaryPrivateImageOutput();
    const unsafe = record("contained");
    unsafe.product.sourceProductId = "../../outside?secret";
    let destination = "";
    try {
      await ingestCandidates({
        outputDir,
        imageOutputDir,
        sources: [{ id: "images", domain: "shop.example.test", load: async () => [unsafe] }],
        imageAuditor: async (_image, received) => {
          destination = received;
          return { status: "rejected", reasons: ["image-fetch-failure"] };
        },
      });
      const imageRoot = path.resolve(imageOutputDir, "images");
      const relative = path.relative(imageRoot, path.resolve(destination));
      expect(relative).not.toBe("");
      expect(relative.startsWith("..") || path.isAbsolute(relative)).toBe(false);
      expect(destination).not.toContain("outside");
    } finally {
      await rm(outputDir, { recursive: true, force: true });
    }
  });

  it("allows only one ingestion writer per output directory and releases its lock", async () => {
    const outputDir = await temporaryOutput("candidate-ingestion-lock");
    let release!: () => void;
    let started!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const didStart = new Promise<void>((resolve) => { started = resolve; });
    const first = ingestCandidates({
      outputDir,
      sources: [{ id: "slow", domain: "shop.example.test", load: async () => {
        started();
        await gate;
        return [record("slow")];
      } }],
    });
    try {
      await didStart;
      await expect(ingestCandidates({ outputDir, sources: [] })).rejects.toThrow(/^ingestion-already-running$/);
    } finally {
      release();
      await first;
      await ingestCandidates({ outputDir, sources: [] });
      await rm(outputDir, { recursive: true, force: true });
    }
  });

  it("attempts lock removal after close failure and reports a safe cleanup error", async () => {
    let removed = false;
    await expect(releaseIngestionLock(
      async () => { throw new Error("private-close-detail"); },
      async () => { removed = true; },
    )).rejects.toThrow(/^ingestion-lock-cleanup-failure$/);
    expect(removed).toBe(true);
  });

  it("suppresses cleanup errors when preserving an original ingestion failure", async () => {
    let removed = false;
    await expect(releaseIngestionLock(
      async () => { throw new Error("private-close-detail"); },
      async () => { removed = true; throw new Error("private-remove-detail"); },
      true,
    )).resolves.toBeUndefined();
    expect(removed).toBe(true);
  });
});

const configuredSource = (
  id: string,
  category: CandidateRecord["product"]["category"] = "dice-accessories",
): CandidateSource => ({
  id,
  domain: `${id}.example.test`,
  url: `https://${id}.example.test/products.json`,
  parser: "shopify-collection",
  context: { merchant: id, currency: "USD", category },
});

const admissionDecision = (
  source: CandidateSource,
  admitted = true,
): SourceAdmissionDecision => ({
  sourceId: source.id,
  domain: source.domain,
  sourceFingerprint: fingerprintCandidateSource(source),
  sampleSize: 5,
  passCount: admitted ? 4 : 0,
  passRate: admitted ? 0.8 : 0,
  rejectionCodes: admitted ? {} : { "protected-franchise": 1 },
  category: source.context?.category ?? null,
  estimatedCategoryContribution: admitted ? 4 : 0,
  admitted,
});

async function auditFixture() {
  const rootDir = await temporaryOutput("candidate-audit-run");
  const runId = "run-1";
  const runDir = path.join(rootDir, ".candidate-catalog", "runs", runId);
  await mkdir(runDir, { recursive: true });
  return { rootDir, runId, runDir, admissionPath: path.join(runDir, "source-admission.json") };
}

describe("candidate audit admission gate", () => {
  it("keeps all five candidate targets fixed at 25", () => {
    expect(candidateTargets).toEqual({
      "dice-accessories": 25,
      "card-game-tools": 25,
      "game-night-accessories": 25,
      "miniature-gaming-accessories": 25,
      "rpg-accessories": 25,
    });
  });

  it("selects admitted sources only while preserving configured source order", () => {
    const first = configuredSource("first");
    const second = configuredSource("second");
    const third = configuredSource("third");
    expect(selectAdmittedSources(
      [first, second, third],
      [admissionDecision(third), admissionDecision(first, false), admissionDecision(second)],
    )).toEqual([second, third]);
  });

  it("fails closed for unknown admitted IDs and duplicate decision or configured IDs", () => {
    const source = configuredSource("known");
    const unknown = configuredSource("stale");
    expect(() => selectAdmittedSources([source], [admissionDecision(unknown)])).toThrow("invalid-source-admission");
    expect(() => selectAdmittedSources([source], [admissionDecision(source), admissionDecision(source)])).toThrow("invalid-source-admission");
    expect(() => selectAdmittedSources([source, source], [admissionDecision(source)])).toThrow("invalid-source-admission");
  });

  it("fails closed for admitted domain/category mismatch, missing context, and no admitted sources", () => {
    const source = configuredSource("known");
    expect(() => selectAdmittedSources([source], [{ ...admissionDecision(source), domain: "old.example.test" }])).toThrow("invalid-source-admission");
    expect(() => selectAdmittedSources([source], [{ ...admissionDecision(source), category: "rpg-accessories" }])).toThrow("invalid-source-admission");
    expect(() => selectAdmittedSources([{ ...source, context: undefined }], [admissionDecision(source)])).toThrow("invalid-source-admission");
    expect(() => selectAdmittedSources([source], [admissionDecision(source, false)])).toThrow("no-admitted-sources");
  });

  it("runtime-validates decisions passed directly to the pure selector", () => {
    const source = configuredSource("known");
    expect(() => selectAdmittedSources(
      [source],
      [null] as unknown as SourceAdmissionDecision[],
    )).toThrow("invalid-source-admission");
    expect(() => selectAdmittedSources(
      [source],
      [{ ...admissionDecision(source), category: null }],
    )).toThrow("invalid-source-admission");
    expect(() => selectAdmittedSources(
      [source],
      [{ ...admissionDecision(source), privateProductFacts: ["secret"] } as SourceAdmissionDecision],
    )).toThrow("invalid-source-admission");
  });

  it.each([
    ["forged admitted zero sample", { sampleSize: 0, passCount: 0, passRate: 0, estimatedCategoryContribution: 0, admitted: true }],
    ["mismatched rate", { passRate: 0.6 }],
    ["mismatched estimate", { estimatedCategoryContribution: 3 }],
    ["mismatched admission boolean", { admitted: false }],
    ["sample beyond the five-record bound", { sampleSize: 6, passCount: 4, passRate: 4 / 6, estimatedCategoryContribution: 4, admitted: true }],
  ])("rejects %s", (_label, overrides) => {
    const source = configuredSource("known");
    expect(() => selectAdmittedSources(
      [source],
      [{ ...admissionDecision(source), ...overrides }],
    )).toThrow("invalid-source-admission");
  });

  it("rejects inherited decision fields but accepts own fields on a null prototype", () => {
    const source = configuredSource("known");
    const inherited = Object.create(admissionDecision(source)) as SourceAdmissionDecision;
    expect(() => selectAdmittedSources([source], [inherited])).toThrow("invalid-source-admission");
    const ownNullPrototype = Object.assign(Object.create(null), admissionDecision(source)) as SourceAdmissionDecision;
    expect(selectAdmittedSources([source], [ownNullPrototype])).toEqual([source]);
  });

  it.each([
    ["id", (source: CandidateSource) => ({ ...source, id: "changed" })],
    ["domain", (source: CandidateSource) => ({ ...source, domain: "changed.test" })],
    ["URL", (source: CandidateSource) => ({ ...source, url: `${source.url}?changed=1` })],
    ["parser", (source: CandidateSource) => ({ ...source, parser: "shopify" as const })],
    ["selector", (source: CandidateSource) => ({ ...source, productLinkSelector: "a.changed" })],
    ["merchant", (source: CandidateSource) => ({ ...source, context: { ...source.context!, merchant: "Changed" } })],
    ["currency", (source: CandidateSource) => ({ ...source, context: { ...source.context!, currency: "EUR" } })],
    ["category", (source: CandidateSource) => ({ ...source, context: { ...source.context!, category: "rpg-accessories" as const } })],
    ["load adapter presence", (source: CandidateSource) => ({ ...source, load: async () => [] })],
  ])("rejects admitted source %s drift from its fingerprint", (_label, drift) => {
    const source = { ...configuredSource("known"), parser: "html-collection" as const, productLinkSelector: "a.product" };
    expect(() => selectAdmittedSources([drift(source)], [admissionDecision(source)]))
      .toThrow("invalid-source-admission");
  });

  it("selects a source whose complete configuration matches its admission fingerprint", () => {
    const source = configuredSource("known");
    expect(selectAdmittedSources([structuredClone(source)], [admissionDecision(source)])).toEqual([source]);
  });

  it.each([
    ["missing", undefined],
    ["malformed", "{broken"],
    ["invalid shape", JSON.stringify([{ sourceId: "known", admitted: true }])],
  ])("rejects a %s admission file before ingestion", async (_label, contents) => {
    const fixture = await auditFixture();
    if (contents !== undefined) await writeFile(fixture.admissionPath, contents, "utf8");
    let ingestionCalls = 0;
    await expect(runCandidateAudit({
      ...fixture,
      networkEnabled: true,
      sources: [configuredSource("known")],
      ingest: async () => { ingestionCalls += 1; throw new Error("must-not-run"); },
    })).rejects.toThrow("invalid-source-admission");
    expect(ingestionCalls).toBe(0);
  });

  it("rejects a symlink admission file before ingestion", async () => {
    const fixture = await auditFixture();
    const target = path.join(fixture.rootDir, "outside");
    const source = configuredSource("known");
    await mkdir(target);
    await symlink(target, fixture.admissionPath, "junction");
    let ingestionCalls = 0;
    await expect(runCandidateAudit({
      ...fixture,
      networkEnabled: true,
      sources: [source],
      ingest: async () => { ingestionCalls += 1; throw new Error("must-not-run"); },
    })).rejects.toThrow("invalid-source-admission");
    expect(ingestionCalls).toBe(0);
  });

  it.each([
    ["missing network flag", { networkEnabled: false, runId: "run-1" }],
    ["missing run ID", { networkEnabled: true, runId: undefined }],
  ])("rejects %s with zero ingestion calls", async (_label, overrides) => {
    const rootDir = await temporaryOutput("candidate-audit-guard");
    let ingestionCalls = 0;
    await expect(runCandidateAudit({
      rootDir,
      ...overrides,
      sources: [configuredSource("known")],
      ingest: async () => { ingestionCalls += 1; throw new Error("must-not-run"); },
    })).rejects.toThrow();
    expect(ingestionCalls).toBe(0);
  });

  it.each([[true, 0], [false, 2]] as const)(
    "passes exact run paths and admitted sources and maps minimum status %s to exit %s",
    async (minimumTargetsMet, expectedExitCode) => {
      const fixture = await auditFixture();
      const rejected = configuredSource("rejected");
      const admitted = configuredSource("admitted", "rpg-accessories");
      const decisions = [admissionDecision(rejected, false), admissionDecision(admitted)];
      const admissionContents = `${JSON.stringify(decisions)}\n`;
      await writeFile(fixture.admissionPath, admissionContents, "utf8");
      const rootRecords = path.join(fixture.rootDir, ".candidate-catalog", "records.json");
      await writeFile(rootRecords, "root-sentinel", "utf8");
      let received: IngestionConfig | undefined;
      const result = await runCandidateAudit({
        ...fixture,
        networkEnabled: true,
        sources: [rejected, admitted],
        imageAuditor: async () => ({ status: "rejected", reasons: ["image-fetch-failure"] }),
        ingest: async (config) => {
          received = config;
          return {
            records: [], counts: { accepted: 0, flagged: 0, rejected: 0 }, errors: [],
            report: "# sanitized report\n", minimumTargetsMet,
          };
        },
      });
      expect(received?.outputDir).toBe(fixture.runDir);
      expect(received?.imageOutputDir).toBe(path.join(fixture.rootDir, ".candidate-catalog", "images", fixture.runId));
      expect(received?.sources).toEqual([admitted]);
      expect(received?.allowedSourceIds).toEqual([admitted.id]);
      expect(received?.sourceFingerprints).toEqual({
        [admitted.id]: decisions[1].sourceFingerprint,
      });
      expect(received?.categoryCaps).toBe(candidateTargets);
      expect(received?.minimumTargets).toBe(candidateTargets);
      expect(received?.imageAuditor).toBeTypeOf("function");
      expect(result).toMatchObject({ report: "# sanitized report\n", exitCode: expectedExitCode });
      expect(await readFile(rootRecords, "utf8")).toBe("root-sentinel");
      expect(await readFile(fixture.admissionPath, "utf8")).toBe(admissionContents);
    },
  );
});

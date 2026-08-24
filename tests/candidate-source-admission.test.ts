import { describe, expect, it, vi } from "vitest";
import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative, resolve } from "node:path";

import { auditCandidate } from "../scripts/candidate-catalog/product-audit";
import { SourceLoadError, type SourceLoadResult } from "../scripts/candidate-catalog/source-loader";
import { approvedSources, proposedSources, type CandidateSource } from "../scripts/candidate-catalog/sources";
import {
  resolveCandidateRunPaths,
  runSourceAdmission,
  validateCandidateRunId,
} from "../scripts/admit-candidate-sources";
import {
  admitSources,
  type AdmissionDependencies,
  evaluateSourceAdmission,
  fingerprintCandidateSource,
  renderAdmissionMarkdown,
  SourceAdmissionError,
  type SourceAdmissionDecision,
} from "../scripts/candidate-catalog/source-admission";
import type { CandidateAudit, CandidateRecord } from "../src/types/candidate-catalog";

const capturedAt = "2026-07-14T00:00:00.000Z";
const source: CandidateSource = {
  id: "sample",
  domain: "shop.test",
  url: "https://shop.test/collections/sample",
  parser: "html-collection",
  productLinkSelector: "a.product",
  context: { merchant: "Shop", currency: "USD", category: "dice-accessories" },
};

function record(index: number, valid = true, overrides: Partial<CandidateRecord["product"]> = {}): CandidateRecord {
  return {
    product: {
      candidateId: `sample-${index}`,
      sourceProductId: `p${index}`,
      sourceUrl: `https://shop.test/products/${index}`,
      sourceMerchant: "Shop",
      originalTitle: `Generic Tray ${index}`,
      presentationTitle: `Generic Tray ${index}`,
      category: "dice-accessories",
      ...(valid ? {
        sourceSku: `SKU-${index}`,
        material: "Wood",
        availabilityText: "In stock",
      } : {}),
      ...overrides,
    },
    variants: [{
      ...(valid ? { sku: `SKU-${index}`, stock: true } : {}),
      price: { amount: "10.00", currency: "USD", capturedAt },
      options: {},
    }],
    optionValues: {},
    purchasableCombinations: [{}],
    images: [{ sourceUrl: `https://img.test/${index}.webp`, alt: `Image ${index}` }],
    audit: {
      capturedAt,
      rightsStatus: "unverified-research-only",
      reviewStatus: "pending",
      rejectionReasons: [],
    },
    provenance: {
      sourceMerchant: "Shop",
      sourceProductUrl: `https://shop.test/products/${index}`,
      capturedAt,
    },
  };
}

function sampleResult(sampleSize: number, passCount: number): SourceLoadResult {
  return {
    attempted: sampleSize,
    records: Array.from({ length: sampleSize }, (_, index) => record(index, index < passCount)),
    failures: [],
  };
}

const acceptedAudit = (rejectionReasons: string[] = []): CandidateAudit => ({
  capturedAt,
  rightsStatus: "unverified-research-only",
  reviewStatus: rejectionReasons.length ? "rejected" : "accepted",
  rejectionReasons,
});

describe("evaluateSourceAdmission", () => {
  it("binds the decision to a stable complete source fingerprint", async () => {
    const decision = await evaluateSourceAdmission(source, {
      load: async () => sampleResult(3, 3),
      audit: auditCandidate,
    });

    expect(decision.sourceFingerprint).toBe(fingerprintCandidateSource(source));
    expect(decision.sourceFingerprint).toMatch(/^[a-f0-9]{64}$/);
  });

  it.each([
    [5, 3, true],
    [5, 2, false],
    [4, 3, true],
    [3, 2, false],
    [2, 2, false],
  ])("samples %i attempts with %i accepted records", async (sampleSize, passCount, admitted) => {
    const load = vi.fn(async () => sampleResult(sampleSize, passCount));
    const decision = await evaluateSourceAdmission(source, { load, audit: auditCandidate });

    expect(load).toHaveBeenCalledOnce();
    expect(load).toHaveBeenCalledWith(source, 5);
    expect(decision).toMatchObject({
      sourceId: "sample",
      domain: "shop.test",
      sampleSize,
      passCount,
      passRate: passCount / sampleSize,
      category: "dice-accessories",
      estimatedCategoryContribution: passCount,
      admitted,
    });
  });

  it("counts product failures in the denominator and aggregates their codes", async () => {
    const records = [record(0), record(1), record(2)];
    const decision = await evaluateSourceAdmission(source, {
      load: async () => ({
        attempted: 5,
        records,
        failures: [
          { code: "product-parse-failure" },
          { code: "product-access-failure" },
        ],
      }),
      audit: auditCandidate,
    });

    expect(decision).toMatchObject({ sampleSize: 5, passCount: 3, passRate: 0.6, admitted: true });
    expect(decision.rejectionCodes).toEqual({
      "product-parse-failure": 1,
      "product-access-failure": 1,
    });
  });

  it("aggregates repeated parse, access, and fetch product failures", async () => {
    const decision = await evaluateSourceAdmission(source, {
      load: async () => ({
        attempted: 5,
        records: [record(0)],
        failures: [
          { code: "product-parse-failure" },
          { code: "product-access-failure" },
          { code: "product-fetch-failure" },
          { code: "product-parse-failure" },
        ],
      }),
      audit: auditCandidate,
    });

    expect(decision.rejectionCodes).toEqual({
      "product-parse-failure": 2,
      "product-access-failure": 1,
      "product-fetch-failure": 1,
    });
  });

  it("audits in source order against prior sample records only", async () => {
    const records = [record(0), record(1), record(2)];
    records[1].product.presentationTitle = records[0].product.presentationTitle;
    records[2].product.presentationTitle = records[0].product.presentationTitle;
    const seen: string[][] = [];

    const decision = await evaluateSourceAdmission(source, {
      load: async () => ({ attempted: 3, records, failures: [] }),
      audit: (candidate, prior) => {
        seen.push(prior.map(({ product }) => product.sourceProductId));
        return auditCandidate(candidate, prior);
      },
    });

    expect(seen).toEqual([[], ["p0"], ["p0", "p1"]]);
    expect(decision).toMatchObject({ passCount: 1, admitted: false });
    expect(decision.rejectionCodes).toEqual({ "near-duplicate-title": 2 });
  });

  it("does not let duplicate candidate IDs satisfy the admission threshold", async () => {
    const records = [record(0), record(1), record(2)];
    records[1].product.candidateId = records[0].product.candidateId;
    records[2].product.candidateId = records[0].product.candidateId;

    const decision = await evaluateSourceAdmission(source, {
      load: async () => ({ attempted: 3, records, failures: [] }),
      audit: () => acceptedAudit(),
    });

    expect(decision).toMatchObject({
      sampleSize: 3,
      passCount: 1,
      passRate: 1 / 3,
      estimatedCategoryContribution: 1,
      admitted: false,
    });
    expect(decision.rejectionCodes).toEqual({ "duplicate-candidate-id": 2 });
  });

  it("counts only accepted review status and aggregates every audit reason", async () => {
    const statuses: CandidateAudit[] = [
      acceptedAudit(),
      { ...acceptedAudit(), reviewStatus: "flagged" },
      acceptedAudit(["unsafe-electronics", "missing-sku"]),
      acceptedAudit(["unsafe-electronics"]),
    ];
    let index = 0;
    const decision = await evaluateSourceAdmission(source, {
      load: async () => sampleResult(4, 4),
      audit: () => statuses[index++]!,
    });

    expect(decision.passCount).toBe(1);
    expect(decision.rejectionCodes).toEqual({ "unsafe-electronics": 2, "missing-sku": 1 });
  });

  it("counts prototype-like rejection codes without changing object semantics", async () => {
    const decision = await evaluateSourceAdmission(source, {
      load: async () => ({ attempted: 3, records: [record(0), record(1), record(2)], failures: [] }),
      audit: () => acceptedAudit(["__proto__", "constructor", "toString", "__proto__"]),
    });

    expect(decision.rejectionCodes).toEqual(Object.fromEntries([
      ["__proto__", 6],
      ["constructor", 3],
      ["toString", 3],
    ]));
    expect(Object.hasOwn(decision.rejectionCodes, "__proto__")).toBe(true);
    expect(JSON.parse(JSON.stringify(decision.rejectionCodes))).toEqual(JSON.parse(
      '{"__proto__":6,"constructor":3,"toString":3}',
    ));
  });

  it("accepts an empty, internally consistent sample with a bounded zero pass rate", async () => {
    const audit = vi.fn(() => acceptedAudit());
    const decision = await evaluateSourceAdmission(source, {
      load: async () => ({ attempted: 0, records: [], failures: [] }),
      audit,
    });

    expect(decision).toMatchObject({ sampleSize: 0, passCount: 0, passRate: 0, admitted: false });
    expect(audit).not.toHaveBeenCalled();
  });

  it.each([
    ["negative attempted", { attempted: -1, records: [], failures: [] }],
    ["noninteger attempted", { attempted: 2.5, records: [record(0), record(1)], failures: [] }],
    ["attempted above five", { attempted: 6, records: Array.from({ length: 6 }, (_, index) => record(index)), failures: [] }],
    ["more records than attempted", { attempted: 3, records: Array.from({ length: 5 }, (_, index) => record(index)), failures: [] }],
    ["count mismatch", { attempted: 3, records: [record(0), record(1)], failures: [] }],
    ["unexpected failure code", { attempted: 1, records: [], failures: [{ code: "raw-secret-failure" }] }],
  ])("fails closed for an invalid loader result: %s", async (_label, invalidResult) => {
    await expect(evaluateSourceAdmission(source, {
      load: async () => invalidResult as SourceLoadResult,
      audit: auditCandidate,
    })).rejects.toEqual(new SourceAdmissionError("admission-sample-invalid"));
  });

  it("does not mutate records or add image local paths", async () => {
    const records = [record(0), record(1), record(2)];
    const before = structuredClone(records);
    const deps: AdmissionDependencies = {
      load: async () => ({ attempted: 3, records, failures: [] }),
      audit: auditCandidate,
    };

    await evaluateSourceAdmission(source, deps);

    expect(records).toEqual(before);
    expect(records.flatMap(({ images }) => images).every((image) => image.sourceUrl.startsWith("https://img.test/"))).toBe(true);
    expect(records.flatMap(({ images }) => images).some((image) => "localPath" in image)).toBe(false);
    expect(Object.keys(deps).sort()).toEqual(["audit", "load"]);
  });

  it("keeps loaded records immutable even when an injected auditor mutates its arguments", async () => {
    const records = [record(0), record(1), record(2)];
    const before = structuredClone(records);

    await evaluateSourceAdmission(source, {
      load: async () => ({ attempted: 3, records, failures: [] }),
      audit: (candidate, prior) => {
        candidate.images[0]!.localPath = "private/mutated.webp";
        if (prior[0]) prior[0].product.presentationTitle = "Mutated title";
        return acceptedAudit();
      },
    });

    expect(records).toEqual(before);
    expect(records.flatMap(({ images }) => images).some((image) => "localPath" in image)).toBe(false);
  });

  it("fails closed before loading when source context is missing", async () => {
    const load = vi.fn(async () => sampleResult(5, 5));

    await expect(evaluateSourceAdmission({ id: "missing", domain: "shop.test" }, {
      load,
      audit: auditCandidate,
    })).rejects.toThrow("source-context-missing");
    expect(load).not.toHaveBeenCalled();
  });
});

describe("fingerprintCandidateSource", () => {
  it("is stable and binds every admitted source configuration field", () => {
    const fingerprint = fingerprintCandidateSource(source);
    expect(fingerprintCandidateSource(structuredClone(source))).toBe(fingerprint);
    const drifts: CandidateSource[] = [
      { ...source, id: "changed" },
      { ...source, domain: "changed.test" },
      { ...source, url: `${source.url}?changed=1` },
      { ...source, parser: "html" },
      { ...source, productLinkSelector: "a.changed" },
      { ...source, context: { ...source.context!, merchant: "Changed" } },
      { ...source, context: { ...source.context!, currency: "EUR" } },
      { ...source, context: { ...source.context!, category: "rpg-accessories" } },
      { ...source, load: async () => [] },
    ];
    for (const drift of drifts) expect(fingerprintCandidateSource(drift)).not.toBe(fingerprint);
  });

  it("fails closed for incomplete, inherited, accessor, and nonserializable definitions", () => {
    const inherited = Object.create(source) as CandidateSource;
    const accessor = Object.create(null) as CandidateSource;
    Object.defineProperty(accessor, "id", { enumerable: true, get: () => "sample" });
    for (const invalid of [
      { ...source, url: undefined },
      { ...source, parser: undefined },
      { ...source, context: undefined },
      { ...source, productLinkSelector: undefined },
      inherited,
      accessor,
      { ...source, load: "not-a-function" as unknown as CandidateSource["load"] },
    ]) expect(fingerprintCandidateSource(invalid)).toBeNull();
  });

  it("fingerprints every proposed URL source", () => {
    for (const candidate of proposedSources) {
      expect(fingerprintCandidateSource(candidate)).toMatch(/^[a-f0-9]{64}$/);
    }
  });
});

describe("admitSources", () => {
  it("isolates source-level failures, sanitizes unknown errors, and preserves order", async () => {
    const sources = [
      source,
      { ...source, id: "denied", domain: "denied.test" },
      { ...source, id: "secret", domain: "secret.test" },
      { ...source, id: "last", domain: "last.test" },
    ];
    const decisions = await admitSources(sources, {
      load: async (candidateSource) => {
        if (candidateSource.id === "denied") throw new SourceLoadError("source-access-denied");
        if (candidateSource.id === "secret") throw new Error("https://private.test/token=raw-secret");
        return sampleResult(3, 3);
      },
      audit: auditCandidate,
    });

    expect(decisions.map(({ sourceId }) => sourceId)).toEqual(["sample", "denied", "secret", "last"]);
    expect(decisions[1]).toMatchObject({
      domain: "denied.test",
      sampleSize: 0,
      passCount: 0,
      passRate: 0,
      estimatedCategoryContribution: 0,
      admitted: false,
      rejectionCodes: { "source-access-denied": 1 },
    });
    expect(decisions[2]?.rejectionCodes).toEqual({ "source-load-failure": 1 });
    expect(JSON.stringify(decisions)).not.toContain("raw-secret");
    expect(JSON.stringify(decisions)).not.toContain("private.test");
  });

  it("rejects missing context without inventing a category or aborting later sources", async () => {
    const missingContext = { id: "missing", domain: "missing.test" };
    const decisions = await admitSources([source, missingContext, { ...source, id: "last" }], {
      load: async () => sampleResult(3, 3),
      audit: auditCandidate,
    });

    expect(decisions.map(({ sourceId }) => sourceId)).toEqual(["sample", "missing", "last"]);
    expect(decisions[1]).toEqual({
      sourceId: "missing",
      domain: "missing.test",
      sourceFingerprint: null,
      sampleSize: 0,
      passCount: 0,
      passRate: 0,
      rejectionCodes: { "source-context-missing": 1 },
      category: null,
      estimatedCategoryContribution: 0,
      admitted: false,
    });
  });

  it("isolates malformed loader samples and continues with a bounded rejected decision", async () => {
    const decisions = await admitSources([source, { ...source, id: "invalid" }, { ...source, id: "last" }], {
      load: async (candidateSource) => candidateSource.id === "invalid"
        ? { attempted: 3, records: Array.from({ length: 5 }, (_, index) => record(index)), failures: [] }
        : sampleResult(3, 3),
      audit: auditCandidate,
    });

    expect(decisions.map(({ sourceId }) => sourceId)).toEqual(["sample", "invalid", "last"]);
    expect(decisions[1]).toMatchObject({
      sampleSize: 0,
      passCount: 0,
      passRate: 0,
      rejectionCodes: { "admission-sample-invalid": 1 },
      admitted: false,
    });
    expect(decisions.every(({ passRate }) => passRate >= 0 && passRate <= 1)).toBe(true);
  });
});

describe("renderAdmissionMarkdown", () => {
  it("renders deterministic aggregate-only private Markdown", () => {
    const markdown = renderAdmissionMarkdown([
      {
        sourceId: "sample",
        domain: "shop.test",
        sourceFingerprint: fingerprintCandidateSource(source),
        sampleSize: 5,
        passCount: 3,
        passRate: 0.6,
        rejectionCodes: { "product-parse-failure": 1, "missing-sku": 2 },
        category: "dice-accessories",
        estimatedCategoryContribution: 3,
        admitted: true,
      },
      {
        sourceId: "other",
        domain: "other.test",
        sourceFingerprint: "0".repeat(64),
        sampleSize: 4,
        passCount: 2,
        passRate: 0.5,
        rejectionCodes: {},
        category: "card-game-tools",
        estimatedCategoryContribution: 2,
        admitted: false,
      },
    ]);

    expect(markdown).toBe([
      "# Private source admission report",
      "",
      "| Source ID | Domain | Category | Sample | Pass | Rate | Estimated contribution | Decision | Rejection codes |",
      "| --- | --- | --- | ---: | ---: | ---: | ---: | --- | --- |",
      "| sample | shop.test | dice-accessories | 5 | 3 | 60.0% | 3 | admitted | missing-sku: 2, product-parse-failure: 1 |",
      "| other | other.test | card-game-tools | 4 | 2 | 50.0% | 2 | rejected | none |",
      "",
    ].join("\n"));
    for (const secret of [
      "https://shop.test/products/0",
      "Generic Tray",
      "SKU-0",
      "Shop",
      "raw-secret",
      "description",
    ]) expect(markdown).not.toContain(secret);
  });

  it("renders null categories as unavailable and encodes hostile cell content as plain text", () => {
    const hostile = `<script>alert(1)</script> ![img](https://evil.test/x) [link](javascript:alert(1)) \`code\`
| <img src=x onerror=alert(1)> & #heading`;
    const decision = {
      sourceId: hostile,
      domain: `evil.test/${hostile}`,
      sourceFingerprint: null,
      sampleSize: 0,
      passCount: 0,
      passRate: 0,
      rejectionCodes: Object.fromEntries([[hostile, 1], ["__proto__", 2]]),
      category: null,
      estimatedCategoryContribution: 0,
      admitted: false,
    } satisfies SourceAdmissionDecision;

    const markdown = renderAdmissionMarkdown([decision]);

    expect(markdown).toContain("| unavailable | 0 | 0 | 0.0% | 0 | rejected |");
    for (const unsafe of [
      "<script>",
      "</script>",
      "<img",
      "![",
      "](https://",
      "javascript:",
      "`code`",
      "| <img",
      "& #heading",
    ]) expect(markdown).not.toContain(unsafe);
    expect(markdown.split("\n")).toHaveLength(6);
    expect(markdown).toContain("&#60;script&#62;");
    expect(markdown).toContain("__proto__: 2");
  });
});

describe("proposed source configuration", () => {
  it("keeps the exact proposed HTML collection sources separate from approved sources", () => {
    expect(proposedSources).toEqual([
      { id: "fanroll-dice-trays", domain: "www.fanrolldice.com", url: "https://www.fanrolldice.com/collections/dice-tray", parser: "html-collection", productLinkSelector: "a[href*='/products/']", context: { merchant: "FanRoll", currency: "USD", category: "dice-accessories" } },
      { id: "fanroll-dice-bags", domain: "www.fanrolldice.com", url: "https://www.fanrolldice.com/collections/dice-bags", parser: "html-collection", productLinkSelector: "a[href*='/products/']", context: { merchant: "FanRoll", currency: "USD", category: "rpg-accessories" } },
      { id: "ultimate-guard-card-cases", domain: "ultimateguard.com", url: "https://ultimateguard.com/en/Card-Cases/", parser: "html-collection", productLinkSelector: "a.product-name", context: { merchant: "Ultimate Guard", currency: "USD", category: "card-game-tools" } },
      { id: "broken-token-card-holders", domain: "thebrokentoken.com", url: "https://thebrokentoken.com/collections/card-holders", parser: "html-collection", productLinkSelector: "a[href*='/products/']", context: { merchant: "The Broken Token", currency: "USD", category: "card-game-tools" } },
      { id: "broken-token-dice-towers", domain: "thebrokentoken.com", url: "https://thebrokentoken.com/collections/dice-towers", parser: "html-collection", productLinkSelector: "a[href*='/products/']", context: { merchant: "The Broken Token", currency: "USD", category: "game-night-accessories" } },
      { id: "army-painter-tools", domain: "thearmypainter.com", url: "https://thearmypainter.com/collections/tools", parser: "html-collection", productLinkSelector: "a[href*='/products/']", context: { merchant: "The Army Painter", currency: "USD", category: "miniature-gaming-accessories" } },
      { id: "army-painter-brush-sets", domain: "thearmypainter.com", url: "https://thearmypainter.com/collections/brush-sets", parser: "html-collection", productLinkSelector: "a[href*='/products/']", context: { merchant: "The Army Painter", currency: "USD", category: "miniature-gaming-accessories" } },
    ]);

    const approvedIds = new Set(approvedSources.map(({ id }) => id));
    expect(new Set(proposedSources.map(({ id }) => id)).size).toBe(proposedSources.length);
    for (const candidate of proposedSources) {
      expect(candidate.id).toMatch(/^[a-z0-9][a-z0-9-]*$/);
      expect(candidate.url).toBeTruthy();
      const url = new URL(candidate.url!);
      expect(url.protocol).toBe("https:");
      expect(url.hostname).toBe(candidate.domain);
      expect(candidate.parser).toBe("html-collection");
      expect(candidate.productLinkSelector).toBeTruthy();
      expect(candidate.context).toBeTruthy();
      expect(approvedIds.has(candidate.id)).toBe(false);
      expect(candidate.context?.currency).toBe("USD");
      expect(approvedSources).not.toContain(candidate);
    }
  });
});

describe("candidate source admission CLI helpers", () => {
  it("is import-safe and does not execute the CLI main function", async () => {
    const exitCodeBeforeImport = process.exitCode;
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.resetModules();

    await import("../scripts/admit-candidate-sources");

    expect(process.exitCode).toBe(exitCodeBeforeImport);
    expect(log).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
    log.mockRestore();
    error.mockRestore();
  });

  it.each(["run", "A", "a0", "run_1", "run-1", "x".repeat(64)])("accepts a safe run ID: %s", (runId) => {
    expect(validateCandidateRunId(runId)).toBe(runId);
  });

  it.each([undefined, "", ".", "..", "../escape", "a/b", "a\\b", "/absolute", "C:\\absolute", "x".repeat(65)])(
    "rejects an empty, absolute, traversing, or oversized run ID: %s",
    (runId) => expect(() => validateCandidateRunId(runId)).toThrow("CANDIDATE_RUN_ID"),
  );

  it("resolves every output beneath the private run directory", () => {
    const root = resolve("private-test-root");
    const paths = resolveCandidateRunPaths("Run_1", root);
    expect(paths).toEqual({
      runDir: join(root, ".candidate-catalog", "runs", "Run_1"),
      cacheDir: join(root, ".candidate-catalog", "runs", "Run_1", "cache"),
      jsonPath: join(root, ".candidate-catalog", "runs", "Run_1", "source-admission.json"),
      markdownPath: join(root, ".candidate-catalog", "runs", "Run_1", "source-admission.md"),
    });
    for (const path of Object.values(paths)) {
      expect(isAbsolute(path)).toBe(true);
      expect(relative(root, path)).not.toMatch(/^\.\.(?:[\\/]|$)/);
    }
  });

  it("validates the run ID before invoking a loader", async () => {
    const load = vi.fn(async () => sampleResult(3, 3));
    await expect(runSourceAdmission({ runId: "../escape", load })).rejects.toThrow("CANDIDATE_RUN_ID");
    expect(load).not.toHaveBeenCalled();
  });

  it("writes only sanitized aggregate JSON and Markdown atomically beneath an injected root", async () => {
    const root = await mkdtemp(join(tmpdir(), "candidate-admission-"));
    const hostileSource = {
      ...source,
      id: "hostile-source",
      domain: "safe.test",
    };
    try {
      const result = await runSourceAdmission({
        runId: "test-run",
        rootDir: root,
        sources: [hostileSource],
        load: async (_candidateSource, limit) => {
          expect(limit).toBe(5);
          return { attempted: 3, records: [record(0), record(1), record(2)], failures: [] };
        },
        audit: auditCandidate,
      });

      expect(result.exitCode).toBe(0);
      expect(result.decisions).toHaveLength(1);
      const json = await readFile(result.paths.jsonPath, "utf8");
      const markdown = await readFile(result.paths.markdownPath, "utf8");
      expect(json.endsWith("\n")).toBe(true);
      expect(JSON.parse(json)).toEqual(result.decisions);
      expect(markdown).toBe(result.report);
      for (const outputPath of [result.paths.jsonPath, result.paths.markdownPath]) {
        expect(relative(root, outputPath)).not.toMatch(/^\.\.(?:[\\/]|$)/);
      }
      for (const secret of ["Generic Tray", "SKU-0", "img.test", "products/0", "capturedAt"]) {
        expect(json).not.toContain(secret);
        expect(markdown).not.toContain(secret);
      }
      expect((await readdir(result.paths.runDir)).sort()).toEqual([
        "cache",
        "source-admission.json",
        "source-admission.md",
      ]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("returns exit code 2 when no proposed source is admitted", async () => {
    const root = await mkdtemp(join(tmpdir(), "candidate-admission-rejected-"));
    const writes: Array<{ path: string; contents: string }> = [];
    try {
      const result = await runSourceAdmission({
        runId: "rejected-run",
        rootDir: root,
        sources: [source],
        load: async () => sampleResult(3, 2),
        audit: auditCandidate,
        write: async (path, contents) => { writes.push({ path, contents }); },
      });

      expect(result.exitCode).toBe(2);
      expect(result.decisions.every(({ admitted }) => !admitted)).toBe(true);
      expect(writes).toHaveLength(2);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  async function createLink(target: string, path: string, type: "file" | "junction"): Promise<boolean> {
    try {
      await symlink(target, path, type);
      return true;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (["EPERM", "EACCES", "ENOSYS", "ENOTSUP"].includes(code ?? "")) return false;
      throw error;
    }
  }

  const linkedDirectoryCases = [
    ["private root", ".candidate-catalog"],
    ["runs directory", join(".candidate-catalog", "runs")],
    ["run directory", join(".candidate-catalog", "runs", "linked-run")],
    ["cache directory", join(".candidate-catalog", "runs", "linked-run", "cache")],
  ] as const;
  for (const [label, linkPath] of linkedDirectoryCases) {
    it(`rejects a linked ${label} before loading and leaves its target untouched`, async (testContext) => {
      const root = await mkdtemp(join(tmpdir(), "candidate-admission-root-"));
      const outside = await mkdtemp(join(tmpdir(), "candidate-admission-outside-"));
      const load = vi.fn(async () => sampleResult(3, 3));
      try {
        const parent = resolve(root, linkPath, "..");
        await mkdir(parent, { recursive: true });
        if (!(await createLink(outside, resolve(root, linkPath), "junction"))) {
          testContext.skip();
          return;
        }

        const error = await runSourceAdmission({
          runId: "linked-run",
          rootDir: root,
          sources: [source],
          load,
        }).catch((caught: unknown) => caught);

        expect(error).toBeInstanceOf(Error);
        expect((error as Error).message).not.toContain(outside);
        expect(load).not.toHaveBeenCalled();
        expect(await readdir(outside)).toEqual([]);
      } finally {
        await rm(root, { recursive: true, force: true });
        await rm(outside, { recursive: true, force: true });
      }
    });
  }

  it("rejects a linked root directory before loading", async (testContext) => {
    const realRoot = await mkdtemp(join(tmpdir(), "candidate-admission-real-root-"));
    const linkParent = await mkdtemp(join(tmpdir(), "candidate-admission-link-parent-"));
    const linkedRoot = join(linkParent, "linked-root");
    const load = vi.fn(async () => sampleResult(3, 3));
    try {
      if (!(await createLink(realRoot, linkedRoot, "junction"))) {
        testContext.skip();
        return;
      }

      await expect(runSourceAdmission({
        runId: "linked-root",
        rootDir: linkedRoot,
        sources: [source],
        load,
      })).rejects.toThrow();
      expect(load).not.toHaveBeenCalled();
      expect(await readdir(realRoot)).toEqual([]);
    } finally {
      await rm(linkParent, { recursive: true, force: true });
      await rm(realRoot, { recursive: true, force: true });
    }
  });

  it("rejects an existing linked report target without following it", async (testContext) => {
    const root = await mkdtemp(join(tmpdir(), "candidate-admission-root-"));
    const outside = await mkdtemp(join(tmpdir(), "candidate-admission-outside-"));
    const paths = resolveCandidateRunPaths("report-link", root);
    const outsideFile = join(outside, "outside.json");
    const load = vi.fn(async () => sampleResult(3, 3));
    try {
      await mkdir(paths.runDir, { recursive: true });
      await writeFile(outsideFile, "outside remains unchanged", "utf8");
      if (!(await createLink(outsideFile, paths.jsonPath, "file"))) {
        testContext.skip();
        return;
      }

      const error = await runSourceAdmission({
        runId: "report-link",
        rootDir: root,
        sources: [source],
        load,
      }).catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).not.toContain(outside);
      expect(load).not.toHaveBeenCalled();
      expect(await readFile(outsideFile, "utf8")).toBe("outside remains unchanged");
    } finally {
      await rm(root, { recursive: true, force: true });
      await rm(outside, { recursive: true, force: true });
    }
  });

  it("safely replaces existing real admission reports on rerun", async () => {
    const root = await mkdtemp(join(tmpdir(), "candidate-admission-rerun-"));
    try {
      const options = {
        runId: "real-rerun",
        rootDir: root,
        sources: [source],
        load: async () => sampleResult(3, 3),
        audit: auditCandidate,
      };
      const first = await runSourceAdmission(options);
      const second = await runSourceAdmission(options);

      expect(JSON.parse(await readFile(second.paths.jsonPath, "utf8"))).toEqual(second.decisions);
      expect(await readFile(second.paths.markdownPath, "utf8")).toBe(second.report);
      expect(second.paths).toEqual(first.paths);
      expect((await readdir(second.paths.runDir)).sort()).toEqual([
        "cache",
        "source-admission.json",
        "source-admission.md",
      ]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

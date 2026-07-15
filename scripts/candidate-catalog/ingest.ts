import { createHash, randomUUID } from "node:crypto";
import { lstat, mkdir, open, readFile, realpath, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { candidateRecordSchema } from "./schema";
import { auditCandidate } from "./product-audit";
import type { CandidateRecord } from "../../src/types/candidate-catalog";
import type { CandidateSource } from "./sources";
import { checkSourceAccess } from "./access";
import { fetchCached } from "./fetch";
import { auditCandidateImages, type ImageAuditor } from "./image-pipeline";
import { loadCandidateSource, SourceLoadError, type SourceLoadErrorCode } from "./source-loader";

export type IngestionConfig = {
  sources: CandidateSource[];
  outputDir?: string;
  imageOutputDir?: string;
  categoryCaps?: Record<string, number>;
  minimumTargets?: Record<string, number>;
  allowedSourceIds?: string[];
  sourceFingerprints?: Record<string, string>;
  accessCheck?: typeof checkSourceAccess;
  fetcher?: typeof fetchCached;
  imageAuditor?: ImageAuditor;
};

export type IngestionSummary = {
  records: CandidateRecord[];
  counts: { accepted: number; flagged: number; rejected: number };
  errors: Array<{ source: string; domain: string; message: string }>;
  report: string;
  minimumTargetsMet: boolean;
};

const defaultCaps: Record<string, number> = { "dice-accessories": 4, "miniature-gaming-accessories": 8 };

const safeSourceCodes = new Set<SourceLoadErrorCode>([
  "source-access-denied",
  "source-access-failure",
  "source-fetch-failure",
  "source-structure-failure",
  "source-adapter-incomplete",
]);

function parseRecords(value: unknown): CandidateRecord[] {
  if (!Array.isArray(value)) throw new Error("records-not-array");
  return value.map((item) => candidateRecordSchema.parse(item));
}

type SourceOwner = string | { sourceId: string; sourceFingerprint?: string };

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function hasOnlyOwnDataFields(value: Record<string, unknown>, fields: Set<string>): boolean {
  const keys = Object.keys(value);
  return keys.length === fields.size
    && keys.every((key) => fields.has(key))
    && keys.every((key) => {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      return descriptor !== undefined && "value" in descriptor;
    });
}

async function readValidatedRecords(file: string): Promise<CandidateRecord[]> {
  const parsed: unknown = JSON.parse(await readFile(file, "utf8"));
  return parseRecords(parsed);
}

async function readFingerprintBoundRecords(file: string, sourceId: string, sourceFingerprint: string): Promise<CandidateRecord[]> {
  const parsed: unknown = JSON.parse(await readFile(file, "utf8"));
  const fields = new Set(["version", "sourceId", "sourceFingerprint", "records"]);
  if (
    !isPlainRecord(parsed)
    || !hasOnlyOwnDataFields(parsed, fields)
    || parsed.version !== 1
    || parsed.sourceId !== sourceId
    || parsed.sourceFingerprint !== sourceFingerprint
  ) {
    throw new Error("invalid-raw-cache");
  }
  return parseRecords(parsed.records);
}

async function atomicWrite(file: string, contents: string | Buffer): Promise<void> {
  const temp = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.${randomUUID()}.tmp`);
  try {
    await writeFile(temp, contents, typeof contents === "string" ? "utf8" : undefined);
    await rename(temp, file);
  } catch (error) {
    await unlink(temp).catch(() => undefined);
    throw error;
  }
}

async function readExisting(file: string): Promise<{ records: CandidateRecord[]; malformed: boolean }> {
  try {
    return { records: await readValidatedRecords(file), malformed: false };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      try { return { records: await readValidatedRecords(`${file}.bak`), malformed: true }; } catch { return { records: [], malformed: false }; }
    }
    try { return { records: await readValidatedRecords(`${file}.bak`), malformed: true }; } catch { return { records: [], malformed: true }; }
  }
}

function isStrictDescendant(root: string, candidate: string): boolean {
  const relative = path.relative(root, candidate);
  return relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative);
}

export function isAllowedImageOutputRelationship(
  privateImageRoot: string,
  imageOutputDir: string,
  explicitlySupplied: boolean,
): boolean {
  return isStrictDescendant(privateImageRoot, imageOutputDir)
    || (!explicitlySupplied && path.relative(privateImageRoot, imageOutputDir) === "");
}

function resolveImageOutputDir(outputDir: string, explicitImageOutputDir?: string): string {
  return path.resolve(explicitImageOutputDir ?? path.join(outputDir, "images"));
}

async function ensureRegularDirectory(directory: string): Promise<void> {
  let metadata;
  try {
    metadata = await lstat(directory);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw new Error("unsafe-image-output-dir");
    try {
      await mkdir(directory);
    } catch (mkdirError) {
      if ((mkdirError as NodeJS.ErrnoException).code !== "EEXIST") throw new Error("unsafe-image-output-dir");
    }
    metadata = await lstat(directory);
  }
  if (metadata.isSymbolicLink() || !metadata.isDirectory()) throw new Error("unsafe-image-output-dir");
}

async function prepareImageOutputDir(outputDir: string, explicitImageOutputDir?: string): Promise<string> {
  const workspace = path.resolve(process.cwd());
  const privateCatalogRoot = path.join(workspace, ".candidate-catalog");
  const privateImageRoot = path.join(privateCatalogRoot, "images");
  const imageOutputDir = resolveImageOutputDir(outputDir, explicitImageOutputDir);
  const explicitlySupplied = explicitImageOutputDir !== undefined;
  if (!isAllowedImageOutputRelationship(privateImageRoot, imageOutputDir, explicitlySupplied)) throw new Error("unsafe-image-output-dir");

  await ensureRegularDirectory(privateCatalogRoot);
  await ensureRegularDirectory(privateImageRoot);
  let current = privateImageRoot;
  for (const component of path.relative(privateImageRoot, imageOutputDir).split(path.sep)) {
    current = path.join(current, component);
    await ensureRegularDirectory(current);
  }

  const realPrivateImageRoot = await realpath(privateImageRoot);
  const realImageOutputDir = await realpath(imageOutputDir);
  if (!isAllowedImageOutputRelationship(realPrivateImageRoot, realImageOutputDir, explicitlySupplied)) throw new Error("unsafe-image-output-dir");
  return realImageOutputDir;
}

async function imageDestination(imageOutputDir: string, sourceId: string, sourceProductId: string, explicitlySupplied: boolean): Promise<string> {
  const root = path.resolve(imageOutputDir, sourceId);
  const segment = createHash("sha256").update(sourceProductId).digest("hex");
  const destination = path.resolve(root, segment);
  const relative = path.relative(root, destination);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("unsafe-image-destination");
  }
  const privateCatalogRoot = path.resolve(process.cwd(), ".candidate-catalog");
  const privateImageRoot = path.join(privateCatalogRoot, "images");
  await ensureRegularDirectory(privateCatalogRoot);
  await ensureRegularDirectory(privateImageRoot);
  await ensureRegularDirectory(imageOutputDir);
  const realPrivateImageRoot = await realpath(privateImageRoot);
  const realImageOutputDir = await realpath(imageOutputDir);
  if (!isAllowedImageOutputRelationship(realPrivateImageRoot, realImageOutputDir, explicitlySupplied)) throw new Error("unsafe-image-destination");
  await ensureRegularDirectory(root);
  await ensureRegularDirectory(destination);
  const realDestination = await realpath(destination);
  if (!isStrictDescendant(realImageOutputDir, realDestination)) throw new Error("unsafe-image-destination");
  return realDestination;
}

function validateConfigValues(config: IngestionConfig): void {
  for (const targets of [config.categoryCaps, config.minimumTargets]) {
    if (!targets) continue;
    for (const value of Object.values(targets)) {
      if (!Number.isFinite(value) || !Number.isInteger(value) || value < 0) {
        throw new Error("invalid-ingestion-config");
      }
    }
  }
  if (config.allowedSourceIds !== undefined) {
    if (!Array.isArray(config.allowedSourceIds)) throw new Error("invalid-ingestion-config");
    const unique = new Set<string>();
    for (const sourceId of config.allowedSourceIds) {
      if (typeof sourceId !== "string" || !/^[a-zA-Z0-9_-]+$/.test(sourceId) || unique.has(sourceId)) {
        throw new Error("invalid-ingestion-config");
      }
      unique.add(sourceId);
    }
  }
  if (config.sourceFingerprints !== undefined) {
    if (!isPlainRecord(config.sourceFingerprints)) throw new Error("invalid-ingestion-config");
    const ownKeys = Reflect.ownKeys(config.sourceFingerprints);
    if (ownKeys.some((key) => typeof key !== "string")) throw new Error("invalid-ingestion-config");
    const fingerprintIds = ownKeys as string[];
    for (const sourceId of fingerprintIds) {
      const descriptor = Object.getOwnPropertyDescriptor(config.sourceFingerprints, sourceId);
      if (
        !/^[a-zA-Z0-9_-]+$/.test(sourceId)
        || descriptor === undefined
        || !("value" in descriptor)
        || !descriptor.enumerable
        || typeof descriptor.value !== "string"
        || !/^[a-f0-9]{64}$/.test(descriptor.value)
      ) {
        throw new Error("invalid-ingestion-config");
      }
    }
    const expectedIds = config.allowedSourceIds ?? config.sources.map(({ id }) => id);
    const expected = new Set(expectedIds);
    const usedSourceIds = config.sources
      .filter(({ id }) => config.allowedSourceIds === undefined || expected.has(id))
      .map(({ id }) => id);
    if (
      expected.size !== expectedIds.length
      || new Set(usedSourceIds).size !== usedSourceIds.length
      || fingerprintIds.length !== expected.size
      || fingerprintIds.some((sourceId) => !expected.has(sourceId))
      || expectedIds.some((sourceId) => !Object.hasOwn(config.sourceFingerprints!, sourceId))
    ) {
      throw new Error("invalid-ingestion-config");
    }
  }
}

function parseSourceOwners(value: unknown): Map<string, SourceOwner> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("invalid-source-owners");
  const owners = new Map<string, SourceOwner>();
  for (const [candidateId, owner] of Object.entries(value)) {
    if (!candidateId || /[\u0000-\u001f\u007f]/.test(candidateId)) {
      throw new Error("invalid-source-owners");
    }
    if (typeof owner === "string" && /^[a-zA-Z0-9_-]+$/.test(owner)) {
      owners.set(candidateId, owner);
      continue;
    }
    if (!isPlainRecord(owner)) throw new Error("invalid-source-owners");
    const keys = Object.keys(owner);
    const validKeys = keys.length === 1 && keys[0] === "sourceId"
      || keys.length === 2 && keys.includes("sourceId") && keys.includes("sourceFingerprint");
    if (
      !validKeys
      || typeof owner.sourceId !== "string"
      || !/^[a-zA-Z0-9_-]+$/.test(owner.sourceId)
      || (owner.sourceFingerprint !== undefined
        && (typeof owner.sourceFingerprint !== "string" || !/^[a-f0-9]{64}$/.test(owner.sourceFingerprint)))
    ) {
      throw new Error("invalid-source-owners");
    }
    owners.set(candidateId, {
      sourceId: owner.sourceId,
      ...(owner.sourceFingerprint === undefined ? {} : { sourceFingerprint: owner.sourceFingerprint }),
    });
  }
  return owners;
}

async function readSourceOwners(file: string): Promise<Map<string, SourceOwner>> {
  try {
    return parseSourceOwners(JSON.parse(await readFile(file, "utf8")) as unknown);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return new Map();
    if (error instanceof Error && error.message === "invalid-source-owners") throw error;
    throw new Error("invalid-source-owners");
  }
}

function ownerSourceId(owner: SourceOwner): string {
  return typeof owner === "string" ? owner : owner.sourceId;
}

function ownerMatches(owner: SourceOwner | undefined, sourceId: string, sourceFingerprint?: string): boolean {
  if (owner === undefined || ownerSourceId(owner) !== sourceId) return false;
  return sourceFingerprint === undefined
    ? true
    : typeof owner !== "string" && owner.sourceFingerprint === sourceFingerprint;
}

export async function releaseIngestionLock(
  close: () => Promise<void>,
  remove: () => Promise<void>,
  preserveOriginalFailure = false,
): Promise<void> {
  let cleanupFailed = false;
  try { await close(); } catch { cleanupFailed = true; }
  try {
    await remove();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") cleanupFailed = true;
  }
  if (cleanupFailed && !preserveOriginalFailure) throw new Error("ingestion-lock-cleanup-failure");
}

function safeFailureCode(error: unknown): string {
  return error instanceof SourceLoadError && safeSourceCodes.has(error.code)
    ? error.code
    : "source-failure";
}

function domainOf(record: CandidateRecord) { try { return new URL(record.product.sourceUrl).hostname; } catch { return "unknown"; } }

function makeReport(records: CandidateRecord[], errors: IngestionSummary["errors"], minimumTargets: Record<string, number>, minimumTargetsMet: boolean) {
  const counts = records.reduce((acc, item) => { if (item.audit.reviewStatus !== "pending") acc[item.audit.reviewStatus] += 1; return acc; }, { accepted: 0, flagged: 0, rejected: 0 });
  const lines = ["# Candidate catalog audit", "", `Accepted: ${counts.accepted}`, `Flagged: ${counts.flagged}`, `Rejected: ${counts.rejected}`, `Minimum targets met: ${minimumTargetsMet ? "yes" : "no"}`, "", "## Sources"];
  [...new Set(records.map(domainOf).concat(errors.map((error) => error.domain)))].sort().forEach((domain) => lines.push(`- ${domain}`));
  lines.push("", "## Rejection codes");
  const codes = [...new Set(records.flatMap((item) => item.audit.rejectionReasons))].sort();
  codes.forEach((code) => lines.push(`- ${code}`));
  if (!minimumTargetsMet) { lines.push("", "## Review actions"); Object.entries(minimumTargets).forEach(([category, target]) => { const actual = records.filter((r) => r.product.category === category && r.audit.reviewStatus === "accepted").length; if (actual < target) lines.push(`- ${category}: ${actual}/${target}; review additional approved sources.`); }); }
  if (errors.length) lines.push("", "## Review actions", "- One or more sources failed; retry approved sources.");
  return `${lines.join("\n")}\n`;
}

export async function ingestCandidates(config: IngestionConfig): Promise<IngestionSummary> {
  validateConfigValues(config);
  const outputDir = path.resolve(config.outputDir ?? path.join(process.cwd(), ".candidate-catalog"));
  const imageOutputDir = config.imageAuditor
    ? await prepareImageOutputDir(outputDir, config.imageOutputDir)
    : resolveImageOutputDir(outputDir, config.imageOutputDir);
  await mkdir(outputDir, { recursive: true });
  const lockPath = path.join(outputDir, ".ingestion.lock");
  let lock;
  let ingestionFailed = false;
  try {
    lock = await open(lockPath, "wx");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") {
      throw new Error("ingestion-already-running");
    }
    throw error;
  }

  try {
    const rawDir = path.join(outputDir, "raw");
    await mkdir(rawDir, { recursive: true });
    const recordsPath = path.join(outputDir, "records.json");
    const ownersPath = path.join(outputDir, "source-owners.json");
    const existingState = await readExisting(recordsPath);
    const sourceOwners = await readSourceOwners(ownersPath);
    const allowedSourceIds = config.allowedSourceIds === undefined
      ? (config.sourceFingerprints === undefined ? undefined : new Set(Object.keys(config.sourceFingerprints)))
      : new Set(config.allowedSourceIds);
    const existing = allowedSourceIds === undefined
      ? existingState.records
      : existingState.records.filter((record) => {
        const owner = sourceOwners.get(record.product.candidateId);
        if (owner === undefined || !allowedSourceIds.has(ownerSourceId(owner))) return false;
        if (config.sourceFingerprints === undefined) return true;
        const currentFingerprint = config.sourceFingerprints[ownerSourceId(owner)];
        return currentFingerprint !== undefined && ownerMatches(owner, ownerSourceId(owner), currentFingerprint);
      });
    const byId = new Map(existing.map((record) => [record.product.candidateId, record]));
    if (allowedSourceIds !== undefined) {
      const retainedIds = new Set(byId.keys());
      for (const [candidateId, owner] of sourceOwners) {
        const sourceId = ownerSourceId(owner);
        const currentFingerprint = config.sourceFingerprints?.[sourceId];
        if (
          !allowedSourceIds.has(sourceId)
          || !retainedIds.has(candidateId)
          || (config.sourceFingerprints !== undefined && (currentFingerprint === undefined || !ownerMatches(owner, sourceId, currentFingerprint)))
        ) sourceOwners.delete(candidateId);
      }
    }
    const errors: IngestionSummary["errors"] = [];
    for (const source of config.sources) {
      if (allowedSourceIds !== undefined && !allowedSourceIds.has(source.id)) continue;
      try {
        const safeId = source.id.replace(/[^a-zA-Z0-9_-]/g, "_");
        if (!safeId || safeId !== source.id) throw new Error("unsafe-source-id");
        const rawPath = path.join(rawDir, `${safeId}.json`);
        const sourceFingerprint = config.sourceFingerprints?.[source.id];
        let candidates: CandidateRecord[];
        try {
          candidates = sourceFingerprint === undefined
            ? await readValidatedRecords(rawPath)
            : await readFingerprintBoundRecords(rawPath, source.id, sourceFingerprint);
        } catch {
          const loaded = await loadCandidateSource(source, {
            cacheDir: path.join(outputDir, "cache"),
            accessCheck: config.accessCheck,
            fetcher: config.fetcher,
          });
          candidates = loaded.records;
          for (const failure of loaded.failures) {
            errors.push({ source: source.id, domain: source.domain, message: failure.code });
          }
          if (loaded.failures.length === 0) {
            const rawContents = sourceFingerprint === undefined
              ? candidates
              : { version: 1, sourceId: source.id, sourceFingerprint, records: candidates };
            await atomicWrite(rawPath, `${JSON.stringify(rawContents, null, 2)}\n`);
          }
        }
        for (const candidate of candidates) {
          const parsed = candidateRecordSchema.parse(candidate);
          const priorRecord = byId.get(parsed.product.candidateId);
          const priorOwner = sourceOwners.get(parsed.product.candidateId);
          const legacyOwnerMatches = priorRecord
            && priorRecord.product.sourceUrl === parsed.product.sourceUrl
            && priorRecord.product.sourceMerchant === parsed.product.sourceMerchant;
          const priorOwnerMatches = sourceFingerprint === undefined
            ? (priorOwner ? ownerMatches(priorOwner, source.id) : legacyOwnerMatches)
            : ownerMatches(priorOwner, source.id, sourceFingerprint);
          if (priorRecord && !priorOwnerMatches) {
            byId.set(parsed.product.candidateId, {
              ...priorRecord,
              audit: {
                ...priorRecord.audit,
                reviewStatus: "rejected",
                rejectionReasons: [...new Set([...priorRecord.audit.rejectionReasons, "duplicate-source-id"])],
              },
            });
            continue;
          }
          sourceOwners.set(parsed.product.candidateId, sourceFingerprint === undefined
            ? source.id
            : { sourceId: source.id, sourceFingerprint });
          const prior = [...byId.values()].filter((item) => item.product.candidateId !== parsed.product.candidateId);
          const audited = auditCandidate(parsed, prior);
          const cap = config.categoryCaps?.[parsed.product.category] ?? defaultCaps[parsed.product.category];
          const acceptedCategoryCount = [...byId.values()].filter((item) => item.product.candidateId !== parsed.product.candidateId && item.product.category === parsed.product.category && item.audit.reviewStatus === "accepted").length;
          const audit = audited.reviewStatus === "accepted" && cap !== undefined && acceptedCategoryCount >= cap
            ? { ...audited, reviewStatus: "rejected" as const, rejectionReasons: [...new Set([...audited.rejectionReasons, "category-imbalance"])] }
            : audited;
          let withImages = { ...parsed, audit };
          if (config.imageAuditor && audit.reviewStatus === "accepted") {
            try {
              withImages = await auditCandidateImages(withImages, {
                destination: await imageDestination(imageOutputDir, safeId, parsed.product.sourceProductId, config.imageOutputDir !== undefined),
                auditImage: config.imageAuditor,
              });
            } catch {
              withImages = {
                ...withImages,
                audit: {
                  ...withImages.audit,
                  reviewStatus: "rejected",
                  rejectionReasons: [...new Set([...withImages.audit.rejectionReasons, "image-audit-failure"])],
                },
              };
            }
          }
          byId.set(parsed.product.candidateId, withImages);
        }
      } catch (error) {
        errors.push({ source: source.id, domain: source.domain, message: safeFailureCode(error) });
      }
    }
    const records = [...byId.values()];
    for (const candidateId of sourceOwners.keys()) {
      if (!byId.has(candidateId)) sourceOwners.delete(candidateId);
    }
    if (!existingState.malformed) {
      try {
        await atomicWrite(`${recordsPath}.bak`, await readFile(recordsPath));
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }
      await atomicWrite(recordsPath, `${JSON.stringify(records, null, 2)}\n`);
      await atomicWrite(ownersPath, `${JSON.stringify(Object.fromEntries(sourceOwners), null, 2)}\n`);
    }
    const minimumTargets = config.minimumTargets ?? {};
    const minimumTargetsMet = Object.entries(minimumTargets).every(([category, target]) => records.filter((record) => record.product.category === category && record.audit.reviewStatus === "accepted").length >= target);
    if (existingState.malformed) errors.push({ source: "records.json", domain: "local", message: "invalid-existing-records" });
    const report = makeReport(records, errors, minimumTargets, minimumTargetsMet);
    await atomicWrite(path.join(outputDir, "audit.md"), report);
    const counts = records.reduce((acc, item) => { if (item.audit.reviewStatus !== "pending") acc[item.audit.reviewStatus] += 1; return acc; }, { accepted: 0, flagged: 0, rejected: 0 });
    return { records, counts, errors, report, minimumTargetsMet };
  } catch (error) {
    ingestionFailed = true;
    throw error;
  } finally {
    await releaseIngestionLock(() => lock.close(), () => unlink(lockPath), ingestionFailed);
  }
}

import { lstat, readFile, realpath } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

import {
  prepareCandidateRunPaths,
  validateCandidateRunId,
} from "./admit-candidate-sources";
import {
  ingestCandidates,
  type IngestionConfig,
  type IngestionSummary,
} from "./candidate-catalog/ingest";
import { downloadAndAuditImage } from "./candidate-catalog/image-audit";
import type { ImageAuditor } from "./candidate-catalog/image-pipeline";
import { fingerprintCandidateSource, type SourceAdmissionDecision } from "./candidate-catalog/source-admission";
import { proposedSources, type CandidateSource } from "./candidate-catalog/sources";

export const candidateTargets = {
  "dice-accessories": 25,
  "card-game-tools": 25,
  "game-night-accessories": 25,
  "miniature-gaming-accessories": 25,
  "rpg-accessories": 25,
} as const;

const candidateCategories = new Set(Object.keys(candidateTargets));
const decisionKeys = new Set([
  "sourceId",
  "domain",
  "sourceFingerprint",
  "sampleSize",
  "passCount",
  "passRate",
  "rejectionCodes",
  "category",
  "estimatedCategoryContribution",
  "admitted",
]);

function invalidAdmission(): never {
  throw new Error("invalid-source-admission");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function hasOwnDataFields(value: Record<string, unknown>, keys: Set<string>): boolean {
  const ownKeys = Object.keys(value);
  return ownKeys.length === keys.size
    && ownKeys.every((key) => keys.has(key))
    && [...keys].every((key) => {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      return descriptor !== undefined && "value" in descriptor;
    });
}

function isNonnegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function parseDecision(value: unknown): SourceAdmissionDecision {
  if (!isRecord(value) || !hasOwnDataFields(value, decisionKeys)) {
    return invalidAdmission();
  }
  const rejectionCodes = value.rejectionCodes;
  if (
    typeof value.sourceId !== "string"
    || value.sourceId.length === 0
    || typeof value.domain !== "string"
    || value.domain.length === 0
    || (value.sourceFingerprint !== null && (typeof value.sourceFingerprint !== "string" || !/^[a-f0-9]{64}$/.test(value.sourceFingerprint)))
    || !isNonnegativeInteger(value.sampleSize)
    || value.sampleSize > 5
    || !isNonnegativeInteger(value.passCount)
    || value.passCount > value.sampleSize
    || typeof value.passRate !== "number"
    || !Number.isFinite(value.passRate)
    || value.passRate < 0
    || value.passRate > 1
    || !isRecord(rejectionCodes)
    || Object.entries(rejectionCodes).some(([code, count]) => !Object.hasOwn(rejectionCodes, code) || !code || !isNonnegativeInteger(count))
    || (value.category !== null && (typeof value.category !== "string" || !candidateCategories.has(value.category)))
    || !isNonnegativeInteger(value.estimatedCategoryContribution)
    || typeof value.admitted !== "boolean"
    || (value.admitted && value.category === null)
    || value.passRate !== (value.sampleSize > 0 ? value.passCount / value.sampleSize : 0)
    || value.estimatedCategoryContribution !== value.passCount
    || value.admitted !== (value.sampleSize >= 3 && value.passCount >= 3 && value.passRate >= 0.6)
    || (value.admitted && value.sourceFingerprint === null)
  ) {
    return invalidAdmission();
  }
  return value as SourceAdmissionDecision;
}

function parseAdmissionFile(value: unknown): SourceAdmissionDecision[] {
  if (!Array.isArray(value)) return invalidAdmission();
  return value.map(parseDecision);
}

/** Selects admitted sources in the order in which they are configured. */
export function selectAdmittedSources(
  configuredSources: CandidateSource[],
  decisions: SourceAdmissionDecision[],
): CandidateSource[] {
  const validatedDecisions = decisions.map(parseDecision);
  const configuredById = new Map<string, CandidateSource>();
  for (const source of configuredSources) {
    if (!source.id || configuredById.has(source.id)) invalidAdmission();
    configuredById.set(source.id, source);
  }

  const decisionById = new Map<string, SourceAdmissionDecision>();
  for (const decision of validatedDecisions) {
    if (decisionById.has(decision.sourceId)) invalidAdmission();
    decisionById.set(decision.sourceId, decision);
    if (!decision.admitted) continue;
    const source = configuredById.get(decision.sourceId);
    if (
      !source
      || !source.context?.category
      || source.domain !== decision.domain
      || source.context.category !== decision.category
      || fingerprintCandidateSource(source) !== decision.sourceFingerprint
    ) {
      invalidAdmission();
    }
  }

  const selected = configuredSources.filter((source) => decisionById.get(source.id)?.admitted === true);
  if (selected.length === 0) throw new Error("no-admitted-sources");
  return selected;
}

async function readAdmissionFile(jsonPath: string, runDir: string): Promise<SourceAdmissionDecision[]> {
  try {
    const metadata = await lstat(jsonPath);
    if (metadata.isSymbolicLink() || !metadata.isFile()) invalidAdmission();
    const realRunDir = await realpath(runDir);
    const realJsonPath = await realpath(jsonPath);
    const relative = path.relative(realRunDir, realJsonPath);
    if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) invalidAdmission();
    return parseAdmissionFile(JSON.parse(await readFile(realJsonPath, "utf8")) as unknown);
  } catch (error) {
    if (error instanceof Error && error.message === "invalid-source-admission") throw error;
    invalidAdmission();
  }
}

export type CandidateAuditRunOptions = {
  runId: string | undefined;
  rootDir?: string;
  networkEnabled?: boolean;
  sources?: CandidateSource[];
  ingest?: (config: IngestionConfig) => Promise<IngestionSummary>;
  imageAuditor?: ImageAuditor;
};

export type CandidateAuditRunResult = IngestionSummary & { exitCode: 0 | 2 };

export async function runCandidateAudit(
  options: CandidateAuditRunOptions,
): Promise<CandidateAuditRunResult> {
  const runId = validateCandidateRunId(options.runId);
  if (options.networkEnabled !== true) throw new Error("CANDIDATE_AUDIT_NETWORK must be 1");

  let paths;
  try {
    paths = await prepareCandidateRunPaths(runId, options.rootDir);
  } catch {
    invalidAdmission();
  }
  const decisions = await readAdmissionFile(paths.jsonPath, paths.runDir);
  const selectedSources = selectAdmittedSources(options.sources ?? proposedSources, decisions);
  const sourceFingerprints: Record<string, string> = {};
  for (const source of selectedSources) {
    const fingerprint = fingerprintCandidateSource(source);
    if (fingerprint === null) invalidAdmission();
    sourceFingerprints[source.id] = fingerprint;
  }
  const rootDir = path.resolve(options.rootDir ?? process.cwd());
  const imageOutputDir = path.resolve(rootDir, ".candidate-catalog", "images", runId);
  const summary = await (options.ingest ?? ingestCandidates)({
    outputDir: paths.runDir,
    imageOutputDir,
    sources: selectedSources,
    allowedSourceIds: selectedSources.map(({ id }) => id),
    sourceFingerprints,
    categoryCaps: candidateTargets,
    minimumTargets: candidateTargets,
    imageAuditor: options.imageAuditor ?? downloadAndAuditImage,
  });
  return { ...summary, exitCode: summary.minimumTargetsMet ? 0 : 2 };
}

async function main(): Promise<void> {
  try {
    const result = await runCandidateAudit({
      runId: process.env.CANDIDATE_RUN_ID,
      networkEnabled: process.env.CANDIDATE_AUDIT_NETWORK === "1",
    });
    console.log(result.report);
    process.exitCode = result.exitCode;
  } catch (error) {
    process.exitCode = 1;
    const knownCodes = new Set([
      "invalid-source-admission",
      "no-admitted-sources",
      "invalid-candidate-run-id",
      "CANDIDATE_AUDIT_NETWORK must be 1",
      "ingestion-already-running",
      "invalid-ingestion-config",
    ]);
    const code = error instanceof Error && knownCodes.has(error.message)
      ? error.message
      : "candidate-audit-failed";
    console.error(code);
  }
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : undefined;
if (invokedPath && fileURLToPath(import.meta.url) === invokedPath) {
  void main();
}

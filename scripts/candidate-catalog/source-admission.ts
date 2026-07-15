import { createHash } from "node:crypto";
import type { CandidateAudit, CandidateRecord } from "../../src/types/candidate-catalog";
import { SourceLoadError, type SourceLoadResult } from "./source-loader";
import type { CandidateSource } from "./sources";

export type CandidateCategory = CandidateRecord["product"]["category"];

export type SourceAdmissionDecision = {
  sourceId: string;
  domain: string;
  sourceFingerprint: string | null;
  sampleSize: number;
  passCount: number;
  passRate: number;
  rejectionCodes: Record<string, number>;
  category: CandidateCategory | null;
  estimatedCategoryContribution: number;
  admitted: boolean;
};

export type AdmissionDependencies = {
  load: (source: CandidateSource, limit: number) => Promise<SourceLoadResult>;
  audit: (record: CandidateRecord, priorRecords: CandidateRecord[]) => CandidateAudit;
};

export type SourceAdmissionErrorCode = "source-context-missing" | "source-definition-invalid" | "admission-sample-invalid";

export class SourceAdmissionError extends Error {
  constructor(public readonly code: SourceAdmissionErrorCode) {
    super(code);
    this.name = "SourceAdmissionError";
  }
}

const sourceErrorCodes = new Set([
  "source-access-denied",
  "source-access-failure",
  "source-fetch-failure",
  "source-structure-failure",
  "source-adapter-incomplete",
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function ownData(value: Record<string, unknown>, key: string): unknown {
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  return descriptor && "value" in descriptor ? descriptor.value : undefined;
}

export function fingerprintCandidateSource(source: CandidateSource): string | null {
  try {
    if (!isPlainObject(source)) return null;
    const id = ownData(source, "id");
    const domain = ownData(source, "domain");
    const url = ownData(source, "url");
    const parser = ownData(source, "parser");
    const selector = ownData(source, "productLinkSelector");
    const context = ownData(source, "context");
    const load = ownData(source, "load");
    if (
      typeof id !== "string" || id.length === 0
      || typeof domain !== "string" || domain.length === 0
      || typeof url !== "string" || url.length === 0
      || typeof parser !== "string" || !["shopify", "html", "shopify-collection", "html-collection"].includes(parser)
      || (parser === "html-collection" && (typeof selector !== "string" || selector.length === 0))
      || (selector !== undefined && (typeof selector !== "string" || selector.length === 0))
      || !isPlainObject(context)
      || (load !== undefined && typeof load !== "function")
    ) return null;
    const merchant = ownData(context, "merchant");
    const currency = ownData(context, "currency");
    const category = ownData(context, "category");
    if (
      typeof merchant !== "string" || merchant.length === 0
      || typeof currency !== "string" || currency.length === 0
      || typeof category !== "string" || category.length === 0
    ) return null;
    const payload = JSON.stringify({
      id,
      domain,
      url,
      parser,
      productLinkSelector: selector ?? null,
      context: { merchant, currency, category },
      hasCustomLoadAdapter: typeof load === "function",
    });
    return createHash("sha256").update(payload).digest("hex");
  } catch {
    return null;
  }
}

function countRejections(
  audits: CandidateAudit[],
  failures: SourceLoadResult["failures"],
): Record<string, number> {
  const counts = new Map<string, number>();
  for (const audit of audits) {
    for (const code of audit.rejectionReasons) counts.set(code, (counts.get(code) ?? 0) + 1);
  }
  for (const failure of failures) counts.set(failure.code, (counts.get(failure.code) ?? 0) + 1);
  return Object.fromEntries([...counts].sort(([left], [right]) =>
    left < right ? -1 : left > right ? 1 : 0));
}

function requireCategory(source: CandidateSource): CandidateCategory {
  if (!source.context?.category) throw new SourceAdmissionError("source-context-missing");
  return source.context.category;
}

const productFailureCodes = new Set([
  "product-access-failure",
  "product-fetch-failure",
  "product-parse-failure",
]);

function validateSample(sample: SourceLoadResult): void {
  if (
    !sample
    || !Number.isInteger(sample.attempted)
    || sample.attempted < 0
    || sample.attempted > 5
    || !Array.isArray(sample.records)
    || !Array.isArray(sample.failures)
    || sample.records.length > sample.attempted
    || sample.failures.length > sample.attempted
    || sample.records.length + sample.failures.length !== sample.attempted
    || sample.failures.some((failure) =>
      !failure || typeof failure !== "object" || !productFailureCodes.has(failure.code))
  ) {
    throw new SourceAdmissionError("admission-sample-invalid");
  }
}

export async function evaluateSourceAdmission(
  source: CandidateSource,
  deps: AdmissionDependencies,
): Promise<SourceAdmissionDecision> {
  const category = requireCategory(source);
  const sourceFingerprint = fingerprintCandidateSource(source);
  if (sourceFingerprint === null) throw new SourceAdmissionError("source-definition-invalid");
  const sample = await deps.load(source, 5);
  validateSample(sample);
  const seenCandidateIds = new Set<string>();
  const audits = sample.records.map((candidate, index, records) => {
    if (seenCandidateIds.has(candidate.product.candidateId)) {
      return {
        capturedAt: candidate.audit.capturedAt,
        rightsStatus: candidate.audit.rightsStatus,
        reviewStatus: "rejected" as const,
        rejectionReasons: ["duplicate-candidate-id"],
      };
    }
    seenCandidateIds.add(candidate.product.candidateId);
    return deps.audit(structuredClone(candidate), structuredClone(records.slice(0, index)));
  });
  const passCount = audits.filter(({ reviewStatus }) => reviewStatus === "accepted").length;
  const sampleSize = sample.attempted;
  const passRate = sampleSize > 0 ? passCount / sampleSize : 0;

  return {
    sourceId: source.id,
    domain: source.domain,
    sourceFingerprint,
    sampleSize,
    passCount,
    passRate,
    rejectionCodes: countRejections(audits, sample.failures),
    category,
    estimatedCategoryContribution: passCount,
    admitted: sampleSize >= 3 && passCount >= 3 && passRate >= 0.6,
  };
}

function safeSourceFailureCode(error: unknown): string {
  if (error instanceof SourceAdmissionError) return error.code;
  if (error instanceof SourceLoadError && sourceErrorCodes.has(error.code)) return error.code;
  return "source-load-failure";
}

function rejectedDecision(
  source: CandidateSource,
  category: CandidateCategory | null,
  code: string,
): SourceAdmissionDecision {
  return {
    sourceId: source.id,
    domain: source.domain,
    sourceFingerprint: fingerprintCandidateSource(source),
    sampleSize: 0,
    passCount: 0,
    passRate: 0,
    rejectionCodes: { [code]: 1 },
    category,
    estimatedCategoryContribution: 0,
    admitted: false,
  };
}

export async function admitSources(
  sources: CandidateSource[],
  deps: AdmissionDependencies,
): Promise<SourceAdmissionDecision[]> {
  const decisions: SourceAdmissionDecision[] = [];
  for (const source of sources) {
    try {
      decisions.push(await evaluateSourceAdmission(source, deps));
    } catch (error) {
      decisions.push(rejectedDecision(
        source,
        source.context?.category ?? null,
        safeSourceFailureCode(error),
      ));
    }
  }
  return decisions;
}

function markdownCell(value: string): string {
  const normalized = value.replace(/\s+/g, " ").trim();
  return Array.from(normalized, (character) =>
    /^[A-Za-z0-9 .,_-]$/.test(character)
      ? character
      : `&#${character.codePointAt(0)!};`).join("");
}

function renderCodes(codes: Record<string, number>): string {
  const entries = Object.entries(codes).sort(([left], [right]) =>
    left < right ? -1 : left > right ? 1 : 0);
  if (entries.length === 0) return "none";
  return entries.map(([code, count]) => `${markdownCell(code)}: ${count}`).join(", ");
}

export function renderAdmissionMarkdown(decisions: SourceAdmissionDecision[]): string {
  const lines = [
    "# Private source admission report",
    "",
    "| Source ID | Domain | Category | Sample | Pass | Rate | Estimated contribution | Decision | Rejection codes |",
    "| --- | --- | --- | ---: | ---: | ---: | ---: | --- | --- |",
  ];
  for (const decision of decisions) {
    lines.push([
      `| ${markdownCell(decision.sourceId)}`,
      markdownCell(decision.domain),
      decision.category === null ? "unavailable" : markdownCell(decision.category),
      decision.sampleSize,
      decision.passCount,
      `${(decision.passRate * 100).toFixed(1)}%`,
      decision.estimatedCategoryContribution,
      decision.admitted ? "admitted" : "rejected",
      `${renderCodes(decision.rejectionCodes)} |`,
    ].join(" | "));
  }
  lines.push("");
  return lines.join("\n");
}

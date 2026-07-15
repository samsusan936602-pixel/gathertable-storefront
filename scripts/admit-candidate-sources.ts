import { lstat, mkdir, realpath, rename, rm, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { isAbsolute, relative, resolve, sep } from "node:path";

import { auditCandidate } from "./candidate-catalog/product-audit";
import { admitSources, renderAdmissionMarkdown, type AdmissionDependencies } from "./candidate-catalog/source-admission";
import { loadCandidateSource } from "./candidate-catalog/source-loader";
import { proposedSources, type CandidateSource } from "./candidate-catalog/sources";

const runIdPattern = /^[a-z0-9][a-z0-9_-]{0,63}$/i;

export type CandidateRunPaths = {
  runDir: string;
  cacheDir: string;
  jsonPath: string;
  markdownPath: string;
};

export type SourceAdmissionRunOptions = {
  runId: string | undefined;
  rootDir?: string;
  sources?: CandidateSource[];
  load?: AdmissionDependencies["load"];
  audit?: AdmissionDependencies["audit"];
  write?: (path: string, contents: string) => Promise<void>;
};

export function validateCandidateRunId(runId: string | undefined): string {
  if (!runId || !runIdPattern.test(runId) || isAbsolute(runId)) {
    throw new Error("CANDIDATE_RUN_ID must be a safe 1-64 character identifier");
  }
  return runId;
}

function assertWithin(parent: string, child: string): void {
  const pathFromParent = relative(parent, child);
  if (
    pathFromParent === ""
    || pathFromParent === ".."
    || pathFromParent.startsWith(`..${sep}`)
    || isAbsolute(pathFromParent)
  ) {
    throw new Error("Candidate run path verification failed");
  }
}

export function resolveCandidateRunPaths(runId: string | undefined, rootDir = process.cwd()): CandidateRunPaths {
  const safeRunId = validateCandidateRunId(runId);
  const privateRoot = resolve(rootDir, ".candidate-catalog", "runs");
  const runDir = resolve(privateRoot, safeRunId);
  assertWithin(privateRoot, runDir);
  return {
    runDir,
    cacheDir: resolve(runDir, "cache"),
    jsonPath: resolve(runDir, "source-admission.json"),
    markdownPath: resolve(runDir, "source-admission.md"),
  };
}

async function inspectRealDirectory(path: string, create: boolean): Promise<string> {
  let status;
  try {
    status = await lstat(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT" || !create) {
      throw new Error("Candidate run path verification failed");
    }
    try {
      await mkdir(path);
      status = await lstat(path);
    } catch {
      throw new Error("Candidate run path verification failed");
    }
  }
  if (status.isSymbolicLink() || !status.isDirectory()) {
    throw new Error("Candidate run path verification failed");
  }
  try {
    return await realpath(path);
  } catch {
    throw new Error("Candidate run path verification failed");
  }
}

async function rejectLinkedReportTarget(path: string, realRoot: string): Promise<void> {
  try {
    const status = await lstat(path);
    if (status.isSymbolicLink() || !status.isFile()) {
      throw new Error("Candidate report target verification failed");
    }
    assertWithin(realRoot, await realpath(path));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
    if (error instanceof Error && error.message === "Candidate report target verification failed") throw error;
    throw new Error("Candidate report target verification failed");
  }
}

export async function prepareCandidateRunPaths(
  runId: string | undefined,
  rootDir = process.cwd(),
): Promise<CandidateRunPaths> {
  const paths = resolveCandidateRunPaths(runId, rootDir);
  const resolvedRoot = resolve(rootDir);
  const realRoot = await inspectRealDirectory(resolvedRoot, false);
  const privateRoot = resolve(resolvedRoot, ".candidate-catalog");
  const runsDir = resolve(privateRoot, "runs");

  const realPrivateRoot = await inspectRealDirectory(privateRoot, true);
  assertWithin(realRoot, realPrivateRoot);
  const realRunsDir = await inspectRealDirectory(runsDir, true);
  assertWithin(realRoot, realRunsDir);
  const realRunDir = await inspectRealDirectory(paths.runDir, true);
  assertWithin(realRoot, realRunDir);
  const realCacheDir = await inspectRealDirectory(paths.cacheDir, true);
  assertWithin(realRoot, realCacheDir);

  await rejectLinkedReportTarget(paths.jsonPath, realRoot);
  await rejectLinkedReportTarget(paths.markdownPath, realRoot);
  return paths;
}

async function writeAtomically(path: string, contents: string): Promise<void> {
  const temporaryPath = `${path}.${process.pid}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporaryPath, contents, { encoding: "utf8", flag: "wx" });
    await rename(temporaryPath, path);
  } catch {
    try {
      await rm(temporaryPath, { force: true });
    } catch {
      // Preserve the safe write error below.
    }
    throw new Error("Candidate admission report write failed");
  }
}

export async function runSourceAdmission(options: SourceAdmissionRunOptions) {
  validateCandidateRunId(options.runId);
  const paths = await prepareCandidateRunPaths(options.runId, options.rootDir);
  const load = options.load ?? ((source: CandidateSource, limit: number) =>
    loadCandidateSource(source, { cacheDir: paths.cacheDir, limit }));
  const decisions = await admitSources(options.sources ?? proposedSources, {
    load,
    audit: options.audit ?? auditCandidate,
  });
  const report = renderAdmissionMarkdown(decisions);
  const write = options.write ?? writeAtomically;

  await write(paths.jsonPath, `${JSON.stringify(decisions, null, 2)}\n`);
  await write(paths.markdownPath, report);

  return {
    decisions,
    report,
    paths,
    exitCode: decisions.some(({ admitted }) => admitted) ? 0 : 2,
  };
}

async function main(): Promise<void> {
  const result = await runSourceAdmission({ runId: process.env.CANDIDATE_RUN_ID });
  process.exitCode = result.exitCode;
  console.log(result.report);
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : undefined;
if (invokedPath && fileURLToPath(import.meta.url) === invokedPath) {
  void main().catch((error: unknown) => {
    process.exitCode = 1;
    console.error(error instanceof Error ? error.message : "Candidate source admission failed");
  });
}

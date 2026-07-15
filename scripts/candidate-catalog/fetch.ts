import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { CANDIDATE_CATALOG_USER_AGENT } from "./access";
import { coordinateHostRequest, type RequestTiming } from "./request-coordinator";

const MAX_REASONABLE_RETRY_AFTER_MS = 60_000;

export type FetchCachedOptions = RequestTiming & {
  cacheDir?: string;
  fetch?: typeof globalThis.fetch;
  now?: () => number;
  sleep?: (milliseconds: number) => Promise<void>;
  maxRetries?: number;
  maxRedirects?: number;
  beforeRedirect?: (url: string) => Promise<void>;
  userAgent?: string;
};

export type CachedResponse = {
  url: string;
  status: number;
  headers: Record<string, string>;
  body: string;
  fetchedAt: string;
  cacheKey: string;
  fromCache: boolean;
};

type CacheMetadata = Omit<CachedResponse, "body" | "fromCache"> & {
  bodyFile: string;
  contentType: string | null;
};

const redirectStatuses = new Set([301, 302, 303, 307, 308]);

function httpsUrl(value: string, errorCode: string): URL {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) throw new Error(errorCode);
    return parsed;
  } catch {
    throw new Error(errorCode);
  }
}

function canonicalPathname(value: URL): string {
  return value.pathname.length > 1 ? value.pathname.replace(/\/+$/, "") : value.pathname;
}

function isSafeRedirect(requested: URL, target: URL): boolean {
  return target.origin === requested.origin
    && canonicalPathname(target) === canonicalPathname(requested)
    && target.search === requested.search
    && target.hash === "";
}

function validateCacheMetadata(value: unknown, requested: URL, cacheKey: string): CacheMetadata {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("invalid-fetch-cache");
  const metadata = value as Partial<CacheMetadata>;
  if (
    typeof metadata.url !== "string"
    || typeof metadata.status !== "number"
    || !Number.isInteger(metadata.status)
    || !metadata.headers
    || typeof metadata.headers !== "object"
    || Array.isArray(metadata.headers)
    || typeof metadata.fetchedAt !== "string"
    || metadata.cacheKey !== cacheKey
    || typeof metadata.bodyFile !== "string"
    || metadata.bodyFile !== `${cacheKey}.body`
    || (metadata.contentType !== null && typeof metadata.contentType !== "string")
  ) throw new Error("invalid-fetch-cache");
  const finalUrl = httpsUrl(metadata.url, "invalid-fetch-cache");
  if (!isSafeRedirect(requested, finalUrl)) throw new Error("invalid-fetch-cache");
  return metadata as CacheMetadata;
}

export class HttpResponseError extends Error {
  constructor(public readonly status: number, public readonly url: string) {
    super(`HTTP ${status} while fetching ${url}`);
    this.name = "HttpResponseError";
  }
}

function retryDelay(response: Response, attempt: number, now: () => number): number {
  const retryAfter = response.headers.get("retry-after");
  if (retryAfter) {
    const seconds = Number(retryAfter);
    const milliseconds = Number.isFinite(seconds)
      ? seconds * 1_000
      : Date.parse(retryAfter) - now();
    if (milliseconds >= 0 && milliseconds <= MAX_REASONABLE_RETRY_AFTER_MS) return milliseconds;
  }
  return Math.min(1_000 * 2 ** attempt, MAX_REASONABLE_RETRY_AFTER_MS);
}

async function releaseBody(response: Response): Promise<void> {
  try {
    await response.body?.cancel();
  } catch {
    // A discarded body must never leak transport details or mask the primary safe error.
  }
}

export async function fetchCached(url: string, options: FetchCachedOptions = {}): Promise<CachedResponse> {
  const requestedUrl = httpsUrl(url, "invalid-fetch-url");
  const maxRetries = options.maxRetries ?? 2;
  const maxRedirects = options.maxRedirects ?? 5;
  if (!Number.isInteger(maxRetries) || maxRetries < 0 || !Number.isInteger(maxRedirects) || maxRedirects < 0) {
    throw new Error("invalid-fetch-options");
  }
  const cacheDir = options.cacheDir ?? join(process.cwd(), ".candidate-catalog", "cache");
  const cacheKey = createHash("sha256").update(url).digest("hex");
  const metadataPath = join(cacheDir, `${cacheKey}.json`);
  const bodyFile = `${cacheKey}.body`;
  try {
    const metadata = validateCacheMetadata(JSON.parse(await readFile(metadataPath, "utf8")) as unknown, requestedUrl, cacheKey);
    const body = await readFile(join(cacheDir, metadata.bodyFile), "utf8");
    return { ...metadata, body, fromCache: true };
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== "ENOENT") {
      if (error instanceof Error && error.message === "invalid-fetch-cache") throw error;
      throw new Error("invalid-fetch-cache");
    }
  }

  const now = options.now ?? Date.now;
  const sleep = options.sleep ?? ((milliseconds: number) =>
    new Promise<void>((resolve) => setTimeout(resolve, milliseconds)));
  const fetcher = options.fetch ?? globalThis.fetch;
  let currentUrl = requestedUrl;
  let redirects = 0;
  let attempt = 0;
  const visited = new Set([currentUrl.toString()]);

  for (;;) {
    const current = currentUrl.toString();
    const response = await coordinateHostRequest(current, { now, sleep }, () => fetcher(current, {
      headers: { "user-agent": options.userAgent ?? CANDIDATE_CATALOG_USER_AGENT },
      redirect: "manual",
    }));
    if (redirectStatuses.has(response.status)) {
      await releaseBody(response);
      const location = response.headers.get("location");
      if (!location || redirects >= maxRedirects) throw new Error("unsafe-fetch-redirect");
      let target: URL;
      try {
        target = httpsUrl(new URL(location, currentUrl).toString(), "unsafe-fetch-redirect");
      } catch {
        throw new Error("unsafe-fetch-redirect");
      }
      const targetUrl = target.toString();
      if (!isSafeRedirect(requestedUrl, target) || visited.has(targetUrl)) throw new Error("unsafe-fetch-redirect");
      await options.beforeRedirect?.(targetUrl);
      visited.add(targetUrl);
      currentUrl = target;
      redirects += 1;
      attempt = 0;
      continue;
    }
    if (response.ok) {
      const responseUrl = response.url || current;
      let finalUrl: URL;
      try {
        finalUrl = httpsUrl(responseUrl, "invalid-fetch-response");
      } catch {
        await releaseBody(response);
        throw new Error("invalid-fetch-response");
      }
      if (finalUrl.toString() !== current || !isSafeRedirect(requestedUrl, finalUrl)) {
        await releaseBody(response);
        throw new Error("unsafe-fetch-redirect");
      }
      const body = await response.text();
      const fetchedAt = new Date(now()).toISOString();
      const headers = Object.fromEntries(response.headers.entries());
      const metadata: CacheMetadata = {
        url: finalUrl.toString(),
        status: response.status,
        headers,
        fetchedAt,
        cacheKey,
        bodyFile,
        contentType: response.headers.get("content-type"),
      };
      await mkdir(cacheDir, { recursive: true });
      await writeFile(join(cacheDir, bodyFile), body, "utf8");
      await writeFile(metadataPath, `${JSON.stringify(metadata, null, 2)}\n`, "utf8");
      return { url: finalUrl.toString(), status: response.status, headers, body, fetchedAt, cacheKey, fromCache: false };
    }

    const retryable = response.status === 429 || response.status >= 500;
    const delay = retryable ? retryDelay(response, attempt, now) : 0;
    await releaseBody(response);
    if (!retryable || attempt >= maxRetries) throw new HttpResponseError(response.status, current);
    await sleep(delay);
    attempt += 1;
  }
}

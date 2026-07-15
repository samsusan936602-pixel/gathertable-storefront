import type { CandidateRecord } from "../../src/types/candidate-catalog";
import { checkSourceAccess } from "./access";
import { discoverHtmlProductUrls } from "./collection-parser";
import { fetchCached, type CachedResponse } from "./fetch";
import { parseHtmlCandidate } from "./html-parser";
import { parseShopifyCandidate } from "./shopify-parser";
import { candidateRecordSchema } from "./schema";
import type { CandidateSource } from "./sources";

export type SourceLoadErrorCode =
  | "source-access-denied"
  | "source-access-failure"
  | "source-fetch-failure"
  | "source-structure-failure"
  | "source-adapter-incomplete";

export class SourceLoadError extends Error {
  constructor(public readonly code: SourceLoadErrorCode) {
    super(code);
    this.name = "SourceLoadError";
  }
}

export type SourceLoadResult = {
  records: CandidateRecord[];
  attempted: number;
  failures: Array<{
    code: "product-access-failure" | "product-fetch-failure" | "product-parse-failure";
  }>;
};

export type SourceLoaderOptions = {
  cacheDir: string;
  limit?: number;
  accessCheck?: typeof checkSourceAccess;
  fetcher?: typeof fetchCached;
};

type AdapterSource = CandidateSource & {
  url: string;
  parser: NonNullable<CandidateSource["parser"]>;
  context: NonNullable<CandidateSource["context"]>;
};

function selected<T>(items: T[], limit?: number): T[] {
  if (limit === undefined) return items;
  return items.slice(0, Math.max(0, Math.floor(limit)));
}

function requireAdapter(source: CandidateSource): AdapterSource {
  if (!source.url || !source.parser || !source.context) throw new SourceLoadError("source-adapter-incomplete");
  if (source.parser === "html-collection" && !source.productLinkSelector) {
    throw new SourceLoadError("source-adapter-incomplete");
  }
  return source as AdapterSource;
}

function canonicalPathname(url: URL): string {
  return url.pathname.length > 1 ? url.pathname.replace(/\/+$/, "") : url.pathname;
}

function validateFinalUrl(requested: string, finalValue: string): string {
  try {
    const initial = new URL(requested);
    const final = new URL(finalValue);
    if (
      initial.protocol !== "https:"
      || final.protocol !== "https:"
      || final.username
      || final.password
      || final.origin !== initial.origin
      || canonicalPathname(final) !== canonicalPathname(initial)
      || final.search !== initial.search
      || final.hash !== ""
    ) throw new Error("unsafe-final-url");
    return final.toString();
  } catch {
    throw new SourceLoadError("source-fetch-failure");
  }
}

async function accessCheckedFetch(
  url: string,
  options: SourceLoaderOptions,
): Promise<CachedResponse> {
  const checked = new Set<string>();
  const checkAccess = async (target: string): Promise<void> => {
    let access;
    try {
      access = await (options.accessCheck ?? checkSourceAccess)(target);
    } catch {
      throw new SourceLoadError("source-access-failure");
    }
    if (!access.allowed) throw new SourceLoadError("source-access-denied");
    checked.add(target);
  };
  await checkAccess(url);
  try {
    const response = await (options.fetcher ?? fetchCached)(url, {
      cacheDir: options.cacheDir,
      beforeRedirect: checkAccess,
    });
    const finalUrl = validateFinalUrl(url, response.url);
    if (!checked.has(finalUrl)) await checkAccess(finalUrl);
    return { ...response, url: finalUrl };
  } catch (error) {
    if (error instanceof SourceLoadError) throw error;
    throw new SourceLoadError("source-fetch-failure");
  }
}

function sourceContext(source: AdapterSource, url: string, capturedAt: string) {
  return { ...source.context, url, capturedAt };
}

async function loadHtmlCollection(
  source: AdapterSource,
  listing: CachedResponse,
  options: SourceLoaderOptions,
): Promise<SourceLoadResult> {
  let discovered: string[];
  try {
    discovered = discoverHtmlProductUrls(listing.body, listing.url, source.productLinkSelector!);
  } catch {
    throw new SourceLoadError("source-structure-failure");
  }
  const urls = selected(discovered, options.limit);
  const result: SourceLoadResult = { records: [], attempted: urls.length, failures: [] };

  for (const url of urls) {
    let productResponse: CachedResponse;
    try {
      productResponse = await accessCheckedFetch(url, options);
    } catch (error) {
      result.failures.push({ code: error instanceof SourceLoadError && error.code.startsWith("source-access-")
        ? "product-access-failure"
        : "product-fetch-failure" });
      continue;
    }

    try {
      result.records.push(parseHtmlCandidate(
        productResponse.body,
        sourceContext(source, productResponse.url, productResponse.fetchedAt),
      ));
    } catch {
      result.failures.push({ code: "product-parse-failure" });
    }
  }

  return result;
}

function loadShopifyCollection(
  source: AdapterSource,
  listing: CachedResponse,
  limit?: number,
): SourceLoadResult {
  let payload: unknown;
  try {
    payload = JSON.parse(listing.body) as unknown;
  } catch {
    throw new SourceLoadError("source-structure-failure");
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new SourceLoadError("source-structure-failure");
  }
  const rawProducts = (payload as { products?: unknown }).products;
  if (!Array.isArray(rawProducts) || rawProducts.length === 0) {
    throw new SourceLoadError("source-structure-failure");
  }

  const products = selected(rawProducts, limit);
  const result: SourceLoadResult = { records: [], attempted: products.length, failures: [] };
  const origin = new URL(listing.url).origin;
  for (const rawProduct of products) {
    try {
      if (!rawProduct || typeof rawProduct !== "object" || Array.isArray(rawProduct)) {
        throw new Error("product-invalid");
      }
      const handle = (rawProduct as { handle?: unknown }).handle;
      if (typeof handle !== "string" || !/^[a-zA-Z0-9_-]+$/.test(handle)) {
        throw new Error("product-handle-invalid");
      }
      const url = new URL(`/products/${handle}`, origin).toString();
      result.records.push(parseShopifyCandidate(
        rawProduct,
        sourceContext(source, url, listing.fetchedAt),
      ));
    } catch {
      result.failures.push({ code: "product-parse-failure" });
    }
  }
  return result;
}

function loadSingle(source: AdapterSource, response: CachedResponse): SourceLoadResult {
  try {
    const context = sourceContext(source, response.url, response.fetchedAt);
    const record = source.parser === "shopify"
      ? parseShopifyCandidate(JSON.parse(response.body), context)
      : parseHtmlCandidate(response.body, context);
    return { records: [record], attempted: 1, failures: [] };
  } catch {
    return { records: [], attempted: 1, failures: [{ code: "product-parse-failure" }] };
  }
}

export async function loadCandidateSource(
  source: CandidateSource,
  options: SourceLoaderOptions,
): Promise<SourceLoadResult> {
  if (source.load) {
    const iterable = await source.load();
    const iterator = iterable[Symbol.iterator]();
    const maximum = options.limit === undefined
      ? Number.POSITIVE_INFINITY
      : Math.max(0, Math.floor(options.limit));
    const result: SourceLoadResult = { records: [], attempted: 0, failures: [] };
    while (result.attempted < maximum) {
      const next = iterator.next();
      if (next.done) break;
      result.attempted += 1;
      const parsed = candidateRecordSchema.safeParse(next.value);
      if (parsed.success) result.records.push(parsed.data);
      else result.failures.push({ code: "product-parse-failure" });
    }
    return result;
  }

  const adapter = requireAdapter(source);
  const response = await accessCheckedFetch(adapter.url, options);
  if (adapter.parser === "html-collection") {
    return loadHtmlCollection(adapter, response, options);
  }
  if (adapter.parser === "shopify-collection") {
    return loadShopifyCollection(adapter, response, options.limit);
  }
  return loadSingle(adapter, response);
}

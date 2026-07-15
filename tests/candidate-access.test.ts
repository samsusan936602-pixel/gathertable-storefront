import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { checkSourceAccess } from "../scripts/candidate-catalog/access";
import { fetchCached } from "../scripts/candidate-catalog/fetch";

const response = (body: string, status = 200, headers?: HeadersInit) =>
  new Response(body, { status, headers });

describe("checkSourceAccess", () => {
  it("allows paths permitted by robots.txt and sends the catalog user agent", async () => {
    let userAgent = "";
    const decision = await checkSourceAccess("https://allowed.example/products/dice", {
      fetch: async (_url, init) => {
        userAgent = new Headers(init?.headers).get("user-agent") ?? "";
        return response("User-agent: *\nDisallow: /private\nAllow: /products");
      },
    });

    expect(decision).toMatchObject({ allowed: true, reason: "allowed-by-robots" });
    expect(userAgent).toContain("GatherTable-CandidateCatalog");
  });

  it("does not bypass a disallowed path", async () => {
    const decision = await checkSourceAccess("https://disallowed.example/private/item", {
      fetch: async () => response("User-agent: *\nDisallow: /private"),
    });
    expect(decision).toMatchObject({ allowed: false, reason: "disallowed-by-robots" });
  });

  it("applies robots wildcards and terminal anchors", async () => {
    const fetch = async () => response("User-agent: *\nDisallow: /*?preview=*\nDisallow: /*.pdf$");
    let time = 0;
    const timing = { now: () => time, sleep: async (ms: number) => { time += ms; } };
    await expect(checkSourceAccess("https://patterns.example/item?preview=true", { fetch, ...timing }))
      .resolves.toMatchObject({ allowed: false });
    await expect(checkSourceAccess("https://patterns.example/manual.pdf", { fetch, ...timing }))
      .resolves.toMatchObject({ allowed: false });
    await expect(checkSourceAccess("https://patterns.example/manual.pdf?download=1", { fetch, ...timing }))
      .resolves.toMatchObject({ allowed: true });
  });

  it("matches specific user-agent groups by product token rather than substring", async () => {
    const decision = await checkSourceAccess("https://token.example/item", {
      fetch: async () => response("User-agent: Gather\nDisallow: /\n\nUser-agent: *\nAllow: /"),
    });
    expect(decision.allowed).toBe(true);
  });

  it("treats an explicit missing robots file as no published restriction", async () => {
    const decision = await checkSourceAccess("https://missing-robots.example/products/item", {
      fetch: async () => response("not found", 404),
    });
    expect(decision).toMatchObject({ allowed: true, reason: "robots-not-published", robotsStatus: 404 });
  });

  it("distinguishes network errors from an explicit missing robots file", async () => {
    const decision = await checkSourceAccess("https://robots-error.example/products/item", {
      fetch: async () => { throw new TypeError("offline"); },
    });
    expect(decision).toMatchObject({ allowed: false, reason: "robots-unavailable" });
  });
});

describe("fetchCached", () => {
  it("returns a cache hit without making an outbound request", async () => {
    const cacheDir = await mkdtemp(join(tmpdir(), "candidate-cache-"));
    let requests = 0;
    const first = await fetchCached("https://merchant.example/item", {
      cacheDir,
      fetch: async () => { requests += 1; return response("catalog page", 200, { "content-type": "text/html" }); },
      now: () => 1_000,
      sleep: async () => undefined,
    });
    const second = await fetchCached("https://merchant.example/item", {
      cacheDir,
      fetch: async () => { requests += 1; return response("changed"); },
      now: () => 2_000,
      sleep: async () => undefined,
    });

    expect(requests).toBe(1);
    expect(first.cacheKey).toBe(second.cacheKey);
    expect(second).toMatchObject({ body: "catalog page", fromCache: true, status: 200 });
    const metadata = JSON.parse(await readFile(join(cacheDir, `${first.cacheKey}.json`), "utf8"));
    expect(metadata).toMatchObject({ url: "https://merchant.example/item", status: 200, contentType: "text/html" });
  });

  it("spaces outbound requests to the same host by at least 1500ms", async () => {
    const cacheDir = await mkdtemp(join(tmpdir(), "candidate-cache-"));
    let time = 10_000;
    const sleeps: number[] = [];
    const options = {
      cacheDir,
      fetch: async () => response("ok"),
      now: () => time,
      sleep: async (ms: number) => { sleeps.push(ms); time += ms; },
    };
    await fetchCached("https://merchant.example/one", options);
    await fetchCached("https://merchant.example/two", options);
    expect(sleeps).toEqual([1500]);
  });

  it("shares host spacing between robots retrieval and the page request", async () => {
    const cacheDir = await mkdtemp(join(tmpdir(), "candidate-cache-"));
    let time = 40_000;
    const sleeps: number[] = [];
    const dependencies = {
      fetch: async (input: URL | RequestInfo) => response(String(input).endsWith("robots.txt") ? "User-agent: *\nAllow: /" : "page"),
      now: () => time,
      sleep: async (ms: number) => { sleeps.push(ms); time += ms; },
    };
    await checkSourceAccess("https://shared.example/item", dependencies);
    await fetchCached("https://shared.example/item", { ...dependencies, cacheDir });
    expect(sleeps).toEqual([1500]);
  });

  it("serializes concurrent same-host cache misses", async () => {
    const cacheDir = await mkdtemp(join(tmpdir(), "candidate-cache-"));
    let time = 50_000;
    const starts: number[] = [];
    const options = {
      cacheDir,
      fetch: async () => { starts.push(time); return response("page"); },
      now: () => time,
      sleep: async (ms: number) => { time += ms; },
    };
    await Promise.all([
      fetchCached("https://concurrent.example/one", options),
      fetchCached("https://concurrent.example/two", options),
    ]);
    expect(starts).toEqual([50_000, 51_500]);
  });

  it("retries 429 and 5xx responses with bounded attempts and honors reasonable Retry-After", async () => {
    const cacheDir = await mkdtemp(join(tmpdir(), "candidate-cache-"));
    let time = 20_000;
    const sleeps: number[] = [];
    const statuses = [429, 503, 200];
    const result = await fetchCached("https://retry.example/item", {
      cacheDir,
      maxRetries: 2,
      fetch: async () => response(statuses.shift() === 200 ? "recovered" : "busy", statuses.length === 2 ? 429 : statuses.length === 1 ? 503 : 200, { "retry-after": "2" }),
      now: () => time,
      sleep: async (ms) => { sleeps.push(ms); time += ms; },
    });
    expect(result.body).toBe("recovered");
    expect(sleeps).toEqual([2000, 2000]);
  });

  it("does not retry permanent HTTP failures", async () => {
    const cacheDir = await mkdtemp(join(tmpdir(), "candidate-cache-"));
    let requests = 0;
    await expect(fetchCached("https://merchant.example/missing", {
      cacheDir,
      fetch: async () => { requests += 1; return response("missing", 404); },
      now: () => 30_000,
      sleep: async () => undefined,
    })).rejects.toMatchObject({ status: 404 });
    expect(requests).toBe(1);
  });

  it("uses the injected clock for HTTP-date Retry-After", async () => {
    const cacheDir = await mkdtemp(join(tmpdir(), "candidate-cache-"));
    let time = Date.parse("2026-07-13T00:00:00Z");
    const sleeps: number[] = [];
    let attempts = 0;
    await fetchCached("https://date-retry.example/item", {
      cacheDir,
      maxRetries: 1,
      fetch: async () => attempts++ === 0
        ? response("busy", 503, { "retry-after": "Mon, 13 Jul 2026 00:00:04 GMT" })
        : response("ok"),
      now: () => time,
      sleep: async (ms) => { sleeps.push(ms); time += ms; },
    });
    expect(sleeps).toEqual([4000]);
  });

  it("stops after the configured number of transient retries", async () => {
    const cacheDir = await mkdtemp(join(tmpdir(), "candidate-cache-"));
    let requests = 0;
    await expect(fetchCached("https://exhausted.example/item", {
      cacheDir,
      maxRetries: 2,
      fetch: async () => { requests += 1; return response("busy", 503); },
      now: () => 70_000 + requests * 2_000,
      sleep: async () => undefined,
    })).rejects.toMatchObject({ status: 503 });
    expect(requests).toBe(3);
  });
});

import { createHash } from "node:crypto";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { fetchCached } from "../scripts/candidate-catalog/fetch";

const reply = (url: string, status: number, headers: HeadersInit = {}, body = "body", cancel?: () => Promise<void>): Response => ({
  url,
  status,
  ok: status >= 200 && status < 300,
  headers: new Headers(headers),
  body: cancel ? { cancel } : null,
  text: async () => body,
} as Response);

const options = async () => ({
  cacheDir: await mkdtemp(path.join(tmpdir(), "candidate-redirect-cache-")),
  now: () => 1_000,
  sleep: async () => undefined,
});

describe("fetchCached redirect safety", () => {
  it("releases a redirect response body before following it", async () => {
    const requested = "https://shop.test/products/item";
    const finalUrl = `${requested}/`;
    let released = 0;
    await fetchCached(requested, {
      ...await options(),
      beforeRedirect: async () => undefined,
      fetch: async (input) => String(input) === requested
        ? reply(requested, 301, { location: finalUrl }, "discarded", async () => { released += 1; })
        : reply(finalUrl, 200),
    });
    expect(released).toBe(1);
  });

  it("releases retryable and terminal error response bodies", async () => {
    const url = "https://shop.test/products/item";
    let retryReleased = 0;
    let terminalReleased = 0;
    let calls = 0;
    await expect(fetchCached(url, {
      ...await options(),
      maxRetries: 1,
      fetch: async () => {
        calls += 1;
        return calls === 1
          ? reply(url, 503, {}, "retry", async () => { retryReleased += 1; })
          : reply(url, 404, {}, "terminal", async () => { terminalReleased += 1; });
      },
    })).rejects.toThrow("HTTP 404");
    expect(retryReleased).toBe(1);
    expect(terminalReleased).toBe(1);
  });

  it("does not let body cancellation errors mask the sanitized fetch error", async () => {
    const url = "https://shop.test/products/item";
    await expect(fetchCached(url, {
      ...await options(),
      fetch: async () => reply(url, 404, {}, "discarded", async () => { throw new Error("private cancellation detail"); }),
    })).rejects.toThrow("HTTP 404");
  });

  it("consumes a successful response normally without cancelling it", async () => {
    const url = "https://shop.test/products/item";
    let cancelled = 0;
    const result = await fetchCached(url, {
      ...await options(),
      fetch: async () => reply(url, 200, {}, "complete body", async () => { cancelled += 1; }),
    });
    expect(result.body).toBe("complete body");
    expect(cancelled).toBe(0);
  });

  it("releases a successful response with an unparseable final URL before throwing a safe error", async () => {
    let cancelled = 0;
    await expect(fetchCached("https://shop.test/products/item", {
      ...await options(),
      fetch: async () => reply("not a valid URL", 200, {}, "discarded", async () => {
        cancelled += 1;
        throw new Error("private cancellation detail");
      }),
    })).rejects.toThrow("invalid-fetch-response");
    expect(cancelled).toBe(1);
  });

  it.each([-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])("rejects invalid maxRetries %s before fetching", async (maxRetries) => {
    let called = false;
    await expect(fetchCached("https://shop.test/products/item", {
      ...await options(),
      maxRetries,
      fetch: async () => { called = true; return reply("https://shop.test/products/item", 200); },
    })).rejects.toThrow("invalid-fetch-options");
    expect(called).toBe(false);
  });

  it("records the validated final response URL", async () => {
    const url = "https://shop.test/products/item";
    const result = await fetchCached(url, {
      ...await options(),
      fetch: async () => reply(url, 200),
    });
    expect(result.url).toBe(url);
  });

  it("rejects cross-origin redirects before fetching the destination body", async () => {
    const calls: string[] = [];
    await expect(fetchCached("https://shop.test/products/item", {
      ...await options(),
      fetch: async (input) => {
        calls.push(String(input));
        return reply(String(input), 302, { location: "https://evil.test/products/item" });
      },
    })).rejects.toThrow("unsafe-fetch-redirect");
    expect(calls).toEqual(["https://shop.test/products/item"]);
  });

  it("checks access before following a safe same-origin canonical redirect", async () => {
    const requested = "https://shop.test/products/item";
    const finalUrl = `${requested}/`;
    const calls: string[] = [];
    const checked: string[] = [];
    const result = await fetchCached(requested, {
      ...await options(),
      beforeRedirect: async (url) => { checked.push(url); },
      fetch: async (input) => {
        const url = String(input);
        calls.push(url);
        return url === requested
          ? reply(url, 301, { location: finalUrl })
          : reply(url, 200, {}, "accepted");
      },
    });
    expect(calls).toEqual([requested, finalUrl]);
    expect(checked).toEqual([finalUrl]);
    expect(result).toMatchObject({ url: finalUrl, body: "accepted" });
  });

  it.each([
    ["loop", "https://shop.test/products/item"],
    ["HTTP downgrade", "http://shop.test/products/item/"],
    ["malformed location", "https://[broken"],
    ["source identity change", "https://shop.test/fr/products/item"],
  ])("rejects a redirect %s", async (_label, location) => {
    const requested = "https://shop.test/products/item";
    let calls = 0;
    await expect(fetchCached(requested, {
      ...await options(),
      maxRedirects: 2,
      fetch: async (input) => {
        calls += 1;
        return reply(String(input), 302, { location });
      },
    })).rejects.toThrow("unsafe-fetch-redirect");
    expect(calls).toBeLessThanOrEqual(3);
  });

  it("rejects too many canonical redirect hops", async () => {
    const requested = "https://shop.test/products/item";
    let calls = 0;
    await expect(fetchCached(requested, {
      ...await options(),
      maxRedirects: 1,
      fetch: async (input) => {
        calls += 1;
        return reply(String(input), 302, { location: `${requested}${"/".repeat(calls)}` });
      },
    })).rejects.toThrow("unsafe-fetch-redirect");
    expect(calls).toBe(2);
  });

  it("rejects a cached final URL that is not valid HTTPS", async () => {
    const requested = "https://shop.test/products/item";
    const cacheDir = await mkdtemp(path.join(tmpdir(), "candidate-invalid-final-cache-"));
    const cacheKey = createHash("sha256").update(requested).digest("hex");
    await writeFile(path.join(cacheDir, `${cacheKey}.body`), "private body", "utf8");
    await writeFile(path.join(cacheDir, `${cacheKey}.json`), JSON.stringify({
      url: "http://shop.test/products/item",
      status: 200,
      headers: {},
      fetchedAt: "2026-07-14T00:00:00.000Z",
      cacheKey,
      bodyFile: `${cacheKey}.body`,
      contentType: "text/html",
    }), "utf8");
    await expect(fetchCached(requested, {
      cacheDir,
      fetch: async () => { throw new Error("must-not-fetch"); },
    })).rejects.toThrow("invalid-fetch-cache");
  });
});

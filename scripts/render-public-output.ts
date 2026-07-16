import { spawn, execSync } from "node:child_process";
import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import publicProducts from "../src/data/public-products.json";
import { policies } from "../src/lib/policies";

/**
 * Renders every public route of the production build to static HTML under
 * output/public-scan so the consumer-output and internal-link scanners can
 * audit exactly what visitors receive. Built client JS is copied alongside so
 * script content stays in scope for the protected-term scan.
 */

const PORT = 3971;
const ROOT = path.resolve("output/public-scan");

export function publicRoutes(): string[] {
  const fixed = ["/", "/shop/", "/about/", "/faq/", "/contact/", "/account/", "/checkout/", "/orders/", "/track-order/", "/cancel-order/", "/privacy-choices/"];
  const products = (publicProducts as Array<{ slug: string }>).map((product) => `/product/${product.slug}/`);
  const policyPages = Object.keys(policies).map((slug) => `/policies/${slug}/`);
  return [...fixed, ...policyPages, ...products];
}

async function waitForServer(baseUrl: string, timeoutMs = 120_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(baseUrl, { redirect: "manual" });
      if (response.status < 500) return;
    } catch {
      // Server not accepting connections yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`Timed out waiting for ${baseUrl}`);
}

async function saveRoute(baseUrl: string, route: string): Promise<void> {
  const response = await fetch(`${baseUrl}${route}`);
  if (!response.ok) throw new Error(`GET ${route} returned ${response.status}`);
  const html = await response.text();
  const target = route === "/" ? path.join(ROOT, "index.html") : path.join(ROOT, route.replace(/^\/|\/$/g, ""), "index.html");
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, html, "utf8");
}

async function main(): Promise<void> {
  if (!existsSync(path.resolve(".next"))) throw new Error("Run `next build` before rendering public output.");
  await rm(ROOT, { recursive: true, force: true });
  await mkdir(ROOT, { recursive: true });

  const server = spawn(process.execPath, [path.resolve("node_modules/next/dist/bin/next"), "start", "-p", String(PORT)], {
    cwd: process.cwd(),
    stdio: "ignore",
    env: process.env,
  });
  const stopServer = () => {
    if (server.pid && !server.killed) {
      try {
        if (process.platform === "win32") execSync(`taskkill /pid ${server.pid} /t /f`, { stdio: "ignore" });
        else server.kill("SIGTERM");
      } catch {
        // Best effort; the process may already be gone.
      }
    }
  };

  try {
    const baseUrl = `http://127.0.0.1:${PORT}`;
    await waitForServer(baseUrl);
    const routes = publicRoutes();
    const batchSize = 8;
    for (let index = 0; index < routes.length; index += batchSize) {
      await Promise.all(routes.slice(index, index + batchSize).map((route) => saveRoute(baseUrl, route)));
    }
    const staticDir = path.resolve(".next/static");
    if (existsSync(staticDir)) await cp(staticDir, path.join(ROOT, "_next/static"), { recursive: true });
    console.log(`Rendered ${routes.length} public routes to ${path.relative(process.cwd(), ROOT)}.`);
  } finally {
    stopServer();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}

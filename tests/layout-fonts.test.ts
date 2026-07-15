import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("storefront fonts", () => {
  it("does not require a network font download during the build", async () => {
    const layout = await readFile(join(process.cwd(), "src/app/layout.tsx"), "utf8");

    expect(layout).not.toContain("next/font/google");
    expect(layout).toContain("next/font/local");
    expect(layout).toContain('data-scroll-behavior="smooth"');
  });

  it("resolves the local font aliases where the generated variables are attached", async () => {
    const css = await readFile(join(process.cwd(), "src/app/globals.css"), "utf8");

    expect(css).toContain("body{--display:var(--font-display);--sans:var(--font-sans);");
  });
});

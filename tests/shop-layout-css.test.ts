import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");

function declarations(selector: string) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return css.match(new RegExp(`${escaped}\\{([^}]*)\\}`))?.[1] ?? "";
}

describe("shop toolbar layout", () => {
  it("keeps controls from collapsing the predictive search on wider screens", () => {
    expect(declarations(".shop-tools")).toMatch(/(?:^|;)flex-wrap:wrap(?:;|$)/);
    expect(declarations(".shop-tools")).toMatch(/(?:^|;)height:auto(?:;|$)/);
    expect(declarations(".shop-tools")).toMatch(/(?:^|;)min-height:50px(?:;|$)/);
    expect(declarations(".shop-tools select")).toMatch(/(?:^|;)width:auto(?:;|$)/);
    expect(declarations(".shop-tools select")).toMatch(/(?:^|;)flex-shrink:0(?:;|$)/);
    expect(declarations(".shop-tools>span")).toMatch(/(?:^|;)flex-shrink:0(?:;|$)/);
    expect(declarations(".shop-tools>.predictive-search")).toMatch(
      /(?:^|;)flex:[^;]*\b280px(?:;|$)/,
    );
    expect(css).toMatch(
      /@media\(max-width:640px\)[^{]*\{[\s\S]*?\.shop-tools>\.predictive-search\{[^}]*flex-basis:100%[^}]*width:100%[^}]*min-width:0[^}]*\}/,
    );
  });

  it("keeps the mobile filter backdrop click target outside the drawer panel", () => {
    expect(declarations(".filter-backdrop")).toMatch(/(?:^|;)left:80%(?:;|$)/);
    expect(declarations(".filter-backdrop")).toMatch(/(?:^|;)right:0(?:;|$)/);
  });
});

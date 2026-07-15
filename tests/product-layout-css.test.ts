import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("src/app/globals.css", "utf8").replace(/\s+/g, "");

describe("product detail responsive layout", () => {
  it("allows grid children to shrink inside a mobile viewport", () => {
    expect(css).toContain(".product-detail>*{min-width:0}");
  });
});

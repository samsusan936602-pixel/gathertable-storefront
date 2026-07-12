import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");

function declarations(selector: string) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return css.match(new RegExp(`${escaped}\\{([^}]*)\\}`))?.[1] ?? "";
}

describe("checkout readiness layout", () => {
  it("centers restoring and empty checkout states without a fixed width", () => {
    expect(declarations(".checkout-state")).toMatch(/(?:^|;)display:grid(?:;|$)/);
    expect(declarations(".checkout-state")).toMatch(/(?:^|;)text-align:center(?:;|$)/);
    expect(declarations(".checkout-state h1")).toMatch(/font:[^;]*clamp\(/);
  });

  it("keeps the demo boundary icon and copy aligned", () => {
    expect(declarations(".checkout-demo-boundary")).toMatch(/(?:^|;)display:flex(?:;|$)/);
    expect(declarations(".checkout-demo-boundary")).toMatch(/(?:^|;)align-items:flex-start(?:;|$)/);
  });
});

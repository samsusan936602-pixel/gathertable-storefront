import { describe, expect, it } from "vitest";

import { resolvePrivateCandidateAsset } from "../src/lib/server/private-candidate-assets";
import {
  dynamic,
  generateStaticParams,
} from "../src/app/preview-assets/[...path]/route";

describe("private candidate preview assets", () => {
  it("declares a static-export-safe route without production asset params", () => {
    expect(dynamic).toBe("force-static");
    expect(generateStaticParams()).toEqual([{ path: ["_"] }]);
  });

  it("resolves an asset below the ignored private image root in development", () => {
    expect(resolvePrivateCandidateAsset(["source", "image.webp"], {
      nodeEnv: "development", previewEnabled: true,
    }).replaceAll("\\", "/")).toMatch(/\.candidate-catalog\/images\/source\/image\.webp$/);
  });

  it("rejects production, a disabled preview, traversal, and empty paths", () => {
    expect(() => resolvePrivateCandidateAsset(["image.webp"], { nodeEnv: "production", previewEnabled: true })).toThrow(/disabled/i);
    expect(() => resolvePrivateCandidateAsset(["image.webp"], { nodeEnv: "development", previewEnabled: false })).toThrow(/disabled/i);
    expect(() => resolvePrivateCandidateAsset(["..", "records.json"], { nodeEnv: "development", previewEnabled: true })).toThrow(/path/i);
    expect(() => resolvePrivateCandidateAsset([], { nodeEnv: "development", previewEnabled: true })).toThrow(/path/i);
  });
});

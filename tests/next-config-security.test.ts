import { describe, expect, it } from "vitest";
import nextConfig from "../next.config";

describe("Next.js security configuration", () => {
  it("does not advertise the framework in response headers", () => {
    expect(nextConfig.poweredByHeader).toBe(false);
  });
});

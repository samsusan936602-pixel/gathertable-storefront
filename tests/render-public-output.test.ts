import { describe, expect, it } from "vitest";
import * as renderer from "../scripts/render-public-output";

describe("public output renderer", () => {
  it("includes every customer-care destination in the rendered public routes", () => {
    const publicRoutes = (renderer as { publicRoutes?: () => string[] }).publicRoutes;

    expect(publicRoutes?.()).toEqual(expect.arrayContaining([
      "/orders/",
      "/track-order/",
      "/cancel-order/",
    ]));
  });
});

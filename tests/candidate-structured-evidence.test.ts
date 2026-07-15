import { describe, expect, it } from "vitest";

import { extractStructuredEvidence } from "../scripts/candidate-catalog/structured-evidence";

describe("extractStructuredEvidence", () => {
  it("normalizes explicit specification labels and values into product fields", () => {
    expect(extractStructuredEvidence([
      { label: "  MATERIALS ", value: " Solid   walnut " },
      { label: "Dimension", value: " 12 x   8 in " },
      { label: "Weight", value: " 2   lb " },
      { label: "Includes", value: " Tray   and bag " },
      { label: "Compatibility", value: " Standard dice " },
      { label: "Capacity", value: " 7 dice " },
    ])).toEqual({
      material: "Solid walnut",
      dimensions: { value: "12 x 8 in" },
      weight: "2 lb",
      packageContents: "Tray and bag",
      compatibility: ["Standard dice", "Capacity: 7 dice"],
    });
  });

  it("accepts only the explicit label allowlist", () => {
    expect(extractStructuredEvidence([
      { label: "Description", value: "Solid walnut" },
      { label: "Why buy it", value: "Fits every table" },
      { label: "Color", value: "Forest" },
      { label: "Care", value: "Wipe clean" },
      { label: "Materials used for a premium finish", value: "Walnut" },
    ])).toEqual({});
  });

  it("removes a trailing colon when normalizing labels", () => {
    expect(extractStructuredEvidence([
      { label: "  Material:  ", value: "Walnut" },
      { label: "Package   Contents:", value: "Tray and bag" },
    ])).toEqual({
      material: "Walnut",
      packageContents: "Tray and bag",
    });
  });

  it("preserves the first observed scalar evidence and deduplicates compatibility", () => {
    expect(extractStructuredEvidence([
      { label: "Material", value: "Solid walnut with felt lining" },
      { label: "Material", value: "Walnut" },
      { label: "Dimensions", value: "12 x 8 x 2 in" },
      { label: "Size", value: "Small, Large" },
      { label: "Weight", value: "2 lb" },
      { label: "Weight", value: "3 lb" },
      { label: "Includes", value: "Tray and bag" },
      { label: "Package contents", value: "Tray" },
      { label: "Compatibility", value: "Standard dice" },
      { label: "Compatibility", value: "Standard dice" },
      { label: "Compatibility", value: "Capacity: 7 dice" },
      { label: "Capacity", value: "7 dice" },
      { label: "Capacity", value: "7 dice" },
    ])).toEqual({
      material: "Solid walnut with felt lining",
      dimensions: { value: "12 x 8 x 2 in" },
      weight: "2 lb",
      packageContents: "Tray and bag",
      compatibility: ["Standard dice", "Capacity: 7 dice"],
    });
  });

  it("accepts explicitly labeled capacity variants without discarding their qualifier", () => {
    expect(extractStructuredEvidence([
      { label: "Card Capacity Unsleeved", value: "239" },
      { label: "Sleeved Card Capacity", value: "190" },
    ])).toEqual({
      compatibility: [
        "Capacity: Card Capacity Unsleeved: 239",
        "Capacity: Sleeved Card Capacity: 190",
      ],
    });
  });

  it("accepts the explicit short Contents label", () => {
    expect(extractStructuredEvidence([{ label: "Contents", value: "3x brushes" }])).toEqual({
      packageContents: "3x brushes",
    });
  });
});

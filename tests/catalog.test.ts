import { describe, expect, it } from "vitest";
import { genericizeTitle, normalizeProduct } from "@/lib/catalog";

describe("catalog normalization", () => {
  it("replaces protected franchise terms with generic language", () => {
    expect(genericizeTitle("Dungeons & Dragons Premium Dice Tray")).toBe("Premium RPG Dice Tray");
    expect(genericizeTitle("Compatible with Dungeons &amp; Dragons")).toBe("Compatible with RPG");
    expect(genericizeTitle("Magic: The Gathering Card Sleeves")).toBe("Trading Card Sleeves");
  });

  it("normalizes dollars to integer cents and preserves source metadata", () => {
    const product = normalizeProduct({
      sourceUrl: "https://example.com/tray",
      title: "Walnut Dice Tray",
      price: "$39.99",
      sku: "TRAY-1",
      imageUrls: ["https://example.com/tray.jpg"],
    });
    expect(product.price).toBe(3999);
    expect(product.source.status).toBe("temporary-source");
    expect(product.slug).toBe("walnut-dice-tray");
  });
});

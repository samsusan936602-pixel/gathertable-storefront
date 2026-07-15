import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { parseHtmlCandidate } from "../scripts/candidate-catalog/html-parser";
import { auditCandidate } from "../scripts/candidate-catalog/product-audit";

const fixture = readFileSync(resolve("tests", "fixtures", "candidate-catalog", "product-page.html"), "utf8");
const source = { url: "https://merchant.example/products/tray", merchant: "Tabletop Workshop", currency: "USD", capturedAt: "2026-07-13T10:30:00+08:00", category: "dice-accessories" as const };

describe("parseHtmlCandidate", () => {
  it("parses JSON-LD offers, variants, images and visible specifications", () => {
    const record = parseHtmlCandidate(fixture, source);
    expect(record.product).toMatchObject({ originalTitle: "Walnut Dice Tray", sourceProductId: "WDT-F-S", description: "A folding dice tray with a soft lining." });
    expect(record.variants).toHaveLength(2);
    expect(record.variants[0]).toMatchObject({ sku: "WDT-F-S", stock: true, price: { amount: "24.00", currency: "USD" } });
    expect(record.variants[1]).toMatchObject({ sku: "WDT-O-S", stock: false });
    expect(record.images).toEqual([{ sourceUrl: "https://cdn.example/tray.jpg" }]);
    expect(record.product).toMatchObject({ material: "Walnut wood", dimensions: { value: "12 x 8 in" } });
    expect(record.product).not.toHaveProperty("reviewer");
  });

  it("rejects missing SKU, malformed JSON-LD, and incomplete variants", () => {
    expect(() => parseHtmlCandidate(fixture.replace('"sku":"WDT-F-S"', '"sku":""'), source)).toThrow();
    expect(() => parseHtmlCandidate(fixture.replace('{"@context"', '{bad{"@context"'), source)).toThrow();
    const incomplete = fixture.replace('"offers":[', '"offers":[{"@type":"Offer","price":"24.00","priceCurrency":"USD","availability":"https://schema.org/InStock"},');
    expect(() => parseHtmlCandidate(incomplete, source)).toThrow();
  });

  it("rejects unsupported pages instead of guessing from prose", () => {
    expect(() => parseHtmlCandidate("<html><body><h1>Great dice tray $20</h1><p>SKU maybe DICE-1</p></body></html>", source)).toThrow();
  });

  it("extracts specifications from JSON-LD PropertyValue entries", () => {
    const html = fixture
      .replace('"description":"A folding dice tray with a soft lining."', '"description":"A folding dice tray with a soft lining.","additionalProperty":[{"@type":"PropertyValue","name":"Material","value":"Maple  wood"},{"@type":"PropertyValue","name":"Capacity","value":"8 dice"},{"@type":"Thing","name":"Weight","value":"ignored"}]')
      .replace("<th>Material</th>", "<th>Care</th>");
    expect(parseHtmlCandidate(html, source).product).toMatchObject({
      material: "Maple wood",
      compatibility: ["Capacity: 8 dice"],
    });
    expect(parseHtmlCandidate(html, source).product).not.toHaveProperty("weight");
  });

  it("extracts specifications from tables, definition lists, and data-product-field structures", () => {
    const html = fixture.replace("</body>", `<table class="product-specifications"><tr><th>Size</th><td>10 x 10 in</td></tr></table>
      <dl><dt>Weight</dt><dd>1.5 lb</dd><dt>Compatibility</dt><dd>Standard dice</dd></dl>
      <div data-product-field="includes">One tray and bag</div></body>`);
    expect(parseHtmlCandidate(html, source).product).toMatchObject({
      dimensions: { value: "12 x 8 in" },
      weight: "1.5 lb",
      packageContents: "One tray and bag",
      compatibility: ["Standard dice"],
    });
  });

  it("accepts a JSON-LD ProductGroup that directly describes the current product", () => {
    const html = fixture.replace('"@type":"Product"', '"@type":"ProductGroup"');
    expect(parseHtmlCandidate(html, source).product).toMatchObject({
      originalTitle: "Walnut Dice Tray",
      sourceProductId: "WDT-F-S",
    });
  });

  it("prefers product-scoped JSON-LD identity over a preceding related-product data ID", () => {
    const html = fixture
      .replace('"@type":"Product"', '"@type":"ProductGroup"')
      .replace("<body>", '<body><div class="related-product" data-product-id="related-123"></div>');

    expect(parseHtmlCandidate(html, source).product).toMatchObject({
      sourceProductId: "WDT-F-S",
      sourceSku: "WDT-F-S",
    });
  });

  it("extracts only explicitly labeled facts from scoped product-description structures", () => {
    const html = fixture
      .replace("<th>Material</th>", "<th>Care</th>")
      .replace("<th>Dimensions</th>", "<th>Care</th>")
      .replace("</body>", `<div class="product-info__description">
        <p><strong>Dimensions:</strong> 9.86 x 3.16 x 3.14 in</p>
        <p><span style="font-weight: bold;">Contents:</span> 3x brushes</p>
        <p><strong>Card Capacity Unsleeved:</strong> 239<br><strong>Card Capacity with Standard Sleeves:</strong> 190</p>
        <p><strong>Why buy it:</strong> Premium and delightful</p>
      </div></body>`);
    expect(parseHtmlCandidate(html, source).product).toMatchObject({
      dimensions: { value: "9.86 x 3.16 x 3.14 in" },
      packageContents: "3x brushes",
      compatibility: [
        "Capacity: Card Capacity Unsleeved: 239",
        "Capacity: Card Capacity with Standard Sleeves: 190",
      ],
    });
  });

  it("extracts an explicit capacity list only when introduced by a capacity heading", () => {
    const html = fixture.replace("</body>", `<div class="product-detail-description-text">
      <p><strong>Minthive 30+ Xenoskin capacity</strong></p>
      <ul><li>Grading Service Card Cases: 30</li><li>Boulder Deck Case 100+: 4x</li></ul>
      <p><strong>Highlights</strong></p><ul><li>Premium construction</li></ul>
    </div></body>`);
    expect(parseHtmlCandidate(html, source).product.compatibility).toEqual([
      "Capacity: Grading Service Card Cases: 30",
      "Capacity: Boulder Deck Case 100+: 4x",
    ]);
  });

  it("does not infer specifications from paragraphs or Color-only fields", () => {
    const html = fixture.replace("</body>", `<p>Material: Oak</p><p>Weight: 2 lb</p>
      <div data-product-field="Color">Forest</div></body>`);
    const product = parseHtmlCandidate(html, source).product;
    expect(product).toMatchObject({ material: "Walnut wood", dimensions: { value: "12 x 8 in" } });
    expect(product).not.toHaveProperty("weight");
    expect(product).not.toHaveProperty("color");
  });

  it("uses first-observed JSON-LD evidence before conflicting HTML channels", () => {
    const html = fixture
      .replace('"description":"A folding dice tray with a soft lining."', '"description":"A folding dice tray with a soft lining.","additionalProperty":[{"@type":"PropertyValue","name":"Material","value":"Precise JSON-LD walnut"},{"@type":"PropertyValue","name":"Dimensions","value":"11 x 7 x 2 in"}]')
      .replace("</body>", `<dl><dt>Material</dt><dd>Definition-list maple</dd><dt>Dimensions</dt><dd>Generic</dd></dl>
        <div data-product-field="material">Data-field oak</div></body>`);
    expect(parseHtmlCandidate(html, source).product).toMatchObject({
      material: "Precise JSON-LD walnut",
      dimensions: { value: "11 x 7 x 2 in" },
    });
  });

  it("preserves exact product-level availability, source SKU, and rejects offer currency mismatch", () => {
    const html = fixture.replace('"sku":"WDT-F-S"', '"sku":"MASTER-SKU","productID":"prod-77","availability":"https://schema.org/InStock"');
    const record = parseHtmlCandidate(html, source);
    expect(record.product).toMatchObject({ sourceProductId: "prod-77", sourceSku: "MASTER-SKU", availabilityText: "https://schema.org/InStock" });
    expect(() => parseHtmlCandidate(fixture.replace('"priceCurrency":"USD"', '"priceCurrency":"EUR"'), source)).toThrow(/currency/i);
  });

  it.each([
    ["https://schema.org/OutOfStock", "https://schema.org/InStock", [false, true], []],
    ["https://schema.org/InStock", "https://schema.org/OutOfStock", [true, false], []],
    ["https://schema.org/PreOrder", "https://schema.org/InStock", [undefined, true], []],
    ["https://schema.org/InStock", "https://schema.org/PreOrder", [true, undefined], []],
    ["https://schema.org/OutOfStock", "https://schema.org/ComingSoon", [false, undefined], ["ambiguous-availability"]],
    ["https://schema.org/ComingSoon", "https://schema.org/OutOfStock", [undefined, false], ["ambiguous-availability"]],
  ])("keeps offer-level availability variant-scoped regardless of order (%s, %s)", (first, second, expectedStocks, expectedAvailabilityReasons) => {
    const html = fixture
      .replace("https://schema.org/InStock", "FIRST_AVAILABILITY")
      .replace("https://schema.org/OutOfStock", "SECOND_AVAILABILITY")
      .replace("FIRST_AVAILABILITY", first)
      .replace("SECOND_AVAILABILITY", second);
    const record = parseHtmlCandidate(html, source);
    const availabilityReasons = auditCandidate(record).rejectionReasons.filter((reason) =>
      ["ambiguous-availability", "preorder-only", "unavailable"].includes(reason),
    );

    expect(record.product).not.toHaveProperty("availabilityText");
    expect(record.variants.map((variant) => variant.stock)).toEqual(expectedStocks);
    expect(availabilityReasons).toEqual(expectedAvailabilityReasons);
  });

  it("requires directly observed currency on every JSON-LD offer", () => {
    const missingCurrency = fixture.replace('"price":"25.00","priceCurrency":"USD"', '"price":"25.00"');
    expect(() => parseHtmlCandidate(missingCurrency, source)).toThrow("Offer requires an observed currency");
    const mismatchedCurrency = fixture.replace('"price":"25.00","priceCurrency":"USD"', '"price":"25.00","priceCurrency":"EUR"');
    expect(() => parseHtmlCandidate(mismatchedCurrency, source)).toThrow("Offer currency does not match source currency");
  });

  it("uses only product price currency metadata for HTML fallback offers", () => {
    const html = `<meta property="product:price:currency" content="USD"><meta name="currency" content="EUR"><h1>Dice Cup</h1><div data-product-id="cup-1"></div><img data-product-image src="https://cdn.example/cup.jpg"><div data-product-variant data-sku="CUP-RED" data-price="12.00" data-availability="InStock" data-option-color="Red"></div>`;
    expect(parseHtmlCandidate(html, source).variants[0].price.currency).toBe("USD");
    expect(() => parseHtmlCandidate(html.replace('property="product:price:currency" content="USD"', 'property="product:price:currency" content="EUR"'), source)).toThrow("Offer currency does not match source currency");
    expect(() => parseHtmlCandidate(html.replace('<meta property="product:price:currency" content="USD">', ""), source)).toThrow("Offer requires an observed currency");
  });

  it("omits the whole description when it contains internal or policy wording", () => {
    const html = fixture.replace("A folding dice tray with a soft lining.", "A folding dice tray. Supplier source notes and return policy apply.");
    expect(parseHtmlCandidate(html, source).product).not.toHaveProperty("description");
  });

  it("omits descriptions containing hyphenated delivery-policy wording", () => {
    const html = fixture.replace("A folding dice tray with a soft lining.", "A folding dice tray. Delivery-policy details apply.");
    expect(parseHtmlCandidate(html, source).product).not.toHaveProperty("description");
  });

  it("retains a neutral product description", () => {
    expect(parseHtmlCandidate(fixture, source).product.description).toBe("A folding dice tray with a soft lining.");
  });

  it("omits a long description that cannot be positively verified by the strict English gate", () => {
    const html = fixture.replace(
      "A folding dice tray with a soft lining.",
      "This miniature paint brush is handmade using Rotmarder sable hair for ultra precise highlights.",
    );
    expect(parseHtmlCandidate(html, source).product).not.toHaveProperty("description");
  });

  it("does not use standalone generic policy wording as description or specification evidence", () => {
    const html = fixture
      .replace("A folding dice tray with a soft lining.", "Privacy policy")
      .replace("</body>", '<dl><dt>Material</dt><dd>Privacy policy</dd><dt>Compatibility</dt><dd>Terms of service</dd></dl></body>');
    const product = parseHtmlCandidate(html, source).product;
    expect(product).not.toHaveProperty("description");
    expect(product.material).toBe("Walnut wood");
    expect(product.material).not.toBe("Privacy policy");
    expect(product).not.toHaveProperty("compatibility");
  });
  it("does not use policy wording embedded in a structured value", () => {
    const html = fixture.replace("Walnut wood", "Walnut wood; see our privacy policy for details");
    expect(parseHtmlCandidate(html, source).product).not.toHaveProperty("material");
  });
  it("does not use generic terms wording embedded in structured evidence", () => {
    const html = fixture.replace("Walnut wood", "Walnut wood; promotional terms apply");
    expect(parseHtmlCandidate(html, source).product).not.toHaveProperty("material");
  });

  it("uses explicit HTML variant data without inferring stock and rejects incomplete variants", () => {
    const html = `<meta property="product:price:currency" content="USD"><h1>Dice Cup</h1><div data-product-id="cup-1"></div><img data-product-image src="https://cdn.example/cup.jpg"><div data-product-variant data-sku="CUP-RED" data-price="12.00" data-option-color="Red"></div>`;
    const record = parseHtmlCandidate(html, source);
    expect(record.variants[0].stock).toBeUndefined();
    expect(record.purchasableCombinations).toEqual([]);
    const incomplete = `${html}<div data-product-variant data-price="13.00"></div>`;
    expect(() => parseHtmlCandidate(incomplete, source)).toThrow();
  });

  it("lists only explicitly in-stock variant options as purchasable", () => {
    const html = fixture
      .replace(
        '"availability":"https://schema.org/InStock"',
        '"availability":"https://schema.org/InStock","additionalProperty":[{"name":"Finish","value":"Felt"}]',
      )
      .replace(
        '"availability":"https://schema.org/OutOfStock"',
        '"availability":"https://schema.org/ComingSoon","additionalProperty":[{"name":"Finish","value":"Oak"}]',
      );
    const record = parseHtmlCandidate(html, source);

    expect(record.variants.map((variant) => variant.stock)).toEqual([true, undefined]);
    expect(record.purchasableCombinations).toEqual([{ Finish: "Felt" }]);
  });

  it.each([
    ["https://schema.org/BackOrder", false],
    ["not in stock", false],
    ["not currently in stock", false],
    ["never in stock", false],
    ["no longer in stock", false],
    ["not limited availability", false],
    ["currently not in stock", false],
    ["hardly in stock", false],
    ["without items in stock", false],
    ["isn't in stock", false],
    ["aren't in stock", false],
    ["won't be in stock", false],
    ["won’t be in stock", false],
    ["cannot be in stock", false],
    ["wasn't in stock", false],
    ["weren't in stock", false],
    ["no inventory is expected to be available in stock", false],
    ["https://schema.org/ComingSoon", undefined],
    ["Usually available within a few weeks", undefined],
    ["https://schema.org/limited-availability", true],
  ])("maps explicit availability %s to tri-state stock", (availability, expectedStock) => {
    const html = fixture.replace("https://schema.org/InStock", availability);
    expect(parseHtmlCandidate(html, source).variants[0].stock).toBe(expectedStock);
  });

  it("uses a separate positive availability occurrence after a negated one", () => {
    const html = fixture.replace(
      "https://schema.org/InStock",
      "Never in stock at warehouse A; limited availability at warehouse B",
    );
    expect(parseHtmlCandidate(html, source).variants[0].stock).toBe(true);
  });

  it.each([
    "Not available online but in stock in stores",
    "Never in stock online however limited availability in stores",
  ])("treats contrast conjunctions as availability clause boundaries: %s", (availability) => {
    const html = fixture.replace("https://schema.org/InStock", availability);

    expect(parseHtmlCandidate(html, source).variants[0].stock).toBe(true);
  });

  it("rejects aggregate offer price ranges", () => {
    const aggregate = fixture.replace(/\"offers\":\[[^\]]+\]/, '"offers":{"@type":"AggregateOffer","lowPrice":"20.00","highPrice":"30.00","priceCurrency":"USD"}');
    expect(() => parseHtmlCandidate(aggregate, source)).toThrow(/AggregateOffer|price range/i);
    const aggregateEntry = fixture.replace('"offers":[{"@type":"Offer"', '"offers":[{"@type":"AggregateOffer","lowPrice":"20.00","highPrice":"30.00","priceCurrency":"USD"},{"@type":"Offer"');
    expect(() => parseHtmlCandidate(aggregateEntry, source)).toThrow(/AggregateOffer|price range/i);
  });
});

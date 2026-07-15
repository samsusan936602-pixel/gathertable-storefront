import { describe, expect, it } from "vitest";
import { auditCandidate } from "../scripts/candidate-catalog/product-audit";
import { candidateAuditSchema } from "../scripts/candidate-catalog/schema";
import type { CandidateRecord } from "../src/types/candidate-catalog";

const base = (overrides: Partial<CandidateRecord["product"]> = {}): CandidateRecord => ({
  product: {
    candidateId: "c-1", sourceProductId: "p-1", sourceUrl: "https://merchant.test/products/item-1",
    sourceMerchant: "Merchant", originalTitle: "Generic Dice Tray", presentationTitle: "Generic Dice Tray",
    sourceSku: "SKU-1", category: "dice-accessories", material: "Wood", packageContents: "Tray",
    ...overrides,
  },
  variants: [{ sku: "SKU-1", price: { amount: "19.99", currency: "USD", capturedAt: "2026-07-13T00:00:00Z" }, options: {}, stock: true }],
  optionValues: {}, purchasableCombinations: [{}], images: [{ sourceUrl: "https://merchant.test/images/item-1.jpg" }],
  audit: { capturedAt: "2026-07-13T00:00:00Z", rightsStatus: "unverified-research-only", reviewStatus: "pending", rejectionReasons: [] },
  provenance: { sourceMerchant: "Merchant", sourceProductUrl: "https://merchant.test/products/item-1", capturedAt: "2026-07-13T00:00:00Z" },
});

const reasons = (candidate: CandidateRecord, existing: CandidateRecord[] = []) => auditCandidate(candidate, existing).rejectionReasons;

describe("auditCandidate", () => {
  it.each([
    ["protected franchise", { originalTitle: "Star Wars Dice Tray" }, "protected-franchise"],
    ["unsafe electronics", { originalTitle: "USB LED Dice Tower" }, "unsafe-electronics"],
    ["subscription language", { originalTitle: "Dice Box monthly subscription" }, "subscription-language"],
  ])("rejects %s", (_, overrides, code) => expect(reasons(base(overrides))).toContain(code));

  it("rejects missing SKU and required specifications", () => {
    const candidate = base({ sourceSku: undefined, material: undefined, packageContents: undefined });
    candidate.variants[0].sku = undefined;
    expect(reasons(candidate)).toEqual(expect.arrayContaining(["missing-sku", "missing-specifications"]));
  });

  it("rejects unavailable products", () => expect(reasons(base({ availabilityText: "Currently sold out" }))).toContain("unavailable"));
  it("rejects products whose availability was not observed", () => {
    const candidate = base();
    candidate.variants[0].stock = undefined;
    expect(reasons(candidate)).toContain("ambiguous-availability");
  });
  it("rejects mixed false and unknown variant availability as ambiguous", () => {
    const candidate = base();
    candidate.variants = [
      { ...candidate.variants[0], stock: false },
      { ...candidate.variants[0], sku: "SKU-2", stock: undefined },
    ];
    expect(reasons(candidate)).toContain("ambiguous-availability");
    expect(reasons(candidate)).not.toContain("unavailable");
  });
  it("rejects nonspecific product availability as ambiguous", () => {
    const candidate = base({ availabilityText: "Availability varies" });
    candidate.variants[0].stock = undefined;
    expect(reasons(candidate)).toContain("ambiguous-availability");
  });
  it("rejects products offered only for preorder regardless of a generic positive stock boolean", () => {
    for (const availabilityText of ["Available for Pre-Order", "PREORDER now", "PreSale"]) {
      const candidate = base({ availabilityText });
      const auditReasons = reasons(candidate);
      expect(auditReasons).toContain("preorder-only");
      expect(auditReasons).not.toEqual(expect.arrayContaining(["ambiguous-availability", "unavailable"]));
    }
    expect(reasons(base({ availabilityText: "Available for Pre-Order" }))).toEqual(["preorder-only"]);
  });
  it("does not reject mixed positive and preorder availability as preorder-only", () => {
    const auditReasons = reasons(base({ availabilityText: "Pre-order; some variants in stock" }));
    expect(auditReasons).not.toEqual(expect.arrayContaining(["preorder-only", "ambiguous-availability", "unavailable"]));
  });
  it.each(["Not in stock", "Not   currently in stock"])("does not treat negated availability '%s' as positive", (availabilityText) => {
    const candidate = base({ availabilityText });
    candidate.variants[0].stock = undefined;
    expect(reasons(candidate)).toContain("unavailable");
  });
  it.each([
    "Never in stock",
    "No longer in stock",
    "Not limited availability",
    "Currently not in stock",
    "Hardly in stock",
    "Without items in stock",
    "Isn't in stock",
    "Aren't in stock",
    "Won't be in stock",
    "Won’t be in stock",
    "Cannot be in stock",
    "Wasn't in stock",
    "Weren't in stock",
    "No inventory is expected to be available in stock",
  ])("classifies locally negated availability '%s' as unavailable", (availabilityText) => {
    const candidate = base({ availabilityText });
    candidate.variants[0].stock = undefined;
    const auditReasons = reasons(candidate);
    expect(auditReasons).toContain("unavailable");
    expect(auditReasons).not.toEqual(expect.arrayContaining(["ambiguous-availability", "preorder-only"]));
  });
  it("accepts separate positive availability after a negated occurrence", () => {
    const candidate = base({ availabilityText: "Never in stock at warehouse A; limited availability at warehouse B" });
    candidate.variants[0].stock = undefined;
    const auditReasons = reasons(candidate);
    expect(auditReasons).not.toEqual(expect.arrayContaining(["ambiguous-availability", "preorder-only", "unavailable"]));
  });
  it.each([
    "Not available online but in stock in stores",
    "Never in stock online yet limited availability in stores",
  ])("accepts positive availability after a contrast conjunction: %s", (availabilityText) => {
    const candidate = base({ availabilityText });
    candidate.variants[0].stock = undefined;
    const auditReasons = reasons(candidate);

    expect(auditReasons).not.toContain("ambiguous-availability");
    expect(auditReasons).not.toContain("preorder-only");
    expect(auditReasons).not.toContain("unavailable");
  });
  it("keeps preorder-only when an in-stock phrase is negated", () => {
    const candidate = base({ availabilityText: "Pre-order; not in stock" });
    candidate.variants[0].stock = undefined;
    expect(reasons(candidate)).toContain("preorder-only");
  });
  it("recognizes genuine mixed positive and negative availability as positive", () => {
    const candidate = base({ availabilityText: "Some variants in stock; others sold out" });
    candidate.variants[0].stock = undefined;
    const auditReasons = reasons(candidate);
    expect(auditReasons).not.toEqual(expect.arrayContaining(["ambiguous-availability", "preorder-only", "unavailable"]));
  });
  it("keeps all-false variants unavailable despite positive product-level text", () => {
    const candidate = base({ availabilityText: "Some variants in stock; others sold out" });
    candidate.variants = [
      { ...candidate.variants[0], stock: false },
      { ...candidate.variants[0], sku: "SKU-2", stock: false },
    ];
    const auditReasons = reasons(candidate);
    expect(auditReasons).toContain("unavailable");
    expect(auditReasons).not.toEqual(expect.arrayContaining(["ambiguous-availability", "preorder-only"]));
  });
  it("accepts explicit positive availability when variant stock is unknown", () => {
    const candidate = base({ availabilityText: "https://schema.org/LimitedAvailability" });
    candidate.variants[0].stock = undefined;
    expect(reasons(candidate)).not.toEqual(expect.arrayContaining(["ambiguous-availability", "unavailable", "preorder-only"]));
  });
  it.each(["BackOrder", "ComingSoon", "Usually available within a few weeks"])("does not treat %s as positive availability", (availabilityText) => {
    const candidate = base({ availabilityText });
    candidate.variants[0].stock = undefined;
    const auditReasons = reasons(candidate);
    if (availabilityText === "BackOrder") expect(auditReasons).toContain("unavailable");
    else expect(auditReasons).toContain("ambiguous-availability");
  });
  it("rejects duplicate source URL and SKU", () => {
    const existing = [base({ sourceUrl: "https://merchant.test/products/other", sourceSku: "OLD" }), base({ sourceSku: "SKU-9" })];
    expect(reasons(base({ sourceUrl: existing[0].product.sourceUrl, sourceSku: "SKU-9" }), existing)).toEqual(expect.arrayContaining(["duplicate-source-url", "duplicate-sku"]));
  });
  it("rejects near duplicate titles", () => expect(reasons(base({ presentationTitle: "Generic Dice Tray - Large" }), [base()])).toContain("near-duplicate-title"));
  it("leaves category balancing to ingestion", () => {
    const existing = Array.from({ length: 30 }, (_, index) => base({
      candidateId: `existing-${index}`,
      sourceProductId: `existing-${index}`,
      sourceSku: `EXISTING-${index}`,
      sourceUrl: `https://merchant.test/existing-${index}`,
      presentationTitle: `Generic Accessory ${index}`,
    }));
    expect(reasons(base(), existing)).not.toContain("category-imbalance");
  });
  it("accepts a generic accessory", () => expect(auditCandidate(base(), []).reviewStatus).toBe("accepted"));
  it.each([
    ["CJK", "木製ダイストレイ"],
    ["Cyrillic", "Деревянный лоток для кубиков"],
    ["non-Latin", "صينية نرد خشبية"],
  ])("rejects clearly non-English %s consumer titles", (_label, title) => {
    const audit = auditCandidate(base({ originalTitle: title, presentationTitle: title }), []);
    expect(audit).toMatchObject({ reviewStatus: "rejected" });
    expect(audit.rejectionReasons).toContain("non-english-consumer-text");
    expect(candidateAuditSchema.safeParse(audit).success).toBe(true);
  });
  it.each([
    ["material", { material: "硬質木材" }],
    ["compatibility", { compatibility: ["Стандартные кубики"] }],
    ["package contents", { packageContents: "صينية وحقيبة" }],
  ])("rejects non-English structured %s values", (_label, overrides) => {
    expect(reasons(base(overrides))).toContain("non-english-consumer-text");
  });
  it("accepts English ASCII facts with brands and numerals", () => {
    const candidate = base({
      originalTitle: "ACME X20 Dice Tray 2.0",
      presentationTitle: "ACME X20 Dice Tray 2.0",
      material: "Series 7 ABS-style wood composite",
      compatibility: ["d20, d12, and standard RPG dice"],
    });
    candidate.provenance.sourceMerchant = "ACME";
    expect(reasons(candidate)).not.toContain("non-english-consumer-text");
    expect(auditCandidate(candidate).reviewStatus).toBe("accepted");
  });
  it.each([
    "Plateau à dés en bois",
    "Bandeja de dados de madera",
    "Wurfelbeutel aus Leder",
  ])("rejects uncertain or foreign Latin-script title: %s", (title) => {
    expect(reasons(base({ originalTitle: title, presentationTitle: title }))).toContain("non-english-consumer-text");
  });
  it("rejects foreign Latin-script structured values", () => {
    expect(reasons(base({ material: "Madera maciza de haya" }))).toContain("non-english-consumer-text");
  });
  it("allows identifier-only option and image facts alongside positive English product evidence", () => {
    const candidate = base({ originalTitle: "ACME X20 Dice Tray", presentationTitle: "ACME X20 Dice Tray", dimensions: { value: "210 x 210 x 32 mm" } });
    candidate.provenance.sourceMerchant = "ACME";
    candidate.variants[0].options = { Model: "X20-BLK" };
    candidate.images[0].alt = "ACME X20";
    expect(reasons(candidate)).not.toContain("non-english-consumer-text");
  });
  it("allows ordinary English material, construction, and color facts", () => {
    const candidate = base({
      description: "A durable organizer designed for tabletop play.",
      material: "Premium polypropylene shell",
      packageContents: "Protective foam insert and cotton pouch",
    });
    candidate.variants[0].options = { Color: "Slate Gray" };
    expect(reasons(candidate)).not.toContain("non-english-consumer-text");
  });
  it.each([
    "Produit dice exceptionnel",
    "Vassoio per dadi in legno",
    "Houten dice bak in zwart",
    "Bandeja dice em madeira",
    "Dice a tray",
  ])("rejects mixed foreign prose even when it contains English/domain words: %s", (title) => {
    expect(reasons(base({ originalTitle: title, presentationTitle: title }))).toContain("non-english-consumer-text");
  });
  it.each([
    { material: "Beech madera" },
    { packageContents: "Dice zakje" },
    { compatibility: ["Standard dados"] },
  ])("rejects a foreign structured value containing one English token", (overrides) => {
    expect(reasons(base(overrides))).toContain("non-english-consumer-text");
  });
  it("allows exact source-merchant brand tokens with reviewed English descriptors", () => {
    const candidate = base({
      originalTitle: "Atelier Nova Handcrafted oak valet",
      presentationTitle: "Atelier Nova Handcrafted oak valet",
      material: "High-density EVA and mahogany",
    });
    candidate.provenance.sourceMerchant = "Atelier Nova";
    expect(reasons(candidate)).not.toContain("non-english-consumer-text");
  });
  it.each([
    "PRODUIT DICE EXCEPTIONNEL",
    "VASSOIO PER DADI IN LEGNO",
  ])("rejects unreviewed uppercase foreign prose: %s", (title) => {
    expect(reasons(base({ originalTitle: title, presentationTitle: title }))).toContain("non-english-consumer-text");
  });
  it.each(["madera2", "abc2"])("rejects an arbitrary token merely because it contains a digit: %s", (material) => {
    expect(reasons(base({ material }))).toContain("non-english-consumer-text");
  });
  it("does not scan identifiers, SKUs, URLs, provenance, merchant, or audit metadata as consumer content", () => {
    const candidate = base({
      candidateId: "usb-123",
      sourceProductId: "subscription-123",
      sourceSku: "MARVEL-123",
      sourceUrl: "https://research-source.test/private-candidate",
      sourceMerchant: "Demo Internal",
    });
    candidate.variants[0].sku = "RIGHTS-123";
    candidate.provenance.sourceMerchant = "Demo Internal";
    candidate.provenance.sourceProductUrl = candidate.product.sourceUrl;
    const auditReasons = reasons(candidate);
    expect(auditReasons).not.toEqual(expect.arrayContaining([
      "protected-franchise", "unsafe-electronics", "subscription-language", "internal-consumer-wording", "non-english-consumer-text",
    ]));
  });
  it.each(["Flagged accessory", "Candidate review", "Research source", "Private internal demo", "Test product provenance rights"])(
    "rejects internal consumer wording: %s",
    (description) => expect(reasons(base({ description }))).toContain("internal-consumer-wording"),
  );
  it.each(["candidate_review", "test_demo", "rights_metadata"])("rejects separator-obscured internal wording: %s", (description) => {
    expect(reasons(base({ description }))).toContain("internal-consumer-wording");
  });
  it.each(["madera_test", "D20-MADERA"])("rejects an unreviewed compound or model suffix: %s", (material) => {
    expect(reasons(base({ material }))).toContain("non-english-consumer-text");
  });
  it.each(["X20-BLK", "d20"])("allows a reviewed compact model token: %s", (model) => {
    const candidate = base();
    candidate.variants[0].options = { Model: model };
    expect(reasons(candidate)).not.toContain("non-english-consumer-text");
  });
  it.each([
    "Modular Dice Tower Base Side",
    "Mini Dice Tower Birdhouse",
    "Modular Dice Tower Gears",
    "Modular Dice Tower Stair",
    "Modular Dice Tower Base Simple",
    "Scrubby Cup",
    "Speedpaint Marker Replacement Tips",
    "Thin Plastic Glue",
    "Speed Palette",
    "Paint Station 50",
    "Most Wanted Brush Set",
    "Hobby Starter Brush Set",
    "Masterclass Drybrush Set",
    "Mega Brush Set",
    "Chipping Brush Set",
    "Standard Card Deck Box with Tray",
    "Minthive 30 Xenoskin Blue",
  ])("accepts a reviewed English title observed in the private admission sample: %s", (title) => {
    expect(reasons(base({ originalTitle: title, presentationTitle: title }))).not.toContain("non-english-consumer-text");
  });
  it.each([
    "Dragon Dice Jail",
    "The Outlands Reversible Dice Tray",
    "The Lost Outpost Reversible Dice Tray",
    "Realm of Mist Reversible Dice Tray",
    "Strongbox - Clear",
    "Fortress - 2-Card Drawers Vertical - Black",
    "Toploaders 35pt (100 count) with 100 Soft Sleeves - Premium Quality Ultra Clear Card Sleeves",
    "Book of Incantations Spell Card Book: Deluxe Tome Edition with 8 Magic Item Cards",
    "Book of Incantations Spell Card Book: Druid Edition",
    "Exo-Tec® Toploading Deck Box 80+",
    "Exo-Tec® Sideloading Deck Box 100+",
    "Large Deck Box 100+ with 150 Sleeves",
    "Character Shrine-RPG Dice and Miniature Traveling Display Case",
    "Grim Throne Resin Dice Tower",
    "Blue Wizard's Tower Dice Tower",
    "Dragons Keep Dice Tower - Black Dragon",
    "Modular Dice Tower - Plinko",
    "Legendary Dice Thrower Necromancer's Fortress",
    "Legendary Dice Thrower King's Castle",
    "Legendary Dice Thrower Athena's Temple",
    "Holiday Dice Tower - Stuck Santa",
    "Classic Dice Tower",
    "(Custom) Custom Battle Foam Medium Foam Tray (BFM)",
    "Pluck Foam Kit for the P.A.C.K. 352 (BFS)",
    "(Gen) 40 Medium 4 Large Troop Foam Tray (BFM)",
    "Paint & Ink Storage Case (Fits 60 Bottles)",
    "Game Master Companion - Midnight Blue",
    "Player Companion - Blood Red",
    "Dice Companion - Iron Grey",
    "Spell Codex - Arcane Purple",
    "Spell Codex - Forest Green",
    "Card Codex Portfolio 160 - Ashen White",
    "Card Codex Zipster Binder - Small - Ashen White",
    "16 Pocket Pages - Non-Glare - Standard Size",
    "Nomad - Black",
  ])("accepts a reviewed English title from the admission-04 final fact set: %s", (title) => {
    expect(reasons(base({ originalTitle: title, presentationTitle: title }))).not.toContain("non-english-consumer-text");
  });
  it.each([
    ["material", { material: "polystone resin" }],
    ["material", { material: "PU leather" }],
    ["dimensions", { dimensions: { value: "H11.5in x W7in x D7in" } }],
    ["dimensions", { dimensions: { value: '4.84" x 3" x 4.72" (123mm x 77mm x 120mm (Open)) ; 4.84" x 3" x 2.36" (123mm x 77mm x 60mm (Closed))' } }],
    ["dimensions", { dimensions: { value: "Inner dimensions: 10 x 22.3 x 30.6 cm (3-9/10 x 8-4/5 x 12 in)." } }],
    ["package contents", { packageContents: "Includes 150 black card sleeves (67mm x 90mm)• Comes with 1 divider for easy organisation• Made from archival-safe, acid-free non-PVC material" }],
    ["package contents", { packageContents: "50 pages with 16 pockets each" }],
    ["package contents", { packageContents: "+1/+1 and -1/-1 tokens included" }],
    ["compatibility", { compatibility: ["Holds 80+ double-sleeved, 100+ single-sleeved, or 200+ unsleeved cards *Card capacities based on standard 63×88mm trading cards with standard sleeve thickness."] }],
    ["compatibility", { compatibility: ["For standard size trading cards measuring 2-1/2\" x 3-1/2\" and 35pt thickness. Interior trading card sleeve measures 2.7\" wide by 3.8\" tall"] }],
    ["compatibility", { compatibility: ["Holds up to 160 cards"] }],
  ])("accepts a reviewed admission-04 structured %s fact", (_label, overrides) => {
    expect(reasons(base(overrides))).not.toContain("non-english-consumer-text");
  });
  it("still rejects the unreviewed source typo token in an option value", () => {
    const candidate = base();
    candidate.optionValues = { Color: ["Black with Red Foll"] };
    candidate.variants[0].options = { Color: "Black with Red Foll" };
    expect(reasons(candidate)).toContain("non-english-consumer-text");
  });
  it("accepts reviewed structured capacity and quantity facts", () => {
    const candidate = base({
      packageContents: "3x brushes",
      compatibility: ["Capacity: Grading Service Card Cases: 30", "Capacity: Card Capacity Unsleeved: 239"],
    });
    expect(reasons(candidate)).not.toContain("non-english-consumer-text");
  });
  it.each([
    '3.14" x 3" x 5.25" (77mm x 80mm x 136mm)',
    '9.86" x 3.16" x 3.14" (250mm x 80mm x 79mm)',
    'Assembled ready to roll 6.77" x 7.36" x 3.38" (172mm x 187mm x 86mm) | Assembled folded for transport 2.75" x 7" x 3.38" (70mm x 178mm x 86mm)',
    'Standalone width 5.54", depth 3.15". Height with Base Simple: 9.59" (253mm)',
  ])("accepts a reviewed structured dimension value observed in the private sample: %s", (value) => {
    expect(reasons(base({ dimensions: { value } }))).not.toContain("non-english-consumer-text");
  });
  it("scans every consumer-bearing option, combination, delivery, availability, and alt value", () => {
    const candidate = base({ delivery: "Private review", availabilityText: "Demo availability" });
    candidate.optionValues = { Finish: ["madera"] };
    candidate.purchasableCombinations = [{ Finish: "madera" }];
    candidate.variants[0].options = { Finish: "madera" };
    candidate.images[0].alt = "Candidate image";
    expect(reasons(candidate)).toEqual(expect.arrayContaining(["internal-consumer-wording", "non-english-consumer-text"]));
  });
  it("does not allow merchant words to whitelist specification prose", () => {
    const candidate = base({ material: "Merchant madera" });
    candidate.provenance.sourceMerchant = "Merchant Madera";
    expect(reasons(candidate)).toContain("non-english-consumer-text");
  });
  it("allows the exact full merchant phrase in a title and image alt only", () => {
    const candidate = base({ originalTitle: "Atelier Nova Handcrafted mahogany tray", presentationTitle: "Atelier Nova Handcrafted mahogany tray" });
    candidate.provenance.sourceMerchant = "Atelier Nova";
    candidate.images[0].alt = "Atelier Nova";
    expect(reasons(candidate)).not.toContain("non-english-consumer-text");
  });
  it("does not mutate candidate facts", () => { const candidate = base(); const before = JSON.stringify(candidate); auditCandidate(candidate, []); expect(JSON.stringify(candidate)).toBe(before); });
  it("scans non-title captured text for protected, electronics, and subscription terms", () => {
    const candidate = base({ description: "Official character accessory", care: "USB powered", compatibility: ["Monthly membership"], packageContents: "Licensed logo" });
    expect(reasons(candidate)).toEqual(expect.arrayContaining(["protected-franchise", "unsafe-electronics", "subscription-language"]));
  });
  it("rejects a SKU found only on an existing variant", () => {
    const existing = base({ sourceSku: "OLD", candidateId: "existing", sourceProductId: "existing", sourceUrl: "https://merchant.test/existing" });
    existing.variants[0].sku = "SKU-1";
    expect(reasons(base(), [existing])).toContain("duplicate-sku");
  });
  it("keeps a prior flagged audit only when there are no deterministic rejection reasons", () => {
    const candidate = base();
    candidate.audit = { ...candidate.audit, reviewStatus: "flagged", rejectionReasons: [] };
    const audit = auditCandidate(candidate, []);

    expect(audit).toMatchObject({ reviewStatus: "flagged", rejectionReasons: [] });
    expect(candidateAuditSchema.safeParse(audit).success).toBe(true);
  });
  it("changes a prior flagged audit to rejected when deterministic rejection reasons exist", () => {
    const candidate = base({ originalTitle: "USB LED Dice Tower" });
    candidate.audit = { ...candidate.audit, reviewStatus: "flagged", rejectionReasons: [] };
    const audit = auditCandidate(candidate, []);

    expect(audit.reviewStatus).toBe("rejected");
    expect(audit.rejectionReasons).toContain("unsafe-electronics");
    expect(candidateAuditSchema.safeParse(audit).success).toBe(true);
  });
  it("preserves a prior rejected audit while merging new reasons", () => {
    const candidate = base({ originalTitle: "USB LED Dice Tower" });
    candidate.audit = { ...candidate.audit, reviewStatus: "rejected", rejectionReasons: ["manual-review"] };
    const rejected = auditCandidate(candidate, []);

    expect(rejected.reviewStatus).toBe("rejected");
    expect(rejected.rejectionReasons).toEqual(expect.arrayContaining(["manual-review", "unsafe-electronics"]));
    expect(candidateAuditSchema.safeParse(rejected).success).toBe(true);
  });
  it("rejects Unicode and artwork protected terms", () => {
    expect(reasons(base({ originalTitle: "Pokémon dice set" }))).toContain("protected-franchise");
    expect(reasons(base({ material: "Cthulhu artwork" }))).toContain("protected-franchise");
  });
});

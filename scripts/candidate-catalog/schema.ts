import { z } from "zod";

const nonEmptyText = z.string().trim().min(1);
const sourceUrl = z.string().url().refine(
  (value) => {
    const protocol = new URL(value).protocol.toLowerCase();
    return protocol === "http:" || protocol === "https:";
  },
  { message: "Source URLs must use HTTP or HTTPS" },
);
const capturedAt = z.iso.datetime({ offset: true });
const currencyCode = z.string().regex(/^[A-Z]{3}$/, "Expected an ISO-style currency code");
const decimalAmount = z.string().regex(/^\d+(?:\.\d{1,2})?$/, "Expected a non-negative decimal amount");
const optionMap = z.record(nonEmptyText, nonEmptyText);

export const rawCandidateProductSchema = z
  .object({
    candidateId: nonEmptyText,
    sourceProductId: nonEmptyText,
    sourceUrl,
    sourceMerchant: nonEmptyText,
    originalTitle: nonEmptyText,
    presentationTitle: nonEmptyText,
    sourceSku: nonEmptyText.optional(),
    category: z.enum([
      "card-game-tools",
      "game-night-accessories",
      "rpg-accessories",
      "miniature-gaming-accessories",
      "dice-accessories",
    ]),
    description: nonEmptyText.optional(),
    material: nonEmptyText.optional(),
    dimensions: z.record(nonEmptyText, nonEmptyText).optional(),
    weight: nonEmptyText.optional(),
    packageContents: nonEmptyText.optional(),
    care: nonEmptyText.optional(),
    delivery: nonEmptyText.optional(),
    compatibility: z.array(nonEmptyText).min(1).optional(),
    availabilityText: nonEmptyText.optional(),
  })
  .strict();

export const rawCandidateVariantSchema = z
  .object({
    sourceVariantId: nonEmptyText.optional(),
    sku: nonEmptyText.optional(),
    price: z
      .object({ amount: decimalAmount, currency: currencyCode, capturedAt })
      .strict(),
    options: optionMap,
    stock: z.boolean().optional(),
  })
  .strict()
  .superRefine((variant, context) => {
    if (!variant.sku && variant.stock !== false) {
      context.addIssue({
        code: "custom",
        message: "A SKU may be absent only when the source explicitly marks the variant unavailable",
        path: ["sku"],
      });
    }
  });

const imageAuditSchema = z
  .object({
    status: z.enum(["pending", "accepted", "flagged", "rejected"]),
    results: z.array(nonEmptyText),
  })
  .strict();

export const candidateImageSchema = z
  .object({
    sourceUrl,
    sourceImageId: nonEmptyText.optional(),
    sourceVariantIds: z.array(nonEmptyText).min(1).optional(),
    localPath: nonEmptyText.optional(),
    alt: nonEmptyText.optional(),
    dimensions: z
      .object({ width: z.number().int().positive(), height: z.number().int().positive() })
      .strict()
      .optional(),
    audit: imageAuditSchema.optional(),
  })
  .strict();

export const candidateAuditSchema = z
  .object({
    capturedAt,
    rightsStatus: z.literal("unverified-research-only"),
    reviewStatus: z.enum(["pending", "accepted", "flagged", "rejected"]),
    rejectionReasons: z.array(nonEmptyText),
  })
  .strict()
  .superRefine((audit, context) => {
    if (audit.reviewStatus === "rejected" && audit.rejectionReasons.length === 0) {
      context.addIssue({
        code: "custom",
        message: "Rejected candidates require at least one rejection reason",
        path: ["rejectionReasons"],
      });
    }
    if (audit.reviewStatus !== "rejected" && audit.rejectionReasons.length > 0) {
      context.addIssue({
        code: "custom",
        message: "Rejection reasons are only valid for rejected candidates",
        path: ["rejectionReasons"],
      });
    }
  });

const provenanceSchema = z
  .object({
    sourceMerchant: nonEmptyText,
    sourceProductUrl: sourceUrl,
    capturedAt,
  })
  .strict();

const optionKey = (options: Record<string, string>) =>
  JSON.stringify(Object.entries(options).sort(([left], [right]) => left.localeCompare(right)));

export const candidateRecordSchema = z
  .object({
    product: rawCandidateProductSchema,
    variants: z.array(rawCandidateVariantSchema).min(1),
    optionValues: z.record(nonEmptyText, z.array(nonEmptyText).min(1)),
    purchasableCombinations: z.array(optionMap),
    images: z.array(candidateImageSchema).min(1),
    audit: candidateAuditSchema,
    provenance: provenanceSchema,
  })
  .strict()
  .superRefine((record, context) => {
    const declaredOptionNames = Object.keys(record.optionValues).sort();
    const combinationKeys = new Set<string>();

    record.purchasableCombinations.forEach((combination, combinationIndex) => {
      const names = Object.keys(combination).sort();
      if (names.join("\0") !== declaredOptionNames.join("\0")) {
        context.addIssue({
          code: "custom",
          message: "Combination option names must exactly match declared option names",
          path: ["purchasableCombinations", combinationIndex],
        });
      }
      for (const [name, value] of Object.entries(combination)) {
        if (!record.optionValues[name]?.includes(value)) {
          context.addIssue({
            code: "custom",
            message: `Combination value is not declared for ${name}`,
            path: ["purchasableCombinations", combinationIndex, name],
          });
        }
      }
      const key = optionKey(combination);
      if (combinationKeys.has(key)) {
        context.addIssue({
          code: "custom",
          message: "Purchasable combinations must be unique",
          path: ["purchasableCombinations", combinationIndex],
        });
      }
      combinationKeys.add(key);
    });

    const variantKeys = new Set<string>();
    record.variants.forEach((variant, variantIndex) => {
      const variantOptionNames = Object.keys(variant.options).sort();
      if (variantOptionNames.join("\0") !== declaredOptionNames.join("\0")) {
        context.addIssue({
          code: "custom",
          message: "Variant option names must exactly match declared option names",
          path: ["variants", variantIndex, "options"],
        });
      }
      for (const [name, value] of Object.entries(variant.options)) {
        if (!record.optionValues[name]?.includes(value)) {
          context.addIssue({
            code: "custom",
            message: `Variant value is not declared for ${name}`,
            path: ["variants", variantIndex, "options", name],
          });
        }
      }
      const key = optionKey(variant.options);
      if (variant.stock === true && !combinationKeys.has(key)) {
        context.addIssue({
          code: "custom",
          message: "Variant is not an exact declared purchasable combination",
          path: ["variants", variantIndex, "options"],
        });
      }
      if (variant.stock === true) variantKeys.add(key);
    });

    record.purchasableCombinations.forEach((combination, combinationIndex) => {
      if (!variantKeys.has(optionKey(combination))) {
        context.addIssue({
          code: "custom",
          message: "Every purchasable combination requires a variant",
          path: ["purchasableCombinations", combinationIndex],
        });
      }
    });

    if (
      record.provenance.sourceMerchant !== record.product.sourceMerchant ||
      record.provenance.sourceProductUrl !== record.product.sourceUrl ||
      record.provenance.capturedAt !== record.audit.capturedAt
    ) {
      context.addIssue({
        code: "custom",
        message: "Provenance must match the source product and audit capture",
        path: ["provenance"],
      });
    }
  });

import type { CandidateAudit, CandidateRecord } from "../../src/types/candidate-catalog";

export const rejectionCodes = [
  "protected-franchise", "unsafe-electronics", "subscription-language", "missing-sku",
  "missing-specifications", "ambiguous-availability", "preorder-only", "unavailable", "duplicate-source-url", "duplicate-sku",
  "near-duplicate-title", "category-imbalance", "no-accepted-images",
  "non-english-consumer-text", "internal-consumer-wording",
] as const;

type ExistingRecord = CandidateRecord | { title: string; sku?: string; category?: string; source?: { url?: string }; sourceUrl?: string; sourceSku?: string };

const protectedPattern = /\b(star\s*wars|pokemon|marvel|dc\s+comics?|disney|nintendo|dungeons\s*&?\s*dragons|d&d|warhammer|magic\s*:\s*the\s*gathering|mtg|lord\s+of\s+the\s+rings|harry\s+potter|game\s+of\s+thrones|cthulhu|eldritch)\b|\b(licensed|official\s+character|character\s+art|logo\s+artwork)\b/i;
const electronicsPattern = /\b(usb|battery|batteries|electronic|electronics|led|laser|powered|rechargeable|bluetooth|wireless)\b/i;
const subscriptionPattern = /\b(subscription|subscribe|recurring|monthly|annual|membership|auto[- ]?renew)\b/i;
const internalConsumerPattern = /\b(test|demo|research|source|candidate|reviews?|reviewed|reviewer|pending|flagged|accepted|rejected|provenance|rights|private|internal)\b/i;
const normalizeAvailability = (value: string): string => value.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
const unavailablePattern = /\b(unavailable|out[\s/_-]*of[\s/_-]*stock|sold[\s/_-]*out|discontinued|back[\s/_-]*order|not[\s/_-]*(?:available|(?:currently[\s/_-]+)?in[\s/_-]*stock))\b/;
const positiveAvailabilityPattern = /\b(in[\s/_-]*stock|limited[\s/_-]*availability)\b/g;
const preorderPattern = /\bpre[\s/_-]*(?:order|sale)\b/;
const availabilityNegators = new Set([
  "not", "never", "no", "without", "hardly", "cannot", "can't", "won't", "isn't", "aren't", "wasn't", "weren't",
  "doesn't", "don't", "didn't", "hasn't", "haven't", "hadn't", "shouldn't", "wouldn't", "couldn't", "unlikely", "rarely",
]);
function availabilityPhraseEvidence(value: string): { positive: boolean; negated: boolean } {
  let positive = false;
  let negated = false;
  const normalized = value.replaceAll("’", "'");
  for (const match of normalized.matchAll(positiveAvailabilityPattern)) {
    const clause = normalized.slice(0, match.index).split(/(?:[;,.:\n!?]|\b(?:but|however|yet)\b)/).at(-1) ?? "";
    const clauseWords = clause.match(/[a-z]+(?:'[a-z]+)?/g) ?? [];
    if (clauseWords.some((word) => availabilityNegators.has(word))) negated = true;
    else positive = true;
  }
  return { positive, negated };
}

type ExistingProduct = { title: string; sku?: string; category?: string; sourceUrl?: string; sourceSku?: string };
function productOf(item: ExistingRecord): ExistingProduct {
  if ("product" in item) {
    return { title: item.product.presentationTitle, sku: item.product.sourceSku, category: item.product.category, sourceUrl: item.product.sourceUrl, sourceSku: item.product.sourceSku };
  }
  return { ...item, sourceUrl: item.sourceUrl ?? item.source?.url };
}

function normalizedTitle(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

type ConsumerValue = { value: string; allowMerchantPhrase?: boolean };

function consumerValues(candidate: CandidateRecord): ConsumerValue[] {
  const values: ConsumerValue[] = [];
  const add = (value: string | undefined, allowMerchantPhrase = false) => {
    if (value) values.push({ value, ...(allowMerchantPhrase ? { allowMerchantPhrase: true } : {}) });
  };
  const addMap = (map: Record<string, string>) => {
    for (const [label, value] of Object.entries(map)) {
      add(label);
      add(value);
    }
  };
  const { product } = candidate;
  add(product.originalTitle, true);
  add(product.presentationTitle, true);
  for (const value of [product.description, product.material, product.weight, product.packageContents, product.care, product.delivery, product.availabilityText]) add(value);
  if (product.dimensions) addMap(product.dimensions);
  product.compatibility?.forEach((value) => add(value));
  for (const [label, optionValues] of Object.entries(candidate.optionValues)) {
    add(label);
    optionValues.forEach((value) => add(value));
  }
  candidate.purchasableCombinations.forEach(addMap);
  candidate.variants.forEach(({ options }) => addMap(options));
  candidate.images.forEach(({ alt }) => add(alt, true));
  return values;
}

const englishConsumerWords = new Set(`accessory accessories acrylic all aluminum aluminium an and army artwork assembled available availability bag bags bamboo base beech birdhouse black blue board boulder box boxes brass broken brush brushes canvas cap card cards care case cases capacity carry ceramic chipping color composite construction contained contents cork cotton cup cups deck density depth designed dice dimension dimensions discontinued display drawer drybrush durable fabric felt fills finish fit fits foam folded folding for four fresh from game games gaming gears generic glass glue grading gray green handcrafted height high hobby holder holders https image in include includes insert iron kit large leather limited lining mahogany maple marker masterclass material medium mega merchant metal mini miniature miniatures minthive model modular most new nylon oak one order organizer org others out outside over pack package paint painter palette paper play plastic player players polyester polypropylene pouch pre premium protective ready red replacement resin resumed roll root rubber sale same schema scrubby series service set shell side silicone simple size slate slot small soft sold solid some speed speedpaint split stair standalone standard star starter station steel stock storage style surface table tabletop thin three throws tips to token tokens tool tools tower transport tray trays two ultimate unavailable unsleeved valet value variants velvet walnut wanted wars white width with wood wooden xenoskin zinc instock outofstock acid arcane archival ashen athena's based battle binder blood bones book bottles bronze brown by capacities castle character classic clear closed codex comes companion count counters custom deluxe divider double dragon dragons drawers druid each easy edition electric exo fire forest fortress free gen glare grey grim holds holiday icon incantations included ink inner interior item jail keep king's legendary life load lost made magic master measures measuring midnight mist necromancer's nomad non ocean of on open or orange organisation outlands outpost pages pewter pink plinko pluck pocket pockets polystone portfolio purple quality ramp realm reversible royal safe santa shame shrine sideloading signature single sleeve sleeved sleeves spell spindown stone strongbox stuck sunrise tall tec temple the thickness throne thrower tome toploaders toploading trading traveling troop ultra up vertical wide wizard's yellow zipster`.split(" "));
const neutralUnitWords = new Set("cm in kg lb lbs mm oz x".split(" "));
const englishContractions = new Set(["aren't", "can't", "couldn't", "didn't", "doesn't", "don't", "hadn't", "hasn't", "haven't", "isn't", "shouldn't", "wasn't", "weren't", "won't", "wouldn't"]);
const reviewedAcronyms = new Set(["ABS", "BFM", "BFS", "EVA", "MDF", "PE", "PET", "PP", "PU", "PVC", "RPG", "TPE"]);
/** Exact reviewed tokens observed in the accepted final fact set: P.A.C.K. initials and structured dimension codes. */
const reviewedFactTokens = new Set(["35pt", "c", "d7in", "h11", "k", "p", "w7in"]);
const reviewedModelPrefixes = new Set(["d", "x"]);
const reviewedModelSuffixes = new Set(["BLK", "BLU", "GRY", "LG", "MD", "RED", "SM", "WHT", "XL"]);
const reviewedArticlePredecessors = new Set(["and", "as", "for", "in", "into", "of", "with"]);

/**
 * Conservative local language gate: non-Latin text and diacritics fail; known foreign
 * markers fail; otherwise multiword consumer prose needs positive English/domain evidence.
 * Single ASCII brand tokens, acronyms, identifiers, numerals, and dimensions are neutral.
 */
function hasNonEnglishText(value: string, merchantPhrase: readonly string[] = []): boolean {
  for (const character of value) {
    if (/\p{L}/u.test(character) && !/\p{Script=Latin}/u.test(character)) return true;
  }
  if (/\p{M}/u.test(value.normalize("NFD"))) return true;
  const expanded = value.replace(/([a-z])([A-Z])/g, "$1 $2");
  let tokens: string[] = expanded.match(/[A-Za-z0-9]+(?:[-_'][A-Za-z0-9]+)*/g) ?? [];
  if (!tokens.length) return false;
  if (merchantPhrase.length) {
    const retained: string[] = [];
    for (let index = 0; index < tokens.length;) {
      const isPhrase = merchantPhrase.every((part, offset) => tokens[index + offset]?.toLowerCase() === part);
      if (isPhrase) index += merchantPhrase.length;
      else retained.push(tokens[index++]);
    }
    tokens = retained;
  }
  const classified = (token: string): boolean => {
    const normalized = token.toLowerCase();
    if (/^\d+(?:\.\d+)?$/.test(token)) return true;
    if (/^\d+x$/i.test(token)) return true;
    if (/^\d+(?:\.\d+)?(?:cm|in|kg|lb|lbs|mm|oz)$/i.test(token)) return true;
    const [modelBase, ...modelSuffixes] = token.split("-");
    const model = modelBase.match(/^([A-Za-z]{1,3})\d{1,5}$/);
    if (model && reviewedModelPrefixes.has(model[1].toLowerCase())
      && modelSuffixes.every((suffix) => /^\d+$/.test(suffix) || reviewedModelSuffixes.has(suffix))) return true;
    if (/[-_]/.test(token) && !token.includes("'")) return token.split(/[-_]/).every(classified);
    return englishConsumerWords.has(normalized)
      || englishContractions.has(normalized)
      || neutralUnitWords.has(normalized)
      || reviewedAcronyms.has(token)
      || reviewedFactTokens.has(normalized);
  };
  return tokens.some((token, index) => {
    if (token.toLowerCase() !== "a") return !classified(token);
    const predecessor = tokens[index - 1]?.toLowerCase();
    return token !== "A" && index !== 0 && !reviewedArticlePredecessors.has(predecessor);
  });
}

/** Returns true only for consumer text accepted by the conservative local English gate. */
export function isReviewedEnglishConsumerText(value: string): boolean {
  return !hasNonEnglishText(value);
}

function hasNonEnglishConsumerText(candidate: CandidateRecord, values: readonly ConsumerValue[]): boolean {
  const merchantPhrase = (candidate.provenance.sourceMerchant.match(/[A-Za-z0-9]+(?:[-_'][A-Za-z0-9]+)*/g) ?? []).map((token) => token.toLowerCase());
  return values.some(({ value, allowMerchantPhrase }) => hasNonEnglishText(value, allowMerchantPhrase ? merchantPhrase : []));
}

/** Deterministically audits a normalized candidate without changing its facts. */
export function auditCandidate(candidate: CandidateRecord, existingCatalog: ExistingRecord[] = []): CandidateAudit {
  const product = candidate.product;
  const reasons: string[] = [];
  const values = consumerValues(candidate);
  const text = values.map(({ value }) => value).join(" ").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (protectedPattern.test(text)) reasons.push("protected-franchise");
  if (electronicsPattern.test(text)) reasons.push("unsafe-electronics");
  if (subscriptionPattern.test(text)) reasons.push("subscription-language");
  if (internalConsumerPattern.test(text.replace(/[_-]+/g, " "))) reasons.push("internal-consumer-wording");
  if (hasNonEnglishConsumerText(candidate, values)) reasons.push("non-english-consumer-text");

  const sku = product.sourceSku ?? candidate.variants.find((variant) => variant.stock !== false)?.sku;
  if (!sku) reasons.push("missing-sku");
  const specificationCount = [product.material, product.dimensions, product.weight, product.packageContents, product.compatibility].filter(Boolean).length;
  if (specificationCount === 0) reasons.push("missing-specifications");
  const availabilityText = normalizeAvailability(product.availabilityText ?? "");
  const availabilityEvidence = availabilityPhraseEvidence(availabilityText);
  const hasPositiveAvailabilityText = availabilityEvidence.positive;
  const hasPositiveAvailabilitySignal = candidate.variants.some((variant) => variant.stock === true) || hasPositiveAvailabilityText;
  const explicitlyUnavailable = (availabilityEvidence.negated || unavailablePattern.test(availabilityText)) && !hasPositiveAvailabilityText;
  const allVariantsUnavailable = candidate.variants.every((variant) => variant.stock === false);
  const preorderOnly = preorderPattern.test(availabilityText) && !hasPositiveAvailabilityText;
  if (!hasPositiveAvailabilitySignal && !allVariantsUnavailable && !explicitlyUnavailable && !preorderOnly) reasons.push("ambiguous-availability");
  if (preorderOnly) reasons.push("preorder-only");
  if (explicitlyUnavailable || allVariantsUnavailable) reasons.push("unavailable");

  const existingProducts = existingCatalog.map(productOf);
  const sourceUrl = product.sourceUrl.replace(/\/$/, "");
  if (existingProducts.some((item) => (item.sourceUrl ?? "").replace(/\/$/, "") === sourceUrl)) reasons.push("duplicate-source-url");
  const existingSkus = existingCatalog.flatMap((item) => {
    if ("product" in item) return [item.product.sourceSku, ...item.variants.map((variant) => variant.sku)];
    return [item.sku, item.sourceSku];
  }).filter((value): value is string => Boolean(value));
  if (sku && existingSkus.includes(sku)) reasons.push("duplicate-sku");
  const title = normalizedTitle(product.presentationTitle);
  if (existingProducts.some((item) => {
    const other = normalizedTitle(item.title);
    return other && (other === title || other.includes(title) || title.includes(other));
  })) reasons.push("near-duplicate-title");

  const uniqueReasons = [...new Set(reasons)];
  const priorReasons = candidate.audit.rejectionReasons;
  const mergedReasons = [...new Set([...priorReasons, ...uniqueReasons])];
  const reviewStatus = candidate.audit.reviewStatus === "rejected" || uniqueReasons.length ? "rejected" : candidate.audit.reviewStatus === "flagged" ? "flagged" : "accepted";
  return {
    capturedAt: candidate.audit.capturedAt,
    rightsStatus: "unverified-research-only",
    reviewStatus,
    rejectionReasons: mergedReasons,
  };
}

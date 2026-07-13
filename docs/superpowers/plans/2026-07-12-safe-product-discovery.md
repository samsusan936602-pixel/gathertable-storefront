# Safe Product Discovery Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prevent raw scraped catalog content from reaching browser output and add URL-backed filtering, sorting, and predictive search to the existing Shop experience.

**Architecture:** Preserve `src/data/products.json` as the raw archive, then construct an explicit consumer-safe catalog before any data crosses into client components. Put URL parsing, filtering, sorting, and prediction in a pure `product-discovery` module; keep `ShopBrowser` responsible only for URL coordination and rendering.

**Tech Stack:** Next.js 16 static export, React 19, TypeScript, Vitest, Testing Library, Playwright CLI.

**Git constraint:** Do not stage or commit any file until the user confirms the exact commit scope. The checkpoint steps below report changed files instead of committing.

---

## File Map

- Modify `src/types/catalog.ts`: add a consumer-safe product type that cannot contain source metadata.
- Modify `src/lib/catalog.ts`: expose reusable protected-term scanning and consumer string sanitization.
- Modify `src/lib/products.ts`: build consumer products field by field and validate unique IDs/slugs.
- Create `src/lib/product-discovery.ts`: own pure Shop state and discovery functions.
- Modify `src/components/shop-browser.tsx`: synchronize controls with URL state and render predictions.
- Modify `src/app/globals.css`: style predictions using existing tokens and responsive rules.
- Create `scripts/check-consumer-output.ts`: scan exported HTML and JavaScript.
- Modify `package.json`: add `check:consumer-output` and run it after `next build`.
- Create `tests/consumer-catalog.test.ts`: verify the safe serialization boundary.
- Create `tests/product-discovery.test.ts`: verify filtering, sorting, prediction, and URL state.
- Create `tests/shop-browser.test.tsx`: verify component behavior and router calls.

### Task 1: Define And Enforce The Consumer Catalog Boundary

**Files:**
- Modify: `src/types/catalog.ts`
- Modify: `src/lib/catalog.ts`
- Modify: `src/lib/products.ts`
- Create: `tests/consumer-catalog.test.ts`

- [ ] **Step 1: Write the failing consumer-boundary tests**

```ts
import { describe, expect, it } from "vitest";
import { products } from "@/lib/products";
import { containsProtectedTerm } from "@/lib/catalog";

describe("consumer catalog", () => {
  it("does not expose source metadata", () => {
    const serialized = JSON.stringify(products);
    expect(serialized).not.toContain("temporary-source");
    expect(serialized).not.toContain("dicegamedepot.com");
    expect(serialized).not.toContain("darkwoodgaming.com");
  });

  it("contains no protected terms in consumer strings", () => {
    expect(containsProtectedTerm(JSON.stringify(products))).toBe(false);
  });

  it("has unique product IDs and slugs", () => {
    expect(new Set(products.map((product) => product.id)).size).toBe(products.length);
    expect(new Set(products.map((product) => product.slug)).size).toBe(products.length);
  });
});
```

- [ ] **Step 2: Run the test and verify RED**

Run: `npm test -- tests/consumer-catalog.test.ts`

Expected: FAIL because `containsProtectedTerm` does not exist and `products` still serializes `source.status`.

- [ ] **Step 3: Add the safe type and scanner**

Add to `src/types/catalog.ts`:

```ts
export type ConsumerProduct = Omit<Product, "source">;
```

Refactor `src/lib/catalog.ts` so the protected patterns remain the single source of truth:

```ts
export function containsProtectedTerm(value: string) {
  return protectedTerms.some(([pattern]) => {
    pattern.lastIndex = 0;
    return pattern.test(value);
  });
}

export function sanitizeConsumerText(value: string) {
  return genericizeTitle(value).replace(/&(?:amp|nbsp);/gi, " ").replace(/\s{2,}/g, " ").trim();
}
```

- [ ] **Step 4: Construct catalog records field by field**

Change `products` to `ConsumerProduct[]` in `src/lib/products.ts`. Do not spread raw products. Build each record explicitly:

```ts
export const products: ConsumerProduct[] = (rawProducts as Product[]).map((raw, index) => {
  const title = sanitizeConsumerText(raw.title);
  return {
    id: raw.id,
    slug: slugify(title),
    sku: sanitizeConsumerText(raw.sku),
    title,
    description: sanitizeConsumerText(raw.description),
    category: presentationCategory(raw, index),
    price: Math.min(12999, Math.max(1299, raw.price || 2499)),
    compareAtPrice: raw.compareAtPrice,
    images: raw.images.length ? raw.images.map(sanitizeImagePath) : [fallback],
    materials: sanitizedMaterials(raw),
    colors: sanitizedColors(raw),
    specs: sanitizedSpecs(raw),
    variants: sanitizedVariants(raw),
    featured: raw.featured,
    badge: index < 4 ? "Best seller" : index % 9 === 0 ? "New" : undefined,
  };
});
```

Keep helpers local and focused. Each helper must create a new array/object and sanitize every consumer-facing string. Add a module initialization check that throws a descriptive error when IDs or slugs are duplicated.

- [ ] **Step 5: Run focused and full tests**

Run: `npm test -- tests/consumer-catalog.test.ts tests/catalog.test.ts`

Expected: PASS with 5 tests and no warnings.

Run: `npm test`

Expected: all test files pass.

- [ ] **Step 6: Record the checkpoint without staging**

Run: `git status --short`

Expected: the original untracked project remains intact and the new test/spec/plan files are visible; do not run `git add` or `git commit`.

### Task 2: Implement Pure Product Discovery And URL State

**Files:**
- Create: `src/lib/product-discovery.ts`
- Create: `tests/product-discovery.test.ts`

- [ ] **Step 1: Write failing discovery tests**

Use small `ConsumerProduct` fixtures and cover one behavior per test:

```ts
import { describe, expect, it } from "vitest";
import {
  discoverProducts,
  parseShopState,
  predictProducts,
  serializeShopState,
} from "@/lib/product-discovery";

describe("product discovery", () => {
  it("falls back for unsupported URL values", () => {
    expect(parseShopState(new URLSearchParams("category=unknown&sort=random"))).toEqual({
      category: "all", query: "", sort: "featured",
    });
  });

  it("serializes only non-default state in stable order", () => {
    expect(serializeShopState({ category: "game-night", query: " token ", sort: "low" }))
      .toBe("category=game-night&query=token&sort=low");
  });

  it("matches normalized query across title and descriptive fields", () => {
    expect(discoverProducts(fixtures, { category: "all", query: " BLUE tray ", sort: "featured" })
      .map((product) => product.id)).toEqual(["tray-blue"]);
  });

  it("filters by category before sorting low to high", () => {
    expect(discoverProducts(fixtures, { category: "game-night", query: "", sort: "low" })
      .map((product) => product.price)).toEqual([1299, 2499]);
  });

  it("returns at most five predictions in discovered order", () => {
    expect(predictProducts(fixtures, "tray", 5)).toHaveLength(5);
  });
});
```

- [ ] **Step 2: Run the test and verify RED**

Run: `npm test -- tests/product-discovery.test.ts`

Expected: FAIL because `src/lib/product-discovery.ts` does not exist.

- [ ] **Step 3: Implement the minimal pure module**

Create explicit state types and functions:

```ts
export type ShopCategory = CategorySlug | "all";
export type ShopSort = "featured" | "low" | "high";
export type ShopState = { category: ShopCategory; query: string; sort: ShopSort };

export function normalizeQuery(value: string) {
  return value.trim().toLocaleLowerCase("en-US").replace(/\s+/g, " ");
}

export function discoverProducts(products: ConsumerProduct[], state: ShopState) {
  const terms = normalizeQuery(state.query).split(" ").filter(Boolean);
  const filtered = products.filter((product) => {
    if (state.category !== "all" && product.category !== state.category) return false;
    const haystack = searchableText(product);
    return terms.every((term) => haystack.includes(term));
  });
  if (state.sort === "low") return [...filtered].sort((a, b) => a.price - b.price);
  if (state.sort === "high") return [...filtered].sort((a, b) => b.price - a.price);
  return filtered;
}
```

`parseShopState` must whitelist known categories and sorts. `serializeShopState` must build a fresh `URLSearchParams` in category/query/sort order. `predictProducts` must return `[]` for an empty query and otherwise call `discoverProducts` with `category: "all"`, `sort: "featured"`, then slice to the requested limit.

- [ ] **Step 4: Run the focused test and refactor while green**

Run: `npm test -- tests/product-discovery.test.ts`

Expected: all discovery tests pass.

Extract only duplicated state validation or searchable-text assembly. Do not add fuzzy matching, ranking weights, or new dependencies.

- [ ] **Step 5: Run all unit tests**

Run: `npm test`

Expected: all tests pass.

### Task 3: Synchronize Shop UI With URL State

**Files:**
- Modify: `src/components/shop-browser.tsx`
- Create: `tests/shop-browser.test.tsx`

- [ ] **Step 1: Write failing component tests**

Mock only Next navigation boundaries and use real discovery code:

```ts
const replace = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => "/shop/",
  useRouter: () => ({ replace }),
  useSearchParams: () => new URLSearchParams("category=game-night&query=token&sort=low"),
}));

it("restores controls from URL state", () => {
  render(<ShopBrowser products={fixtures} />);
  expect(screen.getByRole("textbox", { name: /search/i })).toHaveValue("token");
  expect(screen.getByRole("combobox", { name: /sort products/i })).toHaveValue("low");
  expect(screen.getByRole("button", { name: /game night/i })).toHaveClass("active");
});

it("writes canonical query state without scrolling", async () => {
  render(<ShopBrowser products={fixtures} />);
  await userEvent.clear(screen.getByRole("textbox", { name: /search/i }));
  await userEvent.type(screen.getByRole("textbox", { name: /search/i }), "tray");
  expect(replace).toHaveBeenLastCalledWith(
    "/shop/?category=game-night&query=tray&sort=low",
    { scroll: false },
  );
});
```

Add separate tests for category and sort updates. Reset the router spy before each test.

- [ ] **Step 2: Run the test and verify RED**

Run: `npm test -- tests/shop-browser.test.tsx`

Expected: FAIL because the current component keeps independent local state and does not call `router.replace`.

- [ ] **Step 3: Refactor `ShopBrowser` around parsed URL state**

Use `usePathname`, `useRouter`, and `useSearchParams`. Derive `state` from `parseShopState(searchParams)` rather than duplicating category/query/sort state. Add one update helper:

```ts
function updateState(patch: Partial<ShopState>) {
  const queryString = serializeShopState({ ...state, ...patch });
  router.replace(queryString ? `${pathname}?${queryString}` : pathname, { scroll: false });
}
```

Bind controls to `state.category`, `state.query`, and `state.sort`. Keep only `filtersOpen` and prediction focus state as local UI state.

- [ ] **Step 4: Run focused tests**

Run: `npm test -- tests/shop-browser.test.tsx`

Expected: URL restoration and update tests pass.

- [ ] **Step 5: Run all tests and lint**

Run: `npm test && npm run lint`

Expected: both commands exit 0.

### Task 4: Add Accessible Predictive Results Without Redesigning Shop

**Files:**
- Modify: `src/components/shop-browser.tsx`
- Modify: `src/app/globals.css`
- Modify: `tests/shop-browser.test.tsx`

- [ ] **Step 1: Add failing predictive UI tests**

```ts
it("shows up to five linked predictions for a non-empty query", async () => {
  render(<ShopBrowser products={fixtures} />);
  const search = screen.getByRole("textbox", { name: /search/i });
  await userEvent.clear(search);
  await userEvent.type(search, "tray");
  const list = screen.getByRole("list", { name: /search suggestions/i });
  expect(within(list).getAllByRole("link")).toHaveLength(5);
  expect(within(list).getAllByRole("link")[0]).toHaveAttribute("href", "/product/tray-one/");
});

it("hides predictions when the query is cleared", async () => {
  render(<ShopBrowser products={fixtures} />);
  const search = screen.getByRole("textbox", { name: /search/i });
  await userEvent.clear(search);
  expect(screen.queryByRole("list", { name: /search suggestions/i })).not.toBeInTheDocument();
});
```

- [ ] **Step 2: Run the test and verify RED**

Run: `npm test -- tests/shop-browser.test.tsx`

Expected: FAIL because no suggestions list exists.

- [ ] **Step 3: Render semantic predictive results**

Wrap the existing search field in `.predictive-search`. While focused and the normalized query is non-empty, render:

```tsx
<div className="prediction-panel" aria-live="polite">
  <p>{predictions.length} suggestions</p>
  {predictions.length ? (
    <ul aria-label="Search suggestions">
      {predictions.map((product) => (
        <li key={product.id}>
          <Link href={`/product/${product.slug}/`}>
            <Image src={product.images[0]} alt="" width={56} height={56} />
            <span><strong>{product.title}</strong><small>{categoryName(product.category)}</small></span>
            <b>{formatMoney(product.price)}</b>
          </Link>
        </li>
      ))}
    </ul>
  ) : <p>No matching accessories.</p>}
</div>
```

Use focus-within or a blur boundary that does not close the panel before a result link can be activated. Add an explicit accessible label to the search input.

- [ ] **Step 4: Add token-based responsive styles**

Add focused selectors only:

```css
.predictive-search{position:relative;flex:1}
.predictive-search>label{margin:0}
.prediction-panel{position:absolute;top:calc(100% + 8px);left:0;right:0;z-index:30;background:var(--paper);border:1px solid var(--line);box-shadow:0 18px 48px rgba(7,18,16,.18);padding:10px}
.prediction-panel>p{margin:4px 8px;color:var(--muted);font-size:11px}
.prediction-panel ul{list-style:none;padding:0;margin:0}
.prediction-panel a{display:grid;grid-template-columns:56px 1fr auto;gap:12px;align-items:center;padding:8px}
.prediction-panel a:hover,.prediction-panel a:focus-visible{background:var(--cream);outline:2px solid var(--clay);outline-offset:-2px}
.prediction-panel img{background:var(--cream)}
.prediction-panel strong,.prediction-panel small{display:block}
.prediction-panel small{color:var(--muted)}
```

At `max-width: 640px`, make the panel viewport-safe and keep title wrapping from pushing the price off-screen.

- [ ] **Step 5: Run component tests, full tests, and lint**

Run: `npm test -- tests/shop-browser.test.tsx`

Expected: predictive UI tests pass.

Run: `npm test && npm run lint`

Expected: both commands exit 0.

### Task 5: Add Static Consumer Output Enforcement

**Files:**
- Create: `scripts/check-consumer-output.ts`
- Modify: `package.json`
- Create: `tests/consumer-output.test.ts`

- [ ] **Step 1: Write a failing scanner test**

Export the scanner as `scanConsumerOutput(root)` and test a temporary fixture directory:

```ts
it("reports protected terms and source markers in HTML and JavaScript", async () => {
  await writeFile(join(root, "bad.js"), "temporary-source Magic: The Gathering");
  await expect(scanConsumerOutput(root)).resolves.toEqual([
    expect.objectContaining({ file: expect.stringContaining("bad.js"), match: "temporary-source" }),
    expect.objectContaining({ file: expect.stringContaining("bad.js"), match: "Magic: The Gathering" }),
  ]);
});
```

Also verify that image files and unrelated text do not produce matches.

- [ ] **Step 2: Run the test and verify RED**

Run: `npm test -- tests/consumer-output.test.ts`

Expected: FAIL because the scanner module does not exist.

- [ ] **Step 3: Implement the scanner**

Walk only `.html` and `.js` files beneath the supplied output root. Detect protected terms plus `temporary-source`, `dicegamedepot.com`, and `darkwoodgaming.com`. Return deterministic findings sorted by file and match. In CLI mode, print each finding and set exit code 1; otherwise print `Consumer output scan passed.`.

- [ ] **Step 4: Wire the scan after the normal static build**

Update scripts:

```json
{
  "build": "next build && npm run check:consumer-output",
  "check:consumer-output": "tsx scripts/check-consumer-output.ts out"
}
```

Do not change `build:production`; it must continue to run launch readiness before `next build`.

- [ ] **Step 5: Run RED against the current output before rebuilding**

Run: `npm run check:consumer-output`

Expected: FAIL on the pre-change `out` bundle containing raw source content. This proves the scanner detects the observed regression.

- [ ] **Step 6: Build and verify GREEN**

Run: `npm run build`

Expected: Next exports 66 pages and the consumer output scan passes with zero findings.

Run: `rg -n -i "temporary-source|dicegamedepot\.com|darkwoodgaming\.com|pokemon|pokémon|dungeons|magic: the gathering|warhammer" out --glob '*.html' --glob '*.js'`

Expected: no output and exit code 1 from `rg` because no match exists.

### Task 6: Full Verification And Browser Audit

**Files:**
- No production changes expected.
- Save evidence under ignored `output/playwright/safe-product-discovery-2026-07-12/`.

- [ ] **Step 1: Run the complete automated baseline**

Run: `npm test`

Expected: all unit and component tests pass.

Run: `npm run lint`

Expected: exit 0 with no ESLint errors.

Run: `npm run build`

Expected: 66 static pages and a passing consumer-output scan.

- [ ] **Step 2: Confirm the launch blocker remains intact**

Run: `npm run build:production`

Expected: exit 1 with company placeholders reported in `src/lib/policies.ts` and `src/app/contact/page.tsx`.

- [ ] **Step 3: Verify desktop behavior at 1440x1024**

Open `/shop/?category=game-night&query=token&sort=low` in the approved Playwright browser. Capture a DOM snapshot before interaction. Confirm controls reflect the URL, predictions show no more than five items, selecting a prediction reaches the correct product, clearing the query updates the URL, and browser back restores state. Save accepted screenshots after inspecting them.

- [ ] **Step 4: Verify tablet behavior at 768x1024**

Confirm the filter drawer opens and closes, predictions remain within the viewport, all interactive content is reachable by keyboard, and the two-column product grid remains aligned. Save and inspect the screenshot.

- [ ] **Step 5: Verify mobile behavior at 390x844**

Confirm the filter drawer, predictive panel, URL restoration, result navigation, and clear-query path. Accept the Cookie choice before capturing so it does not obscure the audited subsystem. Save and inspect the screenshot.

- [ ] **Step 6: Audit exact scope and report Git state**

Run: `git status --short`

List only files created or modified for this subsystem. Do not stage or commit. Ask the user to confirm that exact commit scope before any Git write operation.

## Plan Self-Review

- Every design requirement is mapped to Tasks 1-6.
- Each behavior change begins with a failing test and an explicit RED command.
- The original raw product archive and source records remain untouched.
- The plan does not add catalog scraping, backend APIs, variants, wishlist, recently viewed, metadata, structured data, or checkout fixes.
- The build scan covers only browser-delivered HTML and JavaScript.
- Production placeholder enforcement remains intentionally failing.

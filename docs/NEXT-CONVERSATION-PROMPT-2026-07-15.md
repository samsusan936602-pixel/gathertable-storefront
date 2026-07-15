# New conversation prompt

Work in `D:\codex-project\web9`.

Read `docs/HANDOFF-2026-07-15.md` completely before doing anything else. Then inspect the actual current files, Git status (tracked, untracked, and ignored private candidate data separately), current branch, latest commit, active listeners/processes, and the rendered storefront. Treat the handoff as context, not as a substitute for checking current state.

Preserve every existing uncommitted change. Do not run `git reset`, `git checkout`, `git clean`, or discard/rewrite unrelated files. Do not stage or commit until you show me the exact proposed file scope and I explicitly approve it.

The private review run `2026-07-15-admission-04` is complete: 58/58 images passed; after mapping and combining with the existing public catalog, every public category reaches 20 products. Read these private reports before proposing promotion:

- `.candidate-catalog/runs/2026-07-15-admission-04/final-public-import-review.md`
- `.candidate-catalog/runs/2026-07-15-admission-04/final-public-import-review.json`
- `.candidate-catalog/runs/2026-07-15-admission-04/language-review.md`
- `.candidate-catalog/runs/2026-07-15-admission-04/final-audit.md`

Do not promote anything yet. First report whether the current worktree and verification evidence still match. The conservative English gate still needs a minimal reviewed-vocabulary update; preserve all non-Latin, diacritic, protected-franchise, electronics, subscription, availability, duplicate, and internal-wording safeguards.

If I approve final public promotion, use only this exact file scope:

- `src/data/products.json`
- `src/data/public-products.json`
- `docs/catalog-review/public-catalog-audit.json`
- `scripts/candidate-catalog/product-audit.ts`
- `tests/candidate-product-audit.test.ts`
- the exact 58 image filenames listed in `final-public-import-review.md` under `public/images/products/`

Do not change checkout, merchant configuration, payment, shipping, returns, policy, or Product Design option 3. Keep `checkoutAvailable` and `conventionalPaymentAvailable` false. Preserve the immediate production rejection of `PRIVATE_CANDIDATE_PREVIEW=1` before private records are read.

After approved promotion, run the focused tests and full `npm run verify`, inspect the rendered storefront on port 3047 at desktop and mobile sizes, confirm public English-only output and no internal wording, then show the exact final diff. Wait for separate explicit approval before staging or committing.

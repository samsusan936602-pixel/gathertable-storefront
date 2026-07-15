# Prompt for the next Codex conversation

Copy the text below into a completely new conversation:

```text
Work in D:\codex-project\web9.

Read docs/HANDOFF-2026-07-14.md completely before doing anything else. Then inspect the current files, Git status, current branch and latest commit, active listeners/processes, and the actual rendered storefront. Treat the handoff as context, not as a substitute for checking current state.

Preserve every existing uncommitted change. Do not run git reset, git checkout, git clean, or discard/rewrite unrelated files. Do not stage or commit anything until you show me the exact proposed file scope and I explicitly approve it.

Storefront rules:
- All public storefront content must remain English only.
- Never expose internal wording such as test, demo, research, source, candidate-review states, provenance, or rights metadata on public pages.
- Do not invent product prices, SKUs, variants, specifications, inventory, availability, merchant facts, payment capability, shipping, returns, or policy details.
- Private candidate catalog data and images must remain excluded from production and public output unless I explicitly approve promotion after rights and content review.
- Never copy private candidate images into public product assets.
- Preserve the production safeguard that immediately rejects PRIVATE_CANDIDATE_PREVIEW=1 before private records are read.
- Keep checkoutAvailable and conventionalPaymentAvailable false until real payment and fulfillment capability is supplied and verified.

The selected Product Design option 3 for product cards has already been implemented and passed design QA. Preserve the existing public images, equal image stages, aligned information regions, desktop two-line titles, mobile three-line titles, and bottom-aligned price/action controls unless I explicitly request another design change.

First report, without making changes:
1. Current Git status, separating tracked changes, untracked implementation files, and ignored private candidate data.
2. Current branch and latest commit.
3. Whether the documented preview on port 3047 is still running and whether the homepage/product grid renders correctly.
4. Whether the latest verification evidence still matches the worktree; run only the read-only checks needed to establish this, and explain if a full npm run verify is required.
5. The most important next action and its exact proposed file scope.

After that report, wait for my direction before any material change. If I ask to continue launch preparation, prioritize collecting verified merchant configuration. Do not fill missing business, payment, shipping, or returns values with assumptions. If I ask to prepare Git history, propose logical staging groups with exact files and wait for explicit approval before staging or committing.
```

# 阿里云部署与 Stripe 可用性验证实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 将商店部署到阿里云并以线上证据决定保留或移除 Stripe。

**Architecture:** 保留现有 Next.js 应用、Prisma 数据库、systemd 和 Nginx 结构；先部署当前支付版本，再以 API 与浏览器验证结果决定是否执行 Stripe 移除分支。

**Tech Stack:** Next.js 16, TypeScript, Prisma/SQLite, Node.js, systemd, Nginx, Stripe Checkout Embedded。

---

### Task 1: 本地质量门禁

**Files:** none

- [ ] Run `npm run typecheck`.
- [ ] Run `npm test -- --run` and record the exit code.
- [ ] Run `npm run build:production` and confirm exit code 0.

### Task 2: 阿里云运行时准备

**Files:** none (remote host)

- [ ] SSH with `web.pem` to `root@47.252.86.84`.
- [ ] Inspect OS, Node.js, npm, Nginx, systemd and existing `/root/elvorace` contents.
- [ ] Install only missing runtime packages; preserve existing unrelated services.

### Task 3: 上传与配置

**Files:** remote `/root/elvorace`

- [ ] Create a deployment archive excluding `.env`, `.git`, `node_modules`, `.next`, test artifacts and local databases.
- [ ] Upload via `scp`, extract into a versioned staging directory, then sync into `/root/elvorace`.
- [ ] Write remote `.env` from the user-provided production configuration without echoing secrets.
- [ ] Run `npm ci` (or `npm install` if lockfile compatibility requires it) and `npx prisma db push`.

### Task 4: Service and proxy

**Files:** remote `/etc/systemd/system/elvorace.service`, `/etc/nginx/conf.d/elvorace.conf`

- [ ] Configure systemd to run `npm run start -- --hostname 127.0.0.1` from `/root/elvorace`.
- [ ] Configure Nginx for the instance domain/IP and proxy to `127.0.0.1:3000`.
- [ ] Run `nginx -t`, restart service, and verify local HTTP response.

### Task 5: Stripe online verification

**Files:** none

- [ ] Check public HTTP status for `/`, `/shop/`, a product page and `/checkout/`.
- [ ] POST a server-catalog cart to `/api/checkout/` and require HTTP 201 plus a `cs_live_` client secret.
- [ ] Use Playwright CLI to verify guest add-to-cart and Stripe iframe loading.
- [ ] If all checks pass, retain Stripe and report that no real charge was made.

### Task 6: Failure branch (only if Stripe verification fails)

**Files:** Stripe API route, Stripe server adapter, checkout component, `package.json`, lockfile, env example, tests

- [ ] Add a failing regression test asserting checkout is unavailable without Stripe.
- [ ] Remove Stripe imports, dependencies, env entries, and live secrets.
- [ ] Change checkout UI to preserve cart but show “Payment options coming soon”.
- [ ] Run the targeted test, full typecheck, full test suite and production build.
- [ ] Redeploy and verify the unavailable checkout response.

### Task 7: Final evidence

**Files:** none

- [ ] Run fresh service, Nginx, local curl and public browser checks.
- [ ] Confirm no secret values appear in logs or tracked files.
- [ ] Report the exact Stripe decision and any remaining user action (for example, DNS or real-payment authorization).

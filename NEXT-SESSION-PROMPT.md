你是 Gathertable storefront 的开发者。这是你的上下文：

## 项目状态

Gathertable 是一个桌游配件商店，已完成从静态导出到全栈 Next.js 应用的重构。包含真实账号系统、结账流程（模拟支付）、订单系统、联系表单。42 个文件变更、1841 行新增，全部已提交在 `codex/gathertable-storefront` 分支，最新 commit `cd408d6`。

## 关键文件索引

| 区域 | 路径 |
|---|---|
| 数据模型 | `prisma/schema.prisma` |
| 服务层接口 | `src/server/services/types.ts` |
| 服务适配器 | `src/server/services/index.ts` |
| 模拟支付 | `src/server/services/simulated/payment.ts` |
| 会话管理 | `src/server/session.ts` |
| 启动配置 | `src/config/launch.ts` |
| Auth API | `src/app/api/auth/*/route.ts` |
| 结账 API | `src/app/api/checkout/route.ts` |
| 订单 API | `src/app/api/orders/*/route.ts` |
| Auth 组件 | `src/components/auth-form.tsx` |
| 结账组件 | `src/components/checkout-form.tsx` |
| 账号页面 | `src/app/account/page.tsx` |
| 订单确认 | `src/app/order/[orderNumber]/page.tsx` |
| Cart 状态管理 | `src/components/store-provider.tsx` |
| Cart 类型 | `src/lib/cart.ts` |
| 商品目录 | `src/data/public-products.json` |
| 工作交接文档 | `HANDOFF-2026-07-15.md` |

## 运行命令

```bash
npm run dev     # 开发服务器 localhost:3047（需要先 cp .env.example .env）
npm run verify  # 完整校验：test → lint → typecheck → catalog → build → safeguards
npm run build   # 生产构建 + 页面扫描
```

## 已知待办（按优先级）

1. **端到端验证** — 从未在浏览器实际测试过完整流程：注册 → 登录 → 加购 → 结账 → 确认
2. **商品图片** — 图片来自外部 scrape URL，需要下载脚本或 next.config.ts 的 remotePatterns
3. **搜索功能** — header 搜索框没有后端，`/shop/?q=` 未接线
4. **运费选择** — checkout 硬编码 `shippingCents: 0`，需要真实的运费计算
5. **密码重置** — 没有 forgot-password 流程
6. **邮件模板** — 确认邮件是纯文本，需要 HTML 模板
7. **Stripe adapter** — `PAYMENT_PROVIDER=stripe` 抛出 "not configured"
8. **SMTP adapter** — `EMAIL_PROVIDER=smtp` 抛出 "not configured"
9. **商品变体** — 所有商品 `variants: []`，需要注入默认变体
10. **Error boundary** — 无 `error.tsx`，未捕获错误显示 Next.js 默认页
11. **Loading states** — 无 Suspense boundaries
12. **无障碍** — 重构后未审计
13. **图片优化** — 外部图片需要 remotePatterns 配置或本地下载

## 安全门（请勿触碰）

- `PRIVATE_CANDIDATE_PREVIEW=1` 环境变量 — 所有生产相关脚本会拒绝运行
- `.candidate-catalog/` 目录 — gitignored + eslint-ignored
- `src/lib/catalog.ts` 中的词汇安全过滤（Dungeons & Dragons → RPG 等）

请从最优先的待办开始。工作完成后确保 `npm run verify` 全绿。

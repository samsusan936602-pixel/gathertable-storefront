# ASV 重新扫描前预检记录（2026-09-03）

## 范围与限制

当前未提供正式 ASV PDF/CSV，因此本记录不统计 `PCI Compliant? = FAIL`，也不代表 PCI 合规或 ASV 通过。正式 PDF/CSV 提供后，需要按漏洞名称、CVE、端口、主机重新归并根因，并分别处理 FAIL、PASS、Potential Problems、Special Notes 和平台 attestation。

## 只读基线

- 主机：Alibaba Cloud Linux 3.2104 U13.3，内核 5.10.134-19.8.al8.x86_64。
- Nginx：原 `1.24.0-3.0.1.2.al8.1`，系统防火墙未运行，nftables/iptables 默认 ACCEPT。
- 监听：公网 22、80、443；Next.js 仅监听 `127.0.0.1:3000`；未发现 Apache/Caddy/Docker 监听。
- TLS：外部直连测试拒绝 TLS 1.0/1.1，TLS 1.2/1.3 成功。
- 22/TCP 未收紧：尚未确认 Workbench、Session Manager 或跳板机替代通道，避免锁死管理访问。
- 工作区没有正式 PDF/CSV。

## 已完成修改

1. 使用官方 Nginx 包升级到 `1.30.4`。
2. 修改 `/etc/nginx/conf.d/elvorace.com.conf`：
   - `server_tokens off`；
   - `X-Content-Type-Options: nosniff`；
   - `X-Frame-Options: DENY`；
   - `Referrer-Policy: strict-origin-when-cross-origin`；
   - `Permissions-Policy` 禁用摄像头、麦克风和地理位置；
   - `/member.php`、`/newreply.php`、`/editpost.php`、`/wp-login.php`、`/xmlrpc.php` 精确返回 410；
   - `scan.elvorace.com` 使用同一真实应用，不是空白规避页。
3. `next.config.ts` 设置 `poweredByHeader: false`，移除 `X-Powered-By: Next.js`。
4. 创建 Cloudflare DNS-only A 记录 `scan.elvorace.com -> 47.252.86.84`，并签发 `/etc/letsencrypt/live/scan.elvorace.com/` 证书。

## 备份

- `/root/backup-nginx-pre-asv-20260903`
- `/root/backup-nginx-pre-asv-20260903-hardening`
- `/root/backup-nginx-pre-asv-scan`

每次 Nginx 变更均执行 `nginx -t` 后才 reload；当前 Nginx 与 `elvorace` systemd 服务均为 active。

## 外部验证证据

- `https://elvorace.com/`：HTTP 200。
- `https://scan.elvorace.com/`：HTTP 200，DNS-only 源站证书可用。
- 两个域名响应均不再包含 `X-Powered-By`，`Server` 仅为 `nginx`。
- 上述五个精确 PHP/旧论坛路径均返回 HTTP 410。
- 外部直连 TLS：1.0/1.1 握手失败，1.2/1.3 返回 HTTP 200。
- Cloudflare 的 `route1/route2/route3.mx.cloudflare.net` MX 记录未删除。

## 待正式报告/平台流程

- 收到 PDF/CSV 后：统计真实 FAIL、去重 CVE/端口/主机、区分 Special Notes 和 Potential Problems。
- 在 ASV 平台完成 Scope Validation、Special Note Declaration、Vulnerability Dispute（如适用）和 Final Approval。
- 只有新 ASV 报告为 0 FAIL 且平台 attestation/AoSC 完成后，才能确认 PCI 通过。
- 在 Workbench/跳板机确认前，不建议收紧公网 SSH 22；确认后再同步收紧阿里云安全组与主机防火墙，并从外部验证端口为 filtered/closed。

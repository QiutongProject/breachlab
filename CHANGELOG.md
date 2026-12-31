# Changelog

## [1.0.1] - 2026-12-31

### Added

- Docker deployment: single-container image (`Dockerfile`) running the console (8400) and vulnerable target (8401) as the non-root `node` user.
- Direct port-mapped deployment via `docker-compose.yml` and `.env.example`.
- HTTPS deployment via `docker-compose.prod.yml` and `deploy/Caddyfile` (automatic TLS, two domains under the same parent domain).
- Configurable public URLs: `BIND_HOST`, `CONTROL_PUBLIC_URL`, `TARGET_PUBLIC_URL`, `TARGET_INTERNAL_URL`. Lab entries, walkthrough commands, guide HTML and the CSRF attack page are rewritten for the deployed address; SSRF `/internal/` payload targets stay inside the container.
- Browser regression test for the CSRF lab (normal account-page email change must not mark the lab; the attacker page's cross-origin form must change the email and reveal the flag).
- API-level regression checks for the CSRF self-solve issue and for the public-URL configuration used by the attack page.

### Fixed

- CSRF lab: changing the email through the normal account settings page no longer triggers the lab marker or reveals the flag. The email-change endpoint is still intentionally vulnerable; only requests without the account-page UI marker (`X-Sp-Client: account-ui`) are recorded as CSRF exploitation.
- CSRF attacker page: added a favicon and control-server `/favicon.ico` fallback, removing a 404 console error.
- Docker image switched to `node:24-alpine` with BusyBox `ping`; smaller image, no registry-fetched OS packages at build time, verified with non-root ping and the command-injection lab.
- CSRF guide and lab notes now clarify that `SameSite=Lax` does not stop same-site (different port or sibling-subdomain) CSRF and cannot replace a CSRF token.

### Verification

- `npm run verify`: 30 / 30 passed (28 labs + control plane + scoring).
- `npm run test:ui`: 10 / 10 passed, no browser console errors.
- Container: `docker build`, `docker compose up -d` healthcheck, and `docker exec breachlab node scripts/verify-labs.js` 30 / 30 passed; OAuth and CSRF flows exercised through mapped public ports; `deploy/Caddyfile` passed `caddy validate`.
- Design inspection at 1440 / 768 / 390 px: all main pages 0 FAIL / 0 WARN.

---

## 中文摘要

### 新增

- 单容器镜像：控制台 8400 与漏洞靶场 8401 同容器运行，非 root `node` 用户。
- `docker-compose.yml` 直接端口部署；`docker-compose.prod.yml` + Caddy 自动 HTTPS 部署。
- 对外地址配置：`BIND_HOST`、`CONTROL_PUBLIC_URL`、`TARGET_PUBLIC_URL`、`TARGET_INTERNAL_URL`；关卡入口、解题命令、指南与 CSRF 攻击页自动使用部署地址，SSRF 的 `/internal/` 目标保留在容器内部。
- 真实浏览器 CSRF 回归测试与接口级自解检查。

### 修复

- CSRF 关卡：在账号页正常修改邮箱不再触发关卡标记或显示 flag；只有不带账号页 UI 标记的请求才被记录为 CSRF 利用（漏洞本身保留）。
- CSRF 攻击页 favicon 404 报错。
- Docker 镜像改为 `node:24-alpine`，内置 BusyBox `ping`，非 root 下命令注入关卡验证通过。
- 指南与关卡说明补充：`SameSite=Lax` 无法防御同站不同端口/子域 CSRF，不能替代 CSRF Token。

### 验证

- `npm run verify` 30 / 30；`npm run test:ui` 10 / 10，无控制台错误。
- 容器内完整验证 30 / 30；Caddy 配置校验通过。

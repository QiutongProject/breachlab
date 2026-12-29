---
slug: auth
title: 认证、会话与 JWT / OAuth
order: 8
level: 2
minutes: 26
tags: 认证, JWT, OAuth, 会话, 弱口令
summary: 认证决定“你是谁”，授权决定“你能做什么”。本文覆盖口令攻击、会话管理、JWT 常见缺陷（弱密钥、kid 注入）以及 OAuth 2.0 授权码流程中的 redirect_uri 与 state 问题。
---

## 认证面有哪些

- 登录入口：账号枚举、弱口令、注入绕过、速率限制、验证码。
- 找回密码：重置令牌可预测、Host 头注入、令牌复用、响应泄露。
- 多因素认证：OTP 爆破、响应篡改、备用码、MFA 疲劳。
- 会话：Cookie 属性、会话固定、退出后失效、并发会话。
- 单点登录 / OAuth / SAML：redirect_uri、state、PKCE、签名校验。

## 口令与登录测试

### 弱口令与默认凭据

弱口令的本质是“可猜测”。测试时先根据组织名、产品名、年份、常见符号构造小字典，再结合前端注释、帮助文档、公开仓库中泄露的口令规则。断界 `weak-password` 的线索就在 `target.js` 的注释里：`Starport` + 年份 + 常见符号。

真实测试中，在线爆破要评估账号锁定与日志告警风险，优先尝试少量高概率组合；拿到哈希后再离线破解。

### 注入绕过与账号枚举

登录接口若把用户名/密码拼接进 SQL，可用 `admin' -- ` 绕过密码校验。账号枚举则通过响应差异（“用户不存在” vs “密码错误”）或时间差异判断，修复方式是统一错误提示与响应时间。

### 防御要点

- 高熵口令 + 密码管理器；禁用默认账号；强制 MFA。
- 登录限速、失败计数、异常登录告警；验证码不替代服务端限速。
- 统一错误消息；不在前端泄露口令规则与内部账号。
- 密码使用 Argon2id / bcrypt 等慢哈希加盐存储。

## 会话安全

Cookie 与 Token 是会话的载体。检查：

- `HttpOnly`：防止 XSS 直接读取。
- `Secure`：仅 HTTPS 发送。
- `SameSite=Lax/Strict`：降低 CSRF 风险。
- 会话轮换：登录后更换会话 ID，防止会话固定。
- 退出与过期：服务端真正失效，而不是只清浏览器 Cookie。
- 并发与设备管理：敏感系统应允许查看与撤销会话。

断界 `csrf-email` 展示了 Cookie 仅依赖自动携带而没有 CSRF Token 的后果：攻击页面无需读取响应，只要让浏览器发出 POST 就能改绑邮箱。

## JWT：结构、算法与常见缺陷

JWT 由三段 Base64URL 组成：

```
header.payload.signature
{"alg":"HS256","typ":"JWT"}
{"sub":1001,"username":"lin.xiao","role":"user","exp":1710000000}
```

Payload 只是编码，不是加密；任何人都能读到内容。签名保证未被篡改，但以下情况会失效：

| 缺陷 | 说明 | 测试思路 |
| --- | --- | --- |
| 弱密钥 | HS256 密钥可被字典爆破 | 获取普通令牌，hashcat -m 16500 或猜解 |
| alg:none | 服务端信任 header 中的 alg 并接受无签名令牌 | 改 alg 为 none，删除签名 |
| 算法混淆 | 用公钥充当 HMAC 密钥 | RS256 → HS256，使用泄露的公钥签名 |
| kid 注入 | kid 被拼进密钥文件路径 | 路径穿越到已知内容文件，如 `../public/robots.txt` |
| jku / x5u 注入 | 服务端从攻击者可控 URL 加载公钥 | 指向自己的 JWKS |
| 声明未校验 | 忽略 exp、aud、iss 或仅信任 role | 修改声明并重放 |

断界有两道 JWT 关卡：

- `jwt-weak`：HS256 密钥为 `starport2024`，重签 `role=admin` 即可访问管理接口。
- `jwt-kid`：服务端用 `kid` 拼接 `keys/` 目录下的密钥文件路径，把 `kid` 设为 `../public/robots.txt`，再用 robots.txt 的内容作为 HMAC 密钥签名伪造令牌。

### 防御要点

- 使用高强度随机密钥并存入 KMS/密钥管理服务，定期轮换。
- 服务端固定允许的算法，永远不要信任 header 中的 `alg`。
- `kid` 使用白名单映射到密钥，绝不拼接文件路径。
- 严格校验 `exp`、`nbf`、`aud`、`iss`；权限判断从数据库读取最新角色。
- 必要时使用不透明会话令牌，结合服务端撤销机制。

## OAuth 2.0 授权码流程

授权码流程的关键角色：用户（资源所有者）、客户端（client_id）、授权服务器、资源服务器。简化流程：

1. 客户端把用户重定向到 `/authorize?client_id=...&redirect_uri=...&response_type=code&state=...`。
2. 用户登录并同意授权，授权服务器重定向回 `redirect_uri?code=...&state=...`。
3. 客户端后端用 `code` + `client_secret` 在 `/token` 换取 `access_token`。
4. 客户端用 `access_token` 访问资源 API。

### 常见缺陷

- **redirect_uri 校验宽松**：只校验域名/前缀，攻击者可以指向同源开放重定向、子域名或路径变体，从而劫持授权码。
- **缺少 state**：攻击者可以发起登录 CSRF，把受害者的授权绑定到攻击者账号。
- **缺少 PKCE**：公开客户端授权码被截获后可直接兑换；PKCE 用 code_verifier 绑定授权码与发起方。
- **授权码可重复使用 / 长期有效**：应一次性、短时效。
- **隐式模式泄露 token**：token 出现在 URL fragment 与历史记录中，现代应用应使用授权码 + PKCE。

断界 `oauth-redirect` 的授权服务器只检查 `redirect_uri` 是否以 `http://127.0.0.1:8401/` 开头，同源的 `/open?to=/oauth/leak` 是开放重定向。管理员授权后，`code` 被带到 `/oauth/leak`，攻击者用它在 `/oauth/token` 换取管理员 token。

### 防御要点

- `redirect_uri` 与注册值**精确匹配**，禁止通配、前缀匹配与路径穿越。
- 强制 `state` 并与会话绑定；使用 PKCE；授权码一次性、短时效。
- 授权前向用户清晰展示客户端与权限范围。
- 禁止在回调域名下存在开放重定向；token 端点校验 client 认证。

## 测试清单

- 登录是否存在弱口令、注入、账号枚举、限速缺失？
- 会话 Cookie 属性是否完整？退出后是否失效？登录后是否轮换？
- JWT 的算法、密钥、kid、声明校验是否存在缺陷？
- OAuth 的 redirect_uri 是否精确匹配？state 与 PKCE 是否强制？授权码是否一次性？
- 改绑邮箱/手机号、找回密码等流程是否需要二次验证？

完成 `weak-password`、`sqli-login`、`jwt-weak`、`jwt-kid`、`csrf-email` 与 `oauth-redirect`，并整理一份认证加固清单。

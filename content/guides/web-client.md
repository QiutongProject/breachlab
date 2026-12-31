---
slug: web-client
title: 客户端安全：XSS、CSRF 与 CORS
order: 5
level: 1
minutes: 22
tags: XSS, CSRF, CORS, CSP, SameSite
summary: 客户端漏洞的共同点是“让浏览器替攻击者做事”。本文讲清反射型/存储型/DOM 型 XSS 的上下文、CSRF 的触发条件与防御，以及 CORS 错误配置的验证方法。
---

## XSS：把输入变成脚本

跨站脚本（XSS）发生在应用把不可信输入当作代码交给浏览器执行时。按数据流分为三类：

| 类型 | 数据流 | 特点 |
| --- | --- | --- |
| 反射型 | 请求参数 → 响应 HTML | 需要诱导受害者点击链接 |
| 存储型 | 输入 → 数据库 → 其他用户页面 | 持久化，常可劫持管理员 |
| DOM 型 | 输入 → 前端 JS → innerHTML/eval | 服务端响应可能完全不变 |

### 先判断输出上下文

Payload 取决于输入最终落在 HTML 的哪个位置：

- **HTML 文本中**：`<script>alert(1)</script>`、`<img src=x onerror=alert(1)>`。
- **HTML 属性中**：需要先闭合引号，如 `"><svg/onload=alert(1)>`。
- **JavaScript 字符串中**：闭合字符串与标签，如 `';alert(1)//`。
- **URL 属性中**：`javascript:` 伪协议。
- **CSS / 模板中**：利用 `expression()`（旧 IE）、`url()` 外带等。

断界的“搜索框里的反射型 XSS”把 `q` 原样放进 `<div class="search-echo">`，所以 `<img src=x onerror=...>` 可以生效。页面同时设置了一个非 HttpOnly 的 `sp_xss_flag` Cookie，脚本用 `document.cookie` 就能读到它。

### 从弹窗到真实影响

`alert(1)` 只能证明脚本执行。真实影响通常通过以下方式证明：

- 读取 `document.cookie`（若未设置 HttpOnly）并外带；
- 以受害者身份调用同源 API（CSRF Token 可被同源脚本读取）；
- 篡改页面诱导输入凭据；
- 结合浏览器漏洞或 Electron 配置升级影响。

靶场存储型 XSS 的 Payload 会把 `document.cookie` 发送到 `/api/xss/exfil?d=...`，审核机器人访问后即完成取证。

### 防御要点

- **输出编码**：按上下文进行 HTML/属性/JS/URL 编码，而不是过滤 `<script>` 黑名单。
- **净化**：需要富文本时使用 DOMPurify 等成熟库，采用白名单。
- **Cookie**：会话 Cookie 加 `HttpOnly`、`Secure`、`SameSite`。
- **CSP**：限制脚本来源，禁用内联脚本（`script-src 'self'`），配合 nonce/hash。
- **避免危险 sink**：`innerHTML`、`outerHTML`、`document.write`、`eval`、`setTimeout(string)`。

## CSRF：借用户之手发请求

跨站请求伪造（CSRF）利用浏览器自动携带 Cookie 的行为，让已登录用户在不知情的情况下向目标站点发出状态变更请求。

一次 CSRF 成立需要满足：

1. 存在一个有意义的状态变更接口（改邮箱、改密码、转账、授权）。
2. 请求仅依赖 Cookie 等自动凭证，没有不可预测的 Token。
3. 攻击者能构造请求并让受害者的浏览器发出。

### 常见 PoC 形态

```html
<form action="http://target/account/email" method="POST">
  <input name="email" value="attacker@evil.test">
</form>
<script>document.forms[0].submit()</script>
```

如果接口只接受 JSON，还需要考虑 `Content-Type` 限制、CORS 预检与表单可编码性；一些框架会自动解析表单到 JSON，或接受 `text/plain`。

### 靶场：CSRF 悄悄改绑邮箱

靶场账号中心的 `/api/account/email` 只检查会话 Cookie，不校验 CSRF Token 与 Origin。控制台的 `/lab/csrf-attacker.html` 内嵌一个自动提交的表单，登录 `lin.xiao` 后打开它，邮箱就会被改绑，随后 `/account` 页面会显示 flag。控制台与靶场属于“同站但跨源”（本地为同主机不同端口），所以 `SameSite=Lax` 不会拦截这次跨源 POST；直接在账号设置页正常修改邮箱也不会触发关卡标记，必须由攻击页的跨站表单完成。

### 防御要点

- 为状态变更请求添加 **CSRF Token**，服务端严格校验；Token 放在表单隐藏字段或自定义请求头中。跨站表单无法读取 Token，也无法设置自定义请求头，这是最核心的防线。
- 校验 `Origin` / `Referer`（作为纵深防御，而非唯一措施）。
- Cookie 设置 `SameSite=Lax` 或 `Strict`；注意 `Lax` 只拦截跨站请求，无法防御**同站不同子域/端口**发起的 CSRF（本靶场正是这种情况），因此它不能替代 CSRF Token。另外 `Lax` 仍允许顶层 GET 导航携带 Cookie，GET 不应执行状态变更。
- 敏感操作（改密码、改邮箱、支付）要求重新认证或二次确认。
- 避免通过 GET 执行写操作。

## CORS 错误配置

跨域资源共享（CORS）本身不是漏洞，错误配置才会导致数据泄露。重点检查：

```http
Access-Control-Allow-Origin: https://evil.example
Access-Control-Allow-Credentials: true
```

如果服务器把请求中的 `Origin` 原样反射到 `Access-Control-Allow-Origin`，同时允许凭证，那么任意网站都可以带着用户 Cookie 读取响应。另一个常见问题是允许 `null` Origin（沙箱 iframe、本地文件、重定向后的请求可能产生 `Origin: null`）。

验证时需要真实跨源页面，由浏览器决定是否让 JS 读取响应；仅凭 curl 看到响应头不能证明浏览器可利用。

## 点击劫持、postMessage 与 DOM 风险

- **点击劫持**：目标页面可被 iframe 嵌入，攻击者用透明覆盖层诱导点击；防御是 `X-Frame-Options: DENY` 或 CSP `frame-ancestors 'none'`。
- **postMessage**：监听函数未检查 `event.origin` 或使用 `*` 发送敏感数据，会导致跨源数据泄露；同时要检查接收端是否把消息内容写入 `innerHTML`。
- **开放重定向**：跳转参数未限制目标地址，常被用于钓鱼、OAuth 授权码劫持与 SSRF 绕过。

## 客户端测试清单

- 页面有哪些输入会被写回 HTML、属性、JS 或 DOM？分别构造上下文匹配的 Payload。
- Cookie 是否设置 HttpOnly / Secure / SameSite？CSP 是否启用？
- 状态变更接口是否有 CSRF Token、Origin 校验、二次确认？
- 跨源请求返回哪些 CORS 头？凭证与通配符是否同时出现？
- 页面能否被 iframe 嵌入？是否存在 `postMessage` 监听与危险 sink？
- 是否存在同源开放重定向，能否与 OAuth / SSRF 等流程组合？

去完成 `xss-reflected`、`csrf-email` 与 `stored-xss`，并在笔记里记录每个 Payload 的上下文与防御方式。

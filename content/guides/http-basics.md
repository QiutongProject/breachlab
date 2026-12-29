---
slug: http-basics
title: HTTP 协议与 Web 架构基础
order: 4
level: 1
minutes: 20
tags: HTTP, Cookie, 会话, 同源策略, curl
summary: 无论多复杂的漏洞，最终都要落到一个 HTTP 请求上。本文梳理请求/响应结构、Cookie 与会话、同源策略、内容类型与常见架构，并给出 curl 的高频用法。
---

## 一个请求里有什么

HTTP 请求由请求行、请求头、空行和请求体组成：

```http
POST /api/login HTTP/1.1
Host: 127.0.0.1:8401
Content-Type: application/json
Cookie: sp_session=...

{"username":"lin.xiao","password":"welcome123"}
```

响应由状态行、响应头和响应体组成：

```http
HTTP/1.1 200 OK
Content-Type: application/json
Set-Cookie: sp_session=...; Path=/; HttpOnly; SameSite=Lax

{"ok":true,"user":{"id":1001,"role":"user"}}
```

测试时要关注：**方法、路径、查询参数、请求头、Cookie、Content-Type、请求体** 这七类输入。很多漏洞就藏在一个“多出来的请求头”或“没被校验的字段”里。

## 方法与状态码

| 方法 | 语义 | 测试提示 |
| --- | --- | --- |
| GET | 读取资源 | 参数在 URL 中，容易出现在日志与 Referer |
| POST | 创建/提交 | 注意 JSON、表单、multipart 三种编码 |
| PUT / PATCH | 更新资源 | 批量赋值、越权更新高发区 |
| DELETE | 删除资源 | 检查是否只靠前端隐藏按钮 |
| OPTIONS | 预检/能力查询 | 观察 CORS 响应头 |

| 状态码 | 含义 | 常见于 |
| --- | --- | --- |
| 200 | 成功 | 也可能包含“软 404”或登录页 |
| 301/302 | 重定向 | 登录跳转、开放重定向、OAuth 回调 |
| 400 | 请求格式错误 | JSON/XML 解析失败、参数缺失 |
| 401 | 未认证 | 缺少或无效 Token |
| 403 | 已认证但无权限 | 网关拦截、角色不足 |
| 404 | 不存在 | 隐藏接口探测 |
| 405 | 方法不允许 | 方法枚举 |
| 500 | 服务端错误 | 注入报错、异常输入 |

## Cookie、Session 与 Token

浏览器会自动携带 Cookie，这是会话保持的基础，也是 CSRF 与 XSS 能造成实际影响的原因。

- **HttpOnly**：脚本无法通过 `document.cookie` 读取，能缓解 XSS 窃取会话。
- **Secure**：只在 HTTPS 下发送。
- **SameSite**：`Strict` / `Lax` / `None` 决定跨站请求是否携带 Cookie。`Lax` 允许顶层导航的 GET 携带，但不允许跨站 POST（现代浏览器默认值）。
- **Path / Domain**：决定 Cookie 的发送范围。不同端口共享同一主机的 Cookie（端口不参与 Cookie 隔离），这一点在跨端口 CSRF 练习中很重要。

Session 是服务端保存的状态，Token 是客户端持有的凭证。JWT 属于 Token 的一种，结构为 `header.payload.signature`，注意 payload 只是 Base64URL 编码，不是加密。

## 同源策略与 CORS

同源指协议、主机、端口三者完全相同。`http://127.0.0.1:8400` 与 `http://127.0.0.1:8401` 不同源；但 Cookie 按主机而不是端口隔离，所以 8400 上的页面提交表单到 8401 时，8401 的 Cookie 会被携带（SameSite=Lax 时跨站 POST 是否发送取决于“站点”定义，同一主机的不同端口仍属同一站点）。

CORS 是浏览器放宽同源限制的机制，关键响应头：

- `Access-Control-Allow-Origin`：允许的来源。出现 `*` 且同时允许凭证是错误配置；反射任意 Origin + `Allow-Credentials: true` 更是高危。
- `Access-Control-Allow-Credentials`：是否允许携带 Cookie。
- `Access-Control-Allow-Headers` / `Methods`：预检响应。

测试时不要只看响应头，要在浏览器里用真实跨源页面验证能否读取响应。

## 内容类型与编码

同一个参数用不同 `Content-Type` 提交，后端可能走完全不同的解析器：

- `application/x-www-form-urlencoded`：`a=1&b=2`，表单默认。
- `multipart/form-data`：文件上传；边界字符串由 `boundary=` 指定。
- `application/json`：API 常用；注意重复键、类型混淆（字符串 vs 对象 vs 数组）。
- `application/xml` / `text/xml`：可能触发 XXE。

URL 编码与双重编码是绕过网关与过滤器的常见手段。路径中的 `%2e%2e`、`%2f` 在不同框架中可能被多次解码，从而造成目录穿越或鉴权绕过。

## curl 高频用法

```bash
# 保存并携带 Cookie
curl -s -c /tmp/cookie.txt -d 'username=lin.xiao' -d 'password=welcome123' http://127.0.0.1:8401/api/login
curl -s -b /tmp/cookie.txt http://127.0.0.1:8401/api/me

# 发送 JSON
curl -s -H 'Content-Type: application/json' -d '{"role":"admin"}' URL

# 自定义请求头 / Bearer Token
curl -s -H 'X-Debug: true' URL
curl -s -H 'Authorization: Bearer TOKEN' URL

# 只保留原始路径，不自动归一化 ..
curl -s --path-as-is 'http://127.0.0.1:8401/gw/public/../admin/gateway-flag'

# GET 参数 URL 编码
curl -s -G URL --data-urlencode 'q=<img src=x onerror=alert(1)>'

# 查看响应头
curl -s -o /dev/null -D - URL
```

## Web 架构与信任边界

一次请求可能经过：浏览器 → CDN/WAF → 反向代理/API 网关 → 应用服务器 → 缓存/消息队列 → 数据库/内部服务。每经过一层，URL、Host、路径、请求头都可能被重写或重新解释。组件之间对同一个输入的理解不一致，就是许多高级漏洞的来源：

- 网关按原始路径判断权限，后端归一化 `..` 后路由到管理接口；
- 应用根据 `X-Forwarded-Host` 生成链接，缓存却按 URL 缓存；
- 前端只校验文件类型，后端按扩展名决定是否执行；
- 反代拦截 `/admin`，但后端对大小写或分号路径更宽松。

理解架构，才能理解为什么“单点看起来安全，串起来却能被绕过”。

接下来进入 [客户端安全：XSS、CSRF 与 CORS](#/knowledge/web-client)，或者到 [靶场](#/labs) 里用 `http-debug` 练手。

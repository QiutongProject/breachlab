---
slug: csrf-poc
order: 8
title: CSRF PoC：生成让浏览器自动提交的表单
minutes: 9
script: scripts/python/08_csrf_poc.py
labs: csrf-email
tags: CSRF, PoC, 浏览器
summary: 用 Python 生成自动提交的 HTML 表单，理解为什么 CSRF 必须由已登录受害者的浏览器发出，以及同站条件为什么重要。
---

## 学习目标

- 理解 CSRF 的三个条件：状态变更接口、自动凭证、浏览器发出请求；
- 用 Python 生成最小自动提交表单的 PoC；
- 区分“Python 请求”和“浏览器请求”在 CSRF 中的角色差异。

## 运行

```bash
python scripts/python/08_csrf_poc.py
# 生成到指定文件：
python scripts/python/08_csrf_poc.py --email attacker@evil.test --output out/csrf.html
# 在本地 8000 端口托管：
python scripts/python/08_csrf_poc.py --serve 8000
```

脚本会在输出目录生成一个 HTML 文件，里面包含：

```html
<form method="POST" action="http://127.0.0.1:8401/api/account/email" target="csrf-sink">
  <input name="email" value="attacker@evil.test">
</form>
<script>document.getElementById('csrf-form').submit();</script>
```

## 为什么 Python 不能“直接完成 CSRF”

`requests.post` 可以带上 Cookie 调用接口，但那只是普通 API 请求；CSRF 的关键是**受害者的浏览器**在已登录状态下，被攻击者页面诱导发出请求。脚本能做的部分是：

1. 生成 PoC HTML；
2. 托管 PoC；
3. 验证表单目标、参数与同站条件是否满足。

控制台已经提供 `/lab/csrf-attacker.html` 作为攻击页面。本地靶场控制台 `127.0.0.1:8400` 与靶场 `127.0.0.1:8401` 同主机不同端口，属于“同站”，因此 `SameSite=Lax` 不会阻止表单 POST。

## 同站条件

如果 PoC 页面与靶场不属于同一个站点（同一协议+可注册域名），浏览器不会携带 `SameSite=Lax` 的会话 Cookie，CSRF 会失败。部署时应把两个域名放在同一父级域名下，例如 `lab.starport.internal` 与 `target.starport.internal`。

## 防御要点

- 状态变更接口使用 CSRF Token（表单隐藏字段或自定义请求头）；
- 校验 `Origin` / `Referer`；
- 敏感操作要求重新认证；
- `SameSite=Lax` 是纵深防御，不能阻止同站不同端口/子域的 CSRF。

## 对应关卡

- [csrf-email](#/labs/csrf-email)

## 练习

1. 修改 `--serve` 端口并观察页面加载；
2. 解释为什么在 `file://` 下打开 PoC 可能不携带目标站 Cookie；
3. 阅读指南《客户端安全：XSS、CSRF 与 CORS》，写出三条修复建议。

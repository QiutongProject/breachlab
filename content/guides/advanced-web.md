---
slug: advanced-web
title: 原型污染、竞态与网关绕过
order: 13
level: 3
minutes: 24
tags: 原型污染, 竞态条件, 反序列化, 网关, 缓存
summary: 高级 Web 漏洞往往来自“组件对数据的理解不一致”或“时间窗口”。本文聚焦 JavaScript 原型污染、TOCTOU 竞态、反序列化与网关/缓存层绕过，训练把单点问题升级为攻击链的思维。
---

## 原型污染（Prototype Pollution）

JavaScript 的对象通过原型链继承属性。若应用把用户可控的 JSON 递归合并进一个普通对象，攻击者可以通过 `__proto__` 修改 `Object.prototype`，让**所有对象**都带上攻击者指定的属性。

```js
function merge(target, source) {
  for (const key in source) {
    if (typeof source[key] === 'object') {
      target[key] = target[key] || {};
      merge(target[key], source[key]);
    } else {
      target[key] = source[key];
    }
  }
}
merge({}, JSON.parse('{"__proto__":{"isAdmin":true}}'));
console.log(({}).isAdmin); // true
```

### 影响

- 权限绕过：`user.isAdmin` 沿原型链读到 `true`。
- 拒绝服务：污染 `toString`、`length` 等属性导致异常。
- 组合利用：污染模板引擎/子进程库的选项（如 `NODE_OPTIONS`、`shell`、`env`）升级为 RCE，具体取决于 gadget。

### 测试方法

- 找到所有把用户输入合并/克隆/扩展进对象的入口：偏好设置、配置导入、查询参数解析（`qs` 等库的历史漏洞）、GraphQL 输入。
- 逐个尝试危险键：`__proto__`、`constructor.prototype`、`prototype`。
- 通过观察后续请求的行为变化判断是否污染成功，例如某个默认字段变为 true、权限接口放行。

### 防御

- 合并时使用 `Object.create(null)` 或显式过滤 `__proto__`、`constructor`、`prototype`。
- 使用 JSON Schema 做字段白名单与类型校验。
- 权限判断使用对象自有属性（`Object.hasOwn`）或 `Map`，不依赖原型链。
- 及时升级 `lodash`、`qs`、`merge` 等有历史原型污染漏洞的依赖。

断界 `prototype-pollution` 中，`/api/settings/merge` 的深合并缺少过滤；发送 `{"__proto__":{"isAdmin":true}}` 后，`({}).isAdmin` 为真，`/api/admin/pollution-flag` 返回 flag。

## 竞态条件（Race Condition）

当“检查”和“使用”之间存在时间窗口，并发请求可能同时通过检查，造成业务规则被绕过（TOCTOU）。

典型场景：优惠券重复领取、余额提现、库存扣减、验证码一次性校验、投票/点赞。

测试要点：

- 先理解状态机与写入点，找出非原子操作。
- 用并发工具在最小时间窗口内发送大量请求，比较串行与并发的状态差异。
- 记录并发数、成功数、失败原因与最终状态；可重复性是关键证据。

防御：数据库唯一约束、原子更新、行锁/乐观锁、幂等键、按业务键串行化。

## 反序列化与数据完整性

不安全反序列化在 [命令注入、SSTI 与反序列化](#/knowledge/rce) 中已有展开。这里强调供应链视角：CI/CD 产物、消息队列、缓存、Cookie、RPC 调用中任何“信任的序列化数据”都可能成为入口。防御的核心是**不执行数据中的代码**，并对数据来源做完整性校验。

## 网关、缓存与代理层绕过

现代 Web 往往由多个组件组成：CDN → WAF → 负载均衡 → API 网关 → 应用。每一层对同一请求的解析都可能有细微差别。

### 路径归一化

- 网关基于原始路径鉴权，后端先 `path.normalize` 再路由。
- 编码差异：`%2e%2e`、`%252e%252e`、`..;/`、反斜杠。
- 大小写与尾斜杠：`/Admin`、`/admin/`、`/admin.json`。

测试方式：用 `curl --path-as-is` 保留原始路径；在 Burp 中关闭自动规范化；对比网关状态码与后端真实响应。

### Web 缓存投毒与欺骗

- 缓存键只包含路径，不包含 `Host`、`X-Forwarded-Host`、Cookie 或语言头。
- 响应中反射了未键控的请求头（如 `X-Forwarded-Host`）并写入缓存，后续用户会拿到被污染的内容。
- 缓存欺骗：静态资源路径伪装成可缓存内容，命中后绕过鉴权。

测试时识别缓存命中头（`X-Cache`、`Age`、`CF-Cache-Status`），先对无害参数做两次请求确认缓存行为，再谨慎验证是否可影响其他用户；不要对生产缓存做破坏性投毒。

### 请求走私（入门认知）

前端代理与后端服务器对 `Content-Length` / `Transfer-Encoding` 的解析不一致，可能导致一个请求被拆成两个，从而绕过前端访问控制或污染下一个用户的响应。现代 CDN/反代大多已修复，但自定义网关仍是高发区。验证需要精确控制原始 TCP 报文，建议在专门的实验环境中练习。

### 防御

- 所有组件使用同一套规范化与解码规则；拒绝包含 `..`、编码分隔符、控制字符的路径。
- 网关做路由级白名单而非前缀放行；后端独立鉴权，不把网关当唯一防线。
- 缓存键包含所有影响响应的维度；不要缓存含用户输入的反射内容。
- 谨慎透传 `X-Forwarded-*` 头，网关应覆盖而非追加不可信值。

## 把单点串成链

高级渗透与初级扫描的差别，在于把多个“看起来不严重”的问题组合起来：

- 信息泄露（JS 密钥）→ 隐藏接口 → 内部配置。
- SSRF → 云元数据 → 临时凭证 → 云控制面。
- 上传 HTML → 同源脚本 → 读取管理员可访问的接口。
- 开放重定向 → OAuth 授权码劫持 → 账号接管。
- 路径归一化绕过 → 未授权管理接口。

完成 `prototype-pollution`、`race-coupon`、`gateway-bypass` 与 `oauth-redirect`，并在项目五、六中练习攻击链表达。

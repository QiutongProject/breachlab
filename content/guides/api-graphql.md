---
slug: api-graphql
title: API 安全与 GraphQL
order: 12
level: 3
minutes: 20
tags: API, GraphQL, BOLA, 内省, 网关
summary: 现代应用的业务逻辑大多在 API 里。本文梳理 REST API 的常见风险（BOLA、批量赋值、过度数据暴露、限速缺失），以及 GraphQL 的内省、字段授权与查询复杂度问题。
---

## API 测试与 Web 测试有什么不同

API 测试更关注**对象、字段、角色与流程**，而不是页面渲染。前端可以隐藏按钮，但 API 不会隐藏。测试时先获取接口清单（OpenAPI/Swagger、前端 JS、抓包、移动端流量），再按资源模型逐项验证。

### REST API 常见风险

| 风险 | 说明 | 示例 |
| --- | --- | --- |
| BOLA / IDOR | 对象级授权缺失 | `/api/users/1000`、`/api/orders/:id` |
| BFLA | 功能级授权缺失 | 普通用户调用 `/api/admin/*` |
| 批量赋值 | 客户端可写敏感字段 | 更新资料时传入 `role: admin` |
| 过度数据暴露 | 响应返回多余字段 | 用户列表返回 password_hash、internal_note |
| 限速与资源滥用 | 无速率限制、无查询上限 | 短信接口、导出接口、登录接口 |
| 版本与旧接口 | 旧版本鉴权更弱 | `/api/v1` 仍可访问而 `/api/v2` 已修复 |
| 内容类型混淆 | 同一路由解析 JSON/表单/XML | 绕过校验或触发 XXE |
| 错误处理泄露 | 堆栈、SQL、内部地址 | 调试模式未关 |

### 测试方法

- 用两个不同权限的账号做交叉对比，记录每个接口的“角色 × 对象 × 字段”矩阵。
- 检查响应中是否有多余字段（尤其是内部 ID、角色、备注、Token）。
- 尝试修改 HTTP 方法、Content-Type、批量参数（数组/对象）、重复键。
- 对写接口尝试添加额外字段，观察是否被服务端接受。
- 关注 API 网关与后端路由差异：前缀、路径归一化、大小写、分号、尾部斜杠。
- 检查限速、分页上限、导出任务与异步回调。

## GraphQL 基础

GraphQL 用单一端点、强类型 Schema 与查询语言替代多个 REST 接口。一个请求形如：

```graphql
query {
  viewer { id name email }
  product(id: 1) { name price }
}
```

安全测试重点是：Schema 暴露、字段级授权、查询复杂度、批量与嵌套滥用、对象级授权。

### 内省：攻击者的地图

默认开启的内省会暴露所有类型、字段、参数与描述：

```graphql
{ __schema { types { name fields { name args { name } } } } }
```

在断界 `graphql-introspection` 中，内省结果会显示 Query 上存在一个未在文档中出现的 `systemFlag` 字段：

```bash
curl -s -H 'Content-Type: application/json' \
  -d '{"query":"{__schema{types{name fields{name}}}}"}' \
  http://127.0.0.1:8401/api/graphql

curl -s -H 'Content-Type: application/json' \
  -d '{"query":"{systemFlag}"}' \
  http://127.0.0.1:8401/api/graphql
```

为什么能直接查到？因为该字段只靠“文档里没写”来隐藏，没有做字段级授权。

### GraphQL 常见攻击面

- **字段级授权缺失**：隐藏字段仍可查询，或普通用户能读到管理员字段。
- **对象级授权缺失**：`node(id: "...")` 直接按全局 ID 取任意对象。
- **查询深度/复杂度滥用**：嵌套循环或别名炸弹耗尽服务端资源。
- **批量查询**：单请求携带多个操作，绕过基于请求数的限速。
- **别名绕过**：同一个敏感字段用多个别名重复请求，放大数据量或爆破。
- **注入**：把未校验的参数拼进解析器或数据库查询。
- **错误信息泄露**：建议关闭生产环境详细错误与调试页面。

### 防御

- 生产环境关闭内省，或仅对内部调试身份开放；上线前做 Schema 审查。
- 字段级与对象级授权都在 resolver 中强制执行，不依赖前端或字段隐藏。
- 限制查询深度、复杂度、别名数量与单请求操作数；对昂贵字段单独限流。
- 使用持久化查询白名单（persisted queries）与超时控制。
- 记录 GraphQL 操作名与查询指纹，便于审计与告警。

## API 网关与路径归一化

API 网关通常承担认证、限流与路由。如果网关和后端对 URL 的理解不一致，就可能出现鉴权绕过。典型场景：

- 网关检查原始路径是否以 `/public/` 开头；后端把 `/public/../admin/` 归一化为 `/admin/`。
- 网关只检查小写路径；后端路由大小写不敏感。
- 网关放行 `/api/`；后端把 `%2e%2e` 解码后跳出目录。
- 网关拦截 `/admin`；后端把 `/admin;foo` 或 `/admin/..;/` 当作 `/admin`。

断界 `gateway-bypass` 中，`/gw/public/health` 会被转发到 `/api/public/health`；把路径改成 `/gw/public/../admin/gateway-flag`，网关按前缀放行，后端归一化后落到 `/api/admin/gateway-flag`：

```bash
curl -s --path-as-is 'http://127.0.0.1:8401/gw/public/../admin/gateway-flag'
```

防御：网关与后端统一规范化流程；基于精确路由白名单而不是前缀；拒绝含 `..`、编码分隔符的路径；后端不把网关当唯一鉴权层。

## API 测试清单

- 拿到完整接口清单了吗？有没有旧版本、内部接口、GraphQL 端点？
- 每个接口是否做了对象级与功能级授权？
- 写接口是否存在额外字段被接受？
- 响应是否泄露内部字段、堆栈或调试信息？
- 是否有速率限制、分页上限、查询复杂度限制？
- 网关与后端的路径解析是否一致？

完成 `idor-profile`、`mass-assignment`、`graphql-introspection` 与 `gateway-bypass`，并在项目六中输出接口权限矩阵。

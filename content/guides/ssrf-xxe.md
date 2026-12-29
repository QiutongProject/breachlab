---
slug: ssrf-xxe
title: SSRF 与 XXE
order: 11
level: 3
minutes: 22
tags: SSRF, XXE, 云元数据, 内网, OOB
summary: SSRF 让服务器替攻击者发请求，XXE 让 XML 解析器读取外部资源。两者都能跨过网络边界，常与云凭证、内网服务组合成高危攻击链。
---

## SSRF：让服务器替你访问

服务端请求伪造（SSRF）发生在应用根据用户输入发起请求时。常见功能：图片抓取、URL 预览、Webhook、PDF 渲染、导入远程文件、代理接口。

### 先判断回显能力

- **回显型**：响应中包含远程内容 → 最直接，可直接读内网接口。
- **半回显**：只返回状态码、标题、长度、错误信息 → 可用于端口/主机探测。
- **盲 SSRF**：没有内容返回 → 需要带外（DNS/HTTP）与时间差判断。

### 打哪里

1. **本机服务**：`127.0.0.1`、`localhost`、`[::1]`、`0.0.0.0`。
2. **内网网段**：`10.0.0.0/8`、`172.16.0.0/12`、`192.168.0.0/16`。
3. **云元数据**：
   - AWS：`http://169.254.169.254/latest/meta-data/`（IMDSv1 可直接访问；IMDSv2 需要 PUT 获取 token）。
   - GCP：`http://metadata.google.internal/computeMetadata/v1/`，需 `Metadata-Flavor: Google`。
   - Azure：`http://169.254.169.254/metadata/instance?api-version=...`，需 `Metadata: true`。
4. **内部 API / 管理面板 / 数据库**：Redis、Elasticsearch、Docker API、Kubernetes API 等。
5. **文件协议**：`file:///etc/passwd`（若底层库支持）。

### 断界的两道 SSRF

`ssrf-internal` 中，内网接口只信任带有 `X-Starport-Gateway` 请求头的流量，而 `/api/ssrf/fetch` 代理会自动附带这个头：

```bash
curl -s -G 'http://127.0.0.1:8401/api/ssrf/fetch' \
  --data-urlencode 'url=http://127.0.0.1:8401/internal/ops/flag'
```

`ssrf-cloud` 更进一步：先通过 SSRF 读取 `/internal/cloud/meta`，拿到临时 `access_token`，再携带 `Authorization: Bearer <token>` 访问云控制面的 `/internal/cloud/secrets`。这就是云上 SSRF 的典型攻击链。

### 绕过与防御

常见过滤绕过：

- IP 表示法：`127.1`、`2130706433`、`0x7f000001`、`[::1]`、`localhost`。
- URL 解析差异：`http://evil.com@127.0.0.1/`、`http://127.0.0.1#@evil.com`、重定向跳转。
- 协议：`gopher://`、`dict://`、`file://`、`ldap://`。
- DNS 重绑定：第一次解析到外网、第二次解析到内网。

防御：

- 对目标做**解析后 IP 校验**，拒绝环回、私网、链路本地、组播等地址（包括 IPv6 映射）。
- 协议、域名、端口白名单；禁止跟随重定向，或每次重定向后重新校验。
- 出站流量经统一代理并做网络隔离；元数据服务使用 IMDSv2 并限制跳数。
- 业务进程不挂载高权限实例角色，凭证短有效期、最小权限。
- 不要只依赖字符串黑名单（`127.0.0.1`、`localhost`）——解析差异与编码会让黑名单失效。

## XXE：XML 外部实体

XML 允许在 DOCTYPE 中定义实体，实体可以引用外部资源：

```xml
<?xml version="1.0"?>
<!DOCTYPE data [<!ENTITY xxe SYSTEM "file:///etc/passwd">]>
<data>&xxe;</data>
```

解析器展开 `&xxe;` 时读取本地文件，若结果回显在响应中，就是回显型 XXE。断界 `xxe-import` 的虚拟文件根目录对应 `labs/target`，所以 payload 为：

```xml
<!DOCTYPE data [<!ENTITY xxe SYSTEM "file:///lab-secret/xxe-flag.txt">]>
<import><name>demo</name><note>&xxe;</note></import>
```

### XXE 的其他利用方式

- **SSRF**：`SYSTEM "http://127.0.0.1:8401/internal/ops/flag"` 让解析器访问内网（需解析器支持 HTTP）。
- **盲 XXE（OOB）**：参数实体 + 外部 DTD，把文件内容作为 URL 路径带到攻击者服务器。
- **拒绝服务**：Billion Laughs 实体递归扩展。
- **文件读取变体**：`php://filter`、UTF-16 编码、FTP 外带等。

### 防御

- 禁用 DOCTYPE 与外部实体解析；使用安全的解析器默认配置（如 Python 的 defusedxml、Java 中关闭 `external-general-entities` 与 `external-parameter-entities`）。
- 接受 JSON 优先于 XML；必须使用 XML 时做 Schema 校验与大小限制。
- 最小化解析服务的网络出站权限，降低 SSRF/XXE 的影响面。
- 不要把解析错误与实体展开结果直接回显给用户。

## 测试清单

- 哪些接口会发起服务端请求？能否控制 URL 的协议、主机、端口、路径？
- 过滤是字符串黑名单还是解析后校验？是否跟随重定向？
- 内网有哪些高价值目标（管理接口、元数据、数据库）？是否有可用的回显或带外通道？
- 哪些接口解析 XML / SVG / DOCX / XLSX？是否禁用 DOCTYPE 与外部实体？

完成 `ssrf-internal`、`xxe-import` 与 `ssrf-cloud`，并在项目五中画出完整的信任边界与攻击链。

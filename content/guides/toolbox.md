---
slug: toolbox
title: 工具链与命令速查
order: 18
level: 2
minutes: 18
tags: 工具链, 命令速查, 工作流, 自动化
summary: 工具不是能力本身，但正确的工具能让验证更快、更可复现。本文按渗透流程整理核心工具的选择原则、常用命令与避坑提示，完整命令见平台“工具”页。
---

## 先有方法，再选工具

工具解决的是效率问题，不是判断问题。选择工具前先明确：我要验证什么假设？输入是什么？成功/失败的判定标准是什么？是否会产生副作用？

一个好习惯是：**每个手工验证过的漏洞，都留下一个最小可复现命令或脚本**。它既是报告证据，也是后续自动化的基础。

## 按阶段选工具

| 阶段 | 任务 | 推荐工具 | 输出 |
| --- | --- | --- | --- |
| 侦察 | 端口与服务 | Nmap | 端口、版本、脚本结果 |
| 侦察 | 子域名与存活 | Subfinder、Httpx | 资产清单 |
| 侦察 | URL 与接口 | Katana、GAU、浏览器 DevTools | URL、JS 接口 |
| 侦察 | 目录与参数 | FFUF、Gobuster | 有效路径/参数 |
| 测试 | 手工改包 | Burp Suite、curl | 请求/响应证据 |
| 注入 | SQL 注入 | 手工 + sqlmap | 注入点、库表、数据证明 |
| 注入 | 命令注入 | 手工 + Commix | 命令输出 |
| 客户端 | XSS | 浏览器 + Dalfox | 执行证据 |
| 认证 | JWT | jwt_tool、hashcat | 伪造令牌 |
| 口令 | 离线破解 | hashcat、John | 明文口令 |
| 内网 | AD 枚举与利用 | BloodHound、NetExec、Impacket、Certipy | 路径、凭据、会话 |
| 移动 | APK 分析 | apktool、jadx、Frida、Objection | 组件、代码、Hook 结果 |
| 云原生 | 容器与 K8s | docker、kubectl、Trivy、kube-hunter | 配置风险与攻击路径 |
| 报告 | 证据与文档 | 报告工坊、Markdown、截图工具 | 交付报告 |

## curl：最值得练熟的工具

curl 是唯一一个你能完全控制每一个字节的工具。建议掌握：

```bash
# 会话
curl -c cookies.txt -b cookies.txt URL

# 请求头与 Cookie
curl -H 'X-Debug: true' -H 'Cookie: a=b' URL

# JSON / 表单 / 原始 Body
curl -H 'Content-Type: application/json' -d '{"a":1}' URL
curl -d 'a=1&b=2' URL
curl --data-urlencode 'q=<script>' URL
curl -X POST -H 'Content-Type: application/xml' --data-binary @payload.xml URL

# 文件上传
curl -F 'file=@avatar.html;type=image/png;filename=avatar.html' URL
curl -X POST -H 'Content-Type: image/png' --data-binary @avatar.html 'URL?filename=avatar.html'

# 保留原始路径
curl --path-as-is URL

# 代理到 Burp
curl -x http://127.0.0.1:8080 -k URL
```

注意：`-d` 默认把 `Content-Type` 设为 `application/x-www-form-urlencoded`；使用 `--data-binary` 可以保留换行与二进制内容；`-G` 会把 `--data-urlencode` 拼到查询串。

## Burp Suite：手工测试工作台

- **Proxy**：拦截并记录所有请求；按域名/路径过滤；把关键请求保存为文件交给 sqlmap。
- **Repeater**：逐字段测试输入，配合“Send to Repeater”与标签页对比。
- **Intruder**：批量枚举参数、目录、口令；注意社区版限速。
- **Decoder / Comparer**：编解码、对比响应差异。
- **Scanner**（Pro）：辅助发现，但结论必须人工确认。

## 自动化扫描器的正确位置

Nuclei、sqlmap、Dalfox、kube-hunter 等工具适合做“已知模式的筛查”，它们不能替代业务逻辑测试与手工验证。建议流程：

1. 手工信息收集与攻击面建模。
2. 用扫描器做一遍广谱筛查，记录候选。
3. 对每个候选手工验证、评估影响、留存证据。
4. 把新发现的模式沉淀为脚本或模板。

不要用高并发扫描代替理解；不要让自动化工具在未授权或生产环境上“全量跑”。

## 脚本能力：从会用到会写

渗透测试中常见的脚本任务：

- 解析 HTTP 响应并逐字符盲注（布尔/时间）。
- 计算/重签 JWT、构造 kid 路径穿越令牌。
- 并发请求验证竞态条件。
- 批量枚举 ID、目录、参数。
- 从日志、JS、备份文件中提取密钥与接口。

在断界中，`blind-sqli`、`jwt-kid`、`race-coupon` 与 `oauth-redirect` 的解题思路都给出了可直接运行的脚本。建议自己重写一遍，而不是复制粘贴：理解每一行在做什么，才能在真实环境里调整。

## 环境与隔离

- 本地保留一个专门的实验目录（如 `~/pentest-lab/`），按项目分文件夹保存请求、响应、截图与脚本。
- 每次测试前记录环境快照（版本、配置、网络）；测试后清理上传、临时账号与令牌。
- 使用 Git 管理自己的脚本与报告模板，但不要提交从目标获取的敏感数据。

## 工具页

平台“工具”页提供近 40 条命令与 Payload 速查，支持按分类筛选和搜索、一键复制。建议配合本指南使用：先理解流程，再查具体参数。

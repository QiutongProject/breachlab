---
slug: python-scripting
title: Python 渗透脚本编写实战
order: 19
level: 2
minutes: 45
tags: Python, 渗透脚本, requests, 自动化, 盲注, 并发
summary: 把手工验证过的漏洞变成可复现、可批量的 Python 脚本。从 requests 会话管理到盲注二分、JWT 伪造、并发竞态、SSRF 与 OAuth 利用链，配套 10 个可直接运行的脚本。
---

## 为什么学 Python 脚本

渗透测试里的“会工具”和“会写脚本”是两种能力：

- 工具负责常见场景，脚本负责**把这个目标上的具体发现验证清楚**；
- 报告里的证据需要可复现，脚本可以固定请求、参数和判定条件；
- 遇到工具不支持的接口、特殊编码、并发窗口或链式利用，脚本是扩展能力的底座。

写脚本前先记住三个边界：

1. **先有手工验证，再写自动化**。不理解请求就让脚本跑，只会批量制造噪声。
2. **只在自己拥有或明确授权的环境运行**。本指南所有脚本默认只访问本地靶场 `http://127.0.0.1:8401`。
3. **脚本不是免思考的答案**。把 `--base-url` 换成真实目标之前，先确认授权、范围和速率限制。

本指南配套 10 个可运行脚本，位于仓库 `scripts/python/` 目录；可配合实战项目“Python 渗透脚本工坊”逐项练习。

## 环境准备

```bash
python -m venv .venv
# Git Bash / Linux / macOS
source .venv/bin/activate
# Windows PowerShell
# .venv\Scripts\Activate.ps1

pip install -r scripts/python/requirements.txt
python scripts/python/01_recon.py
```

需要 Python 3.9+，唯一第三方依赖是 `requests`。公共的请求构造、登录、flag 提取在 `scripts/python/common.py` 中，学习时建议先读一遍这个文件。

## 1. requests 会话与可配置目标

最基础的两个原则：

- **用 `Session` 复用 Cookie**。登录后的会话保持靠 Cookie，手工拼接 Cookie 容易漏掉 `Path`、过期时间等细节。
- **把地址做成参数**。不要硬编码 `127.0.0.1:8401`，否则部署到 Docker 或真实服务器后脚本就失效。

`common.py` 里提供了统一的命令行参数：

```python
parser.add_argument("--base-url", default="http://127.0.0.1:8401")
parser.add_argument("--timeout", type=float, default=10.0)
parser.add_argument("--proxy", default=None)
parser.add_argument("--insecure", action="store_true")
```

一个最小请求模板：

```python
import requests

s = requests.Session()
s.trust_env = False  # 不让系统代理环境变量干扰本地靶场
r = s.get("http://127.0.0.1:8401/api/products",
          params={"category": "hardware"}, timeout=10)
print(r.status_code, r.json())
```

如果要用 Burp Suite 观察流量，传 `--proxy http://127.0.0.1:8080` 即可。不要把 `requests` 的 `verify=False` 当作习惯：只在本地自签名证书实验环境用 `--insecure`。

## 2. 信息收集：把观察变成结构化结果

关卡：[recon-backup](#/labs/recon-backup) · [http-debug](#/labs/http-debug) · [js-secret](#/labs/js-secret)

`scripts/python/01_recon.py` 演示了三种常见发现方式：

1. **robots.txt → 遗留目录 → 备份文件**：先从 `Disallow` 拿目录，再组合 `config.json`、`backup.zip` 等候选文件名；
2. **调试请求头**：同一接口加 `X-Debug: true` 后返回更多字段，关键是发现“响应随请求头变化”；
3. **前端 JS 泄露**：正则提取 `apiKey` 与 `configPreview`，再拿泄露的 Key 访问隐藏接口。

写这类脚本时注意：

- 用 `params=` 传查询参数，不要手工拼接字符串；
- 把“发现”打印出来，但不要把发现写成硬编码判断，例如不要写 `if "FLAG{" in text` 后才访问；
- 对目录/文件名枚举加并发上限与延迟，真实目标上尤其重要。

## 3. SQL 注入自动化

关卡：[sqli-union](#/labs/sqli-union) · [blind-sqli](#/labs/blind-sqli)

### UNION：先看响应结构

`02_sqli_union.py` 先请求正常分类，确认返回有哪些字段，再构造：

```sql
hardware' UNION SELECT 999, value, 0, name FROM secrets WHERE name='union_flag' -- 
```

关键不是记住这条 Payload，而是理解：

- 原查询有几列、哪些列会回显；
- `-- ` 注释掉原 SQL 的后半段；
- 通过 `requests.get(..., params={"category": payload})` 让库负责 URL 编码，而不是自己拼 `%20`。

### 布尔盲注：把“回显”变成“问答”

`03_sqli_blind.py` 展示了完整的二分法：

```python
while low < high:
    middle = (low + high) // 2
    if oracle.greater("length((SELECT value FROM secrets WHERE name='blind_flag'))", middle):
        low = middle + 1
    else:
        high = middle
```

先用 `length()` 求出长度，再逐位求 `unicode(substr(..., pos, 1))`。以 ASCII 范围 32–126 为例，每个字符只需 7 次请求；脚本会统计请求数，方便评估真实目标的噪声和时间成本。

工程提醒：

- 真实目标加 `--delay 0.2` 甚至更大，并为失败请求做有限重试；
- 把“真/假”的判定封装成函数，避免散落的 `if`；
- 脚本输出只保存必要证据，不要把整页 HTML 全部打印到终端。

## 4. JWT：签名不是保护，校验才是

关卡：[jwt-weak](#/labs/jwt-weak) · [jwt-kid](#/labs/jwt-kid)

`04_jwt_forge.py` 用标准库完成：

- base64url 编解码；
- HMAC-SHA256 签名；
- 构造管理员 payload；
- 弱密钥（默认 `starport2024`）与 `kid: ../public/robots.txt` 两种路径。

核心代码非常短：

```python
signing_input = f"{b64url(header)}.{b64url(payload)}"
sig = hmac.new(key, signing_input.encode(), hashlib.sha256).digest()
token = signing_input + "." + b64url(sig)
```

需要掌握的知识点：

- 先解码原始 JWT 的 header/payload，不要上来就伪造；
- 弱密钥可以先用字典/手工猜测验证，成功后再脚本化；
- `kid` 是服务端用来选密钥的字段，未过滤路径就会变成任意文件读取/密钥注入；
- 伪造的 payload 至少要满足服务端校验的 `alg`、`role`、`exp` 等字段。

## 5. 并发与竞态：让请求同时到达

关卡：[race-coupon](#/labs/race-coupon)

竞态不是“多开几个线程”这么简单。关键点是：

1. **对齐起跑线**：用 `threading.Barrier` 让所有线程在发请求前等待；
2. **线程隔离**：`requests.Session` 不保证线程安全，复杂场景下每个线程用独立连接更稳妥；
3. **判定窗口**：观察余额/状态响应，而不是只看 HTTP 状态码。

`05_race_coupon.py` 的核心：

```python
barrier = threading.Barrier(args.workers)

def redeem(index):
    barrier.wait(timeout=10)
    return requests.post(url, json={"coupon": "WELCOME100"},
                         headers=headers, timeout=10)
```

练习时把 `--workers` 从 2 调到 12，观察成功次数和余额变化；再思考真实系统为什么需要数据库原子条件更新/唯一约束，而不是应用层“先查后写”。

## 6. SSRF 与 OAuth：把单点漏洞串成链

关卡：[ssrf-cloud](#/labs/ssrf-cloud) · [oauth-redirect](#/labs/oauth-redirect)

### SSRF 云元数据链

`06_ssrf_cloud_chain.py`：

1. 请求 `/api/ssrf/fetch?url=http://127.0.0.1:8401/internal/cloud/meta`；
2. 从响应 `body` 里解析临时 token；
3. 带 `Authorization: Bearer <token>` 访问 `/internal/cloud/secrets`。

这里要分清两个地址：

- `--base-url` 是你（攻击者浏览器/脚本）访问的靶场入口；
- `--internal-base` 是 SSRF 代理在**服务端内部**访问的地址。

容器部署时即使 `--base-url` 是公网域名，`--internal-base` 仍可能是 `http://127.0.0.1:8401`。

### OAuth 授权码劫持

`07_oauth_chain.py` 先以管理员登录，再访问：

```text
/oauth/authorize?client_id=portal&response_type=code&state=python-lab
  &redirect_uri=http://127.0.0.1:8401/open?to=/oauth/leak
```

宽松的 `redirect_uri` 前缀校验让 `/open?to=/oauth/leak` 成为合法 redirect，随后 `/open` 又允许站内跳转到泄露页。脚本用 `allow_redirects=False` 逐步观察 302，而不是让库自动把整条链跟完——这是写利用链脚本时很重要的调试习惯。

## 7. CSRF、反序列化与原始路径

关卡：[csrf-email](#/labs/csrf-email) · [deserialization](#/labs/deserialization) · [gateway-bypass](#/labs/gateway-bypass)

### CSRF：脚本只负责生成 PoC

`08_csrf_poc.py` 生成一个自动提交的 HTML 表单；真正的 CSRF 必须由已登录受害者的浏览器发出：

- 同主机不同端口（`127.0.0.1:8000` → `127.0.0.1:8401`）属于同站，`SameSite=Lax` 不会拦截跨源 POST；
- 若部署在公网，需要和靶场同一父级域名的页面来托管 PoC；
- 控制台已内置 `/lab/csrf-attacker.html`，生产部署时它也是 CSRF 关卡的实际利用页面。

### 反序列化 RCE

`09_deser_rce.py` 发送 `_$$ND_FUNC$$_` 载荷，通过 `fs` 在靶场进程内读取文件，再用 HTTP 请求把结果写入 `/api/deser/exfil`，最后轮询 `/api/deser/inbox`。这类脚本的重点是：

- 记住 payload 的触发字段（这里是 JSON 的 `profile`）；
- 外带地址通常应使用内部地址，不要假设反弹到公网；
- 给轮询设置总超时，避免脚本永久挂起。

### 原始路径绕过

`10_gateway_bypass.py` 说明了客户端库的“善意规范化”会破坏测试：

- `requests` 默认会把 `/gw/public/../admin/gateway-flag` 规范化，导致绕过失败；
- 脚本改用 `http.client` 直接发送原始路径；
- 还有 `%2e%2e` 编码版本，使用 `--encoded` 切换。

这一课同样适用于 curl：`curl --path-as-is` 才能保留 `..`。

## 8. 把脚本写成可复用的工具

一个合格的渗透脚本至少应包含：

- **参数化**：目标、超时、并发、代理、凭据通过 `argparse` 传入；
- **明确的成功判定**：不要用“脚本没报错”代表成功；
- **错误处理**：超时、非 JSON 响应、非 2xx 要给出可读信息；
- **速率控制**：并发和延迟可配置，默认可控；
- **最小输出**：保留关键证据，避免泄露不必要的响应全文；
- **无硬编码 flag**：脚本应当从服务器响应中提取证据，而不是把答案写进代码；
- **可复现**：在报告里记录命令、目标、时间和结果。

推荐命令形态：

```bash
python scripts/python/03_sqli_blind.py --base-url http://127.0.0.1:8401 --delay 0.2
python scripts/python/04_jwt_forge.py --mode weak
python scripts/python/05_race_coupon.py --workers 12
python scripts/python/08_csrf_poc.py --serve 8000
```

## 9. 课后练习

1. 读 `common.py`，思考为什么 `new_session` 要设置 `trust_env = False`。
2. 给 `01_recon.py` 增加 `--json` 输出选项，把发现整理成结构化 JSON。
3. 给 `03_sqli_blind.py` 增加重试与指数退避，统计失败请求数。
4. 修改 `04_jwt_forge.py`，从常见弱密钥列表读取候选密钥并自动验证。
5. 把 `05_race_coupon.py` 改成 `--workers` 可配，并观察 2/6/12 的结果差异。
6. 用 `08_csrf_poc.py --serve 8000` 托管一个 PoC 页面，解释为什么它只能在已登录且同站的浏览器里起作用。
7. 完成“Python 渗透脚本工坊”实战项目，把脚本输出整理成一份可复现的测试记录。

## 10. 运行与验证脚本

```bash
# 本机验证全部 10 个脚本（使用隔离端口，不污染学习进度）
npm run test:python
```

脚本目录的更多说明与对应关卡清单见 `scripts/python/README.md`。

## 安全与合规提醒

本指南的脚本包含 SQL 注入、JWT 伪造、竞态、SSRF、反序列化 RCE 等真实利用代码。请仅在本机靶场或你已获得书面授权的范围内使用；不要将 `--base-url` 改为未授权目标，也不要把并发/盲注脚本直接用于生产系统。

# 断界 BreachLab

[English (default)](README.md) | **简体中文**

从初学到专业全等级覆盖的**本地渗透测试实训靶场**。它把“课程指南 → 分层靶场 → 工具速查 → 实战项目 → 报告工坊”串成一个闭环：启动后即可在本机完成 28 个真实可打的漏洞关卡、学习 18 篇指南、完成独立的 Python 脚本学习模块、推进 11 个实战项目，并导出可交付的 Markdown 渗透测试报告。

- 控制台：`http://127.0.0.1:8400`
- 漏洞靶场（模拟企业门户“星港科技”）：`http://127.0.0.1:8401`
- 所有服务只监听 `127.0.0.1`；除 `playwright-core`（仅浏览器测试使用）外没有运行时 npm 依赖。
- 版本记录：[CHANGELOG.md](CHANGELOG.md)。

## 内容总览

| 模块 | 数量 | 说明 |
| --- | ---: | --- |
| 内置关卡 | 28 | 4 个等级 × 7 关，覆盖 10 个能力分类，100–500 XP/关，共 7,750 XP |
| 内置指南 | 18 篇 | 约 4.4 万字，从 HTTP 基础到内网、云原生、移动端与报告写作 |
| Python 脚本模块 | 10 课时 + 脚本工坊 | 独立入口（`#/python`）、独立目录/进度、浏览器内脚本编辑器与运行历史（`#/python/workspace`），20 XP/课时 |
| 实战项目 | 11 个 | 44 个里程碑，内置靶场与扩展环境结合，共 1,100 XP |
| 工具速查 | 38 条 | 侦察、Web、认证口令、后渗透、移动逆向、云原生与 Payload 速查 |
| 学习激励 | 6 级军衔 | 见习探员 → 初级安全工程师 → 渗透测试工程师 → 高级渗透测试工程师 → 安全专家 → 首席安全顾问（总经验 9,410 XP） |

### 四个等级

| 等级 | 主题 | 目标 | 关卡 |
| --- | --- | --- | ---: |
| L1 启蒙 | Web 安全基础 | 像测试者一样观察：信息收集、HTTP 头、弱口令、越权、路径穿越、反射型 XSS、前端密钥 | 7 |
| L2 初阶 | Web 渗透核心 | 把输入变成入口：SQL 注入（登录绕过 + UNION）、CSRF、上传、命令注入、JWT、存储型 XSS | 7 |
| L3 进阶 | 服务端与业务逻辑 | 从单点走向利用链：SSRF、XXE、SSTI、竞态、原型污染、批量赋值、GraphQL 内省 | 7 |
| L4 专业 | 高级利用与综合对抗 | JWT kid 路径穿越、布尔盲注、反序列化 RCE、云元数据链、CI 供应链、OAuth 授权码劫持、网关路径归一化绕过 | 7 |

### 28 个内置关卡

| 等级 | 关卡 ID | 名称 | 分类 | XP | 入口 |
| --- | --- | --- | --- | ---: | --- |
| L1 | `recon-backup` | 被遗忘的备份文件 | 信息收集 | 100 | `/robots.txt` → `/legacy/backup-2024/config.json` |
| L1 | `http-debug` | 隐藏的调试响应头 | 信息收集 | 100 | `/api/status` |
| L1 | `weak-password` | 管理员弱口令 | 认证与会话 | 100 | `/login` |
| L1 | `idor-profile` | 越权查看管理员资料 | API 安全 | 150 | `/api/users/1001` |
| L1 | `dir-traversal` | 文档中心的路径穿越 | 文件与执行 | 150 | `/docs/download` |
| L1 | `xss-reflected` | 搜索框里的反射型 XSS | 客户端 | 150 | `/search` |
| L1 | `js-secret` | 前端源码里的 API 密钥 | 信息收集 | 150 | `/assets/target.js` |
| L2 | `sqli-login` | SQL 注入绕过登录 | 注入 | 200 | `/api/login` |
| L2 | `sqli-union` | UNION 注入读取 secrets 表 | 注入 | 250 | `/api/products` |
| L2 | `csrf-email` | CSRF 悄悄改绑邮箱 | 客户端 | 200 | 控制台 `/lab/csrf-attacker.html` |
| L2 | `upload-html` | MIME 绕过上传 HTML | 文件与执行 | 250 | `/upload` |
| L2 | `command-injection` | 运维诊断台的命令注入 | 文件与执行 | 250 | `/api/ops/ping` |
| L2 | `jwt-weak` | JWT 弱密钥伪造管理员 | 认证与会话 | 250 | `/api/jwt/login` |
| L2 | `stored-xss` | 工单系统里的存储型 XSS | 客户端 | 250 | `/tickets` |
| L3 | `ssrf-internal` | SSRF 访问内网运维接口 | 服务端 | 300 | `/api/ssrf/fetch` |
| L3 | `xxe-import` | XXE 读取服务器文件 | 服务端 | 300 | `/api/xxe/import` |
| L3 | `ssti-preview` | 模板预览里的 SSTI | 注入 | 300 | `/template` |
| L3 | `race-coupon` | 优惠券竞态条件 | 业务逻辑 | 350 | `/wallet` |
| L3 | `prototype-pollution` | 原型污染变成管理员 | 高级利用 | 350 | `/api/settings/merge` |
| L3 | `mass-assignment` | 资料更新的批量赋值提权 | API 安全 | 300 | `/api/profile/update` |
| L3 | `graphql-introspection` | GraphQL 内省发现隐藏字段 | API 安全 | 300 | `/graphql` |
| L4 | `jwt-kid` | JWT kid 路径穿越签名伪造 | 认证与会话 | 400 | `/api/jwt-kid/login` |
| L4 | `blind-sqli` | 布尔盲注提取隐藏 Flag | 注入 | 400 | `/api/products` |
| L4 | `deserialization` | 不安全反序列化到命令执行 | 高级利用 | 450 | `/api/deser/import` |
| L4 | `ssrf-cloud` | SSRF 云元数据到临时凭证 | 服务端 | 500 | `/api/ssrf/fetch` |
| L4 | `ci-token` | 源码备份泄露 CI 部署令牌 | 云原生与供应链 | 400 | `/static/backup/app-config.js.bak` |
| L4 | `oauth-redirect` | OAuth 授权码劫持 | 认证与会话 | 450 | `/oauth/authorize` |
| L4 | `gateway-bypass` | API 网关路径归一化绕过 | 高级利用 | 400 | `/gw/public/health` |

每关包含：任务简报、目标、入口与演示账号、三层提示、完整解题思路（含可复制命令）、Flag 提交、笔记、OWASP/CWE 映射、影响与修复建议、关联指南与工具。Flag 只保存在服务端，前端接口不会下发。

### 18 篇内置指南

| 编号 | 指南 | 等级 | 核心内容 |
| ---: | --- | --- | --- |
| 1 | 学习地图与等级标准 | L1 | 四个等级、八周计划、学习循环与“真的会了”的标准 |
| 2 | 渗透测试方法论与流程 | L1 | 授权与范围、PTES 六阶段、证据标准、严重级别、善后 |
| 3 | 信息收集与攻击面测绘 | L1 | 被动/主动收集、JS 分析、robots.txt、资产表 |
| 4 | HTTP 协议与 Web 架构基础 | L1 | 请求/响应、Cookie 与 SameSite、CORS、curl、信任边界 |
| 5 | 客户端安全：XSS、CSRF 与 CORS | L1 | 输出上下文、CSP、CSRF Token、CORS 错误配置、点击劫持 |
| 6 | SQL 注入：从入门到盲注 | L2 | 注入分类、UNION、布尔盲注、sqlmap、方言差异、参数化 |
| 7 | 文件漏洞：上传、下载与路径遍历 | L2 | 路径遍历、LFI、上传校验绕过、第二跳、防御 |
| 8 | 认证、会话与 JWT / OAuth | L2 | 口令攻击、会话、JWT 缺陷（弱密钥/kid）、OAuth 授权码流程 |
| 9 | 访问控制与业务逻辑漏洞 | L2 | IDOR/BOLA、批量赋值、竞态、业务规则测试 |
| 10 | 命令注入、SSTI 与反序列化 | L3 | 三类 RCE 的入口、利用、绕过与防御 |
| 11 | SSRF 与 XXE | L3 | 回显/盲打、云元数据、绕过与解析器加固 |
| 12 | API 安全与 GraphQL | L3 | REST API 风险矩阵、GraphQL 内省与字段授权、网关归一化 |
| 13 | 原型污染、竞态与网关绕过 | L3 | 原型链污染、TOCTOU、缓存/代理层绕过、攻击链思维 |
| 14 | 内网、AD 与云原生安全 | L4 | AD 攻击面、容器与 K8s、云 IAM、CI/CD 供应链 |
| 15 | 移动端应用安全测试 | L4 | APK 静态分析、代理抓包、证书固定、Frida、本地存储、MASVS |
| 16 | 报告、评级与职业路径 | L4 | 六段式发现、CVSS、修复建议、攻击链叙事、职业成长 |
| 17 | OWASP Top 10 2021 对照手册 | L2 | 十类风险 × 代表关卡 × 测试提示 × 修复 |
| 18 | 工具链与命令速查 | L2 | 按阶段选工具、curl/Burp 工作流、自动化边界、脚本能力 |

### 11 个实战项目

| 项目 | 等级 | 类型 | 重点 |
| --- | --- | --- | --- |
| 攻击面测绘与信息泄露审计 | L1 | 内置靶场 | 资产表、信息泄露发现表、风险摘要 |
| Web 基础漏洞实战：从发现到取证 | L1 | 内置靶场 | 越权/穿越/XSS 的规范记录与阶段报告 |
| 认证与会话安全专项 | L2 | 内置靶场 | 弱口令、SQLi 登录绕过、JWT、CSRF 与加固清单 |
| 文件与命令执行漏洞专项 | L2 | 内置 + 扩展 | MIME 绕过、路径穿越、命令注入、DVWA 对照 |
| 服务端漏洞链：SSRF → 云元数据 → 数据窃取 | L3 | 内置靶场 | SSRF、XXE、反序列化与分跳阻断 |
| 业务逻辑与 API 安全审计 | L3 | 内置靶场 | 批量赋值、GraphQL、竞态、原型污染、OAuth |
| 企业内网综合演练（Active Directory） | L4 | 扩展环境 | GOAD 实验域：枚举、Kerberoasting、横向、检测映射 |
| 云原生与 CI/CD 供应链安全演练 | L4 | 内置 + 扩展 | 内置 ci-token + Kubernetes Goat 场景 |
| 移动应用渗透与客户端分析 | L4 | 扩展环境 | InsecureShop / AndroGoat / DIVA + Frida |
| 红队综合评估与报告答辩 | L4 | 内置靶场 | 48 小时综合闯关、攻击链、最终报告与答辩 |
| Python 渗透脚本工坊 | L2 | 内置靶场 | 运行并扩展 10 个脚本：requests、SQLi 自动化、JWT、竞态、SSRF/OAuth 链与报告 |

## 快速开始

环境要求：**Node.js ≥ 22.5**（使用内置 `node:sqlite`），推荐 Node 24。已在 Windows 11 + Node 24.22.1 上完整验证；Linux/macOS 同样可运行。

```bash
git clone https://github.com/QiutongProject/breachlab.git
cd breachlab
npm start
# 打开 http://127.0.0.1:8400
```

如果已经下载了本目录，直接在本目录执行 `npm start` 即可。

运行时无需安装任何依赖；`npm install` 只用于安装测试用的 `playwright-core`。

首次打开后：

1. 在总览页点击“继续下一关”，或进入“学习路径”按等级推进。
2. 每关先看任务简报，自己尝试；需要时逐条揭示提示；实在卡住再展开“解题思路”。
3. 从靶场页面或命令行取得 flag，回到关卡页提交，自动获得 XP 并解锁报告中的发现。
4. 在“知识库”读对应指南，在“实战项目”里完成里程碑，在“报告工坊”导出 Markdown。

命令行默认使用 **Git Bash / WSL / Linux / macOS 终端**。Windows PowerShell 中 `curl` 可能是 `Invoke-WebRequest` 的别名，建议直接用 Git Bash。

### 常用命令

```bash
npm start             # 启动控制台（8400）与漏洞靶场（8401）
npm run verify        # 隔离端口启动一套服务，真实执行并提交全部 28 个关卡，验证报告导出
npm run test:ui       # 用真实 Chrome 跑浏览器端到端冒烟测试
npm run test:python   # 在隔离靶场上运行全部 10 个 Python 教学脚本
npm test              # 依次运行 verify 与 UI 两项（Python 测试单独运行）
```

`npm run verify` 不会修改 `data/progress.json`：它使用随机端口与临时进度文件，测试结束后自动清理。

## Python 脚本独立学习模块

Python 脚本教学是**独立学习模块**，不混入通用指南：它有独立的侧边栏入口（**Python 脚本**，路由 `#/python`）、10 个课时的独立目录、按课时记录的进度（每课 20 XP）和关联靶场链接。知识库保持 18 篇指南；配套还有实战项目《Python 渗透脚本工坊》和 `scripts/python/` 下的 10 个可运行脚本。

启动控制台时会自动检查 Python 运行时和 `requests` 依赖，把结果写入启动日志、`/healthz` 以及模块页面的环境面板；检测失败时会在启动日志与页面中给出安装命令，课时内容仍可阅读。模块页面的“重新检查”按钮（或 `/api/python/status`）可以重新执行检查。脚本默认目标为本地靶场，需要 Python 3.9+，唯一第三方依赖是 `requests`。

### 脚本工坊（`#/python/workspace`）

模块内置浏览器内的**脚本工坊**：

- 支持新建、编辑名称/代码、保存、运行和删除多条脚本；脚本以真实 `.py` 文件保存在进度目录（`python-scripts/<id>.py`，Docker 中为 `/app/state/python-scripts/`）；
- Node 会解析可用的 Python 解释器（项目 `.venv`、`python3`、`python` 或 `py -3`），为选中的脚本启动子进程；
- stdout / stderr 通过 NDJSON 流式实时返回，页面显示退出码、耗时、超时和错误信息；
- 运行记录保存在进度目录的 `python-runs.json`（保留最近 100 次），包含代码快照、stdout、stderr、退出码、耗时与提取出的 `FLAG{...}`；
- 历史面板显示每次运行及其返回的 flag，详情可查看输出、错误与当时运行的代码；
- 接口：`GET/POST /api/python/scripts`、`GET/PUT/DELETE /api/python/scripts/:id`、`POST /api/python/scripts/:id/run`、`GET /api/python/runs`、`GET /api/python/runs/:id`。

用户脚本以仓库根目录为工作目录，`BREACHLAB_TARGET_URL` 指向内部靶场（通常 `http://127.0.0.1:8401`），`scripts/python` 加入 `PYTHONPATH`。默认单次运行超时 30 秒（可用 `PYTHON_RUN_TIMEOUT_MS` 调整，范围 1–300 秒），每路输出上限 200 KB。Docker 镜像已内置 Python 3 与 `requests`。

```bash
python -m venv .venv
# Git Bash / WSL / Linux / macOS
source .venv/bin/activate
# Windows PowerShell：.venv\Scripts\Activate.ps1

pip install -r scripts/python/requirements.txt
python scripts/python/01_recon.py
python scripts/python/03_sqli_blind.py --delay 0.2
python scripts/python/04_jwt_forge.py
python scripts/python/05_race_coupon.py --workers 12
python scripts/python/06_ssrf_cloud_chain.py
python scripts/python/07_oauth_chain.py
```

| 脚本 | 对应关卡 | 教学重点 |
| --- | --- | --- |
| `01_recon.py` | recon-backup / http-debug / js-secret | robots.txt → 备份文件、调试请求头、前端 JS 密钥 |
| `02_sqli_union.py` | sqli-union | 先确认响应结构再 UNION 提取 |
| `03_sqli_blind.py` | blind-sqli | 布尔盲注 + 二分法，统计请求次数 |
| `04_jwt_forge.py` | jwt-weak / jwt-kid | base64url、HMAC-SHA256、弱密钥与 kid 路径穿越 |
| `05_race_coupon.py` | race-coupon | threading.Barrier 对齐并发请求 |
| `06_ssrf_cloud_chain.py` | ssrf-cloud | 元数据 → token → 密钥链；区分内外部地址 |
| `07_oauth_chain.py` | oauth-redirect | redirect_uri 滥用、code 泄露、换 token |
| `08_csrf_poc.py` | csrf-email | 生成自动提交表单的 CSRF PoC（需浏览器配合） |
| `09_deser_rce.py` | deserialization | 反序列化载荷与外带收件箱轮询 |
| `10_gateway_bypass.py` | gateway-bypass | 用 http.client 发送原始路径，绕过客户端规范化 |

所有脚本均支持 `--base-url`（Docker 或远程部署时使用）、`--timeout`、`--proxy`（Burp Suite 抓包）和 `--insecure`；`06` 与 `09` 额外支持 `--internal-base`（服务端内部访问靶场的地址，容器中通常是 `http://127.0.0.1:8401`）。更多说明见 `scripts/python/README.md`。

## Docker 与真实服务器部署

仓库已经包含可直接构建的容器镜像定义：基于 `node:24-alpine`，单个容器内同时运行控制台（8400）与漏洞靶场（8401），以非 root 的 `node` 用户运行，内置 BusyBox `ping` 以及 Python 3 + `requests`，学习进度、用户脚本与运行历史写入 `/app/state`（命名卷：进度在 `/app/state/progress.json`，用户脚本在 `/app/state/python-scripts/`）。`/app/data` 下的源码数据保留在镜像内，升级镜像时会更新关卡、指南与项目，不会覆盖学习进度或已保存脚本。

### 方案 A：直接暴露 HTTP 端口（最快）

```bash
cp .env.example .env
# 编辑 .env，例如在云服务器上：
#   CONTROL_PUBLIC_URL=http://203.0.113.10:8400
#   TARGET_PUBLIC_URL=http://203.0.113.10:8401
#   BIND_ADDR=0.0.0.0
docker compose up -d --build
docker compose logs -f breachlab
```

浏览器打开 `http://<服务器IP>:8400`。记得在防火墙/安全组放行 TCP 8400 与 8401。

`CONTROL_PUBLIC_URL` 与 `TARGET_PUBLIC_URL` 是**浏览器访问时使用的地址**，会被注入到关卡入口、解题命令、指南 HTML 和 CSRF 攻击页面。如果保留默认的 `127.0.0.1`，远程浏览器会被指向访问者自己的本机。SSRF 关卡的 `url=` 内部目标仍保持容器内的 `127.0.0.1:8401`；需要用令牌访问的 `/internal/cloud/secrets` 步骤则使用对外靶场地址。

### 方案 B：Caddy 自动 HTTPS 反向代理（真实服务器推荐）

1. 把两个域名的 A/AAAA 记录解析到服务器，例如 `lab.example.com` 与 `target.example.com`。两个域名必须是**同一个父级域名**的子域名，这样 CSRF 关卡的跨子域表单才能携带 `SameSite=Lax` 会话 Cookie。
2. 在防火墙/安全组放行 TCP 80、443（以及 UDP 443，用于 HTTP/3）。
3. 配置并启动：

```bash
cp .env.example .env
# 编辑 .env：
#   CONTROL_DOMAIN=lab.example.com
#   TARGET_DOMAIN=target.example.com
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml ps
```

浏览器打开 `https://lab.example.com`。Caddy 会自动申请与续期 TLS 证书，把控制台域名反代到 `breachlab:8400`、把靶场域名反代到 `breachlab:8401`，应用端口不在宿主机上公开。OAuth 关卡会用 `https://<TARGET_DOMAIN>` 校验 `redirect_uri`；OAuth、SSRF 与 CSRF 关卡都能通过反向代理正常工作。

### 数据、日志与运维

```bash
docker compose ps                     # 服务状态（含健康检查）
docker compose logs -f breachlab      # 应用日志
docker compose restart breachlab      # 重启
docker compose down                   # 停止，保留数据卷
docker compose down -v                # 停止并删除进度数据卷
docker cp breachlab:/app/state/progress.json ./progress-backup.json  # 备份学习进度

# 在运行中的容器里执行隔离端口的 28 关完整验证
docker exec breachlab node scripts/verify-labs.js
```

容器说明：

- 没有 `.env` 时，`docker compose up -d` 只把端口绑定到 `127.0.0.1`，公开地址默认为 `http://127.0.0.1:8400/8401`，适合本机 Docker 测试。
- 镜像不内置 Chrome，容器内的存储型 XSS 审核机器人会使用确定性的 DOM 事件模拟兜底；如果希望真实无头浏览器执行，可基于本镜像安装 Chrome 并设置 `CHROME_PATH`。
- 镜像已内置 Python 3 与 `requests`，因此脚本工坊和启动环境检查在容器内也可直接使用；宿主机上仍可按 `README` 的方式对远程靶场运行 `scripts/python/*.py`。
- 镜像已通过 `docker build`、`docker compose up -d` 健康检查，并在容器内完整运行 `node scripts/verify-labs.js` **30 / 30 通过**（28 关 + 控制面 + 计分）；`deploy/Caddyfile` 也已通过 `caddy validate`。
- 本项目故意包含 RCE 级练习关卡，容器化只能限制影响范围，不能让一个故意脆弱的服务安全地暴露在任意公网上。请通过防火墙白名单、VPN 或带认证的网关限制访问；不要直接放在不可信的公网主机上。

## 怎么用这个靶场

- **先尝试，再看答案**：每关有 3 层递进提示；解题思路默认折叠。直接展开也能学，但先试 10–15 分钟记忆更深。
- **写三行笔记**：在关卡页记录“根因 / 利用关键 / 修复动作”。通关后，笔记会作为“测试记录”进入报告。
- **报告工坊**：已通关关卡会自动成为发现，按严重级别排序；可以逐条排除、编辑测试人员/范围/管理层摘要，并实时预览。留空摘要会根据发现自动生成；导出为 `breachlab-report-<日期>.md`。
- **军衔与进度**：关卡按难度给 100–500 XP；读完一篇指南 +20 XP；完成一个项目里程碑 +25 XP。总经验决定军衔，页面显示下一军衔所需 XP。
- **重置**：设置页“重置学习数据”会清空通关、已读、里程碑、笔记与报告草稿，保留你的显示名称；也可以停止服务后删除 `data/progress.json`。

## 目录结构

```text
breachlab/
├── server.js                     # 控制台 HTTP 服务 + API + 启动靶场
├── package.json
├── Dockerfile                    # 单容器镜像（控制台 + 靶场，非 root node 用户）
├── docker-compose.yml            # 直接端口映射部署
├── docker-compose.prod.yml       # Caddy 自动 HTTPS 反向代理部署
├── deploy/Caddyfile              # 控制台与靶场双域名反代配置
├── .env.example                  # 部署环境变量模板
├── docker-compose.external.yml   # 可选扩展环境（Juice Shop / DVWA / WebGoat）
├── data/
│   ├── labs.js                   # 28 个关卡的元数据、解法、flag（仅服务端）
│   ├── projects.js               # 11 个实战项目与 44 个里程碑
│   ├── tools.js                  # 38 条工具命令与 Payload 速查
│   └── progress.json             # 学习进度（首次运行时生成）
├── content/guides/*.md           # 18 篇 Markdown 指南（加载时渲染为 HTML）
├── content/python/*.md           # 10 个独立 Python 课时页面（不属于通用指南）
├── lib/
│   ├── markdown.js               # 轻量 Markdown 渲染器（代码块、表格、目录）
│   ├── guides.js                 # 指南加载与 frontmatter 解析
│   ├── python-module.js          # Python 独立模块的课时加载与目录
│   ├── python-env.js             # Python 与 requests 检测/解释器解析
│   ├── python-scripts.js         # 用户脚本 CRUD 与运行历史持久化
│   ├── python-runner.js          # 启动 Python、流式转发输出与结束事件
│   ├── progress.js               # 进度/XP/军衔/项目/Python/报告状态
│   └── report.js                 # Markdown 报告生成
├── labs/target/
│   ├── server.js                 # 星港科技漏洞靶场（全部 28 个关卡的实现）
│   ├── public/                   # 门户静态资源、robots.txt、备份、配置
│   ├── docs/ · keys/ · lab-secret/ · uploads/
├── public/
│   ├── index.html · styles.css · app.js
│   ├── fonts/                    # 自托管 Public Sans 与 JetBrains Mono
│   └── lab/csrf-attacker.html    # CSRF 攻击页面
└── scripts/
    ├── verify-labs.js            # 28 关 + 控制面端到端验证
    ├── verify-python.js          # 10 个教学脚本 + 脚本工坊端到端验证
    ├── ui-smoke.js               # 浏览器端到端冒烟测试
    └── python/
        ├── README.md · requirements.txt · common.py
        └── 01_recon.py … 10_gateway_bypass.py   # 10 个 Python 教学脚本
```

## 架构与数据流

```text
浏览器
  │  http://127.0.0.1:8400  （控制台 SPA + /api/*）
  ▼
控制台 server.js ───────────────► data/progress.json（原子写入）
  │  /api/bootstrap（剥离 flag）
  │  /api/labs/:id/submit（校验 flag、计分）
  │  /api/report/export（生成 Markdown）
  │
  └── 同进程启动 ──► 漏洞靶场 127.0.0.1:8401（星港科技门户 + 全部漏洞场景）
```

- **Flag 不下发**：`/api/bootstrap` 对每个关卡做 `{ flag, ...rest }` 剥离，只有提交接口在服务端比对。
- **关卡实现独立**：所有漏洞场景在 `labs/target/server.js` 内，通过真实 HTTP 路由暴露；SQLite 使用内存库，重启即重置靶场数据（进度保存在控制台侧，不受影响）。
- **存储型 XSS 审核机器人**：优先用本机无头 Chrome/Edge 真实打开审核页并执行 Payload；找不到浏览器时退化为“DOM 事件模拟”，保证离线可用。
- **对外地址可配置**：容器或反向代理部署时通过 `CONTROL_PUBLIC_URL` / `TARGET_PUBLIC_URL` 注入浏览器可见地址，关卡入口、解题命令、指南 HTML 与 CSRF 攻击页会按部署地址输出；SSRF 的内部 `url=` 目标保持在容器内。
- **外部环境可选**：`docker-compose.external.yml` 只声明三个开源靶场并绑定 `127.0.0.1`，不随项目分发镜像；需要网络拉取。

## 配置项

| 环境变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` | `8400` | 控制台监听端口 |
| `TARGET_PORT` | `8401` | 漏洞靶场监听端口 |
| `BIND_HOST` | `127.0.0.1` | 两个服务的监听地址；容器内使用 `0.0.0.0` |
| `CONTROL_PUBLIC_URL` | `http://127.0.0.1:${PORT}` | 浏览器访问控制台使用的地址（用于关卡/指南链接与 CSRF 攻击页） |
| `TARGET_PUBLIC_URL` | `http://127.0.0.1:${TARGET_PORT}` | 浏览器访问靶场使用的地址，也用于 OAuth `redirect_uri` 校验 |
| `TARGET_INTERNAL_URL` | `http://127.0.0.1:${TARGET_PORT}` | 服务端内部（无头审核机器人）访问靶场使用的地址 |
| `BREACHLAB_PROGRESS` | `data/progress.json` | 学习进度文件路径（验证脚本用它隔离数据） |
| `CHROME_PATH` | 自动探测 | 存储型 XSS 审核机器人与验证脚本使用的浏览器路径 |

示例（端口映射或反向代理场景）：

```bash
PORT=8500 TARGET_PORT=8501 \
CONTROL_PUBLIC_URL=https://lab.example.com TARGET_PUBLIC_URL=https://target.example.com \
npm start
```

## 扩展靶场（可选）

```bash
docker compose -f docker-compose.external.yml --profile external up -d
# Juice Shop  http://127.0.0.1:3000
# DVWA        http://127.0.0.1:8081   （admin / password）
# WebGoat     http://127.0.0.1:8082
docker compose -f docker-compose.external.yml --profile external down
```

AD、Kubernetes 与移动端项目需要自行准备隔离环境，具体参考项目详情页给出的官方链接（GOAD、Kubernetes Goat、InsecureShop / AndroGoat / DIVA）。这些扩展环境不影响内置 28 关、18 篇指南、Python 脚本模块与报告工坊的完整使用。

## 验证与测试

- `npm run verify`：启动隔离端口的完整服务，逐个执行 **28 个关卡的真实利用链**并提交 flag；随后验证 bootstrap 不泄露 flag、指南接口与目录、独立 Python 模块（10 课时、课时接口、环境状态）、Python/指南/里程碑/笔记进度、报告保存与 Markdown 导出（28 条发现、包含测试人员、不包含任何真实 flag）、XP 合计 7,795（28 关满分 + 1 篇指南 + 1 个里程碑）与最高军衔。
- `npm run test:ui`：用 `playwright-core` 驱动本机 Chrome，覆盖总览 → 关卡搜索/筛选 → 关卡详情（提示、错误 flag、正确 flag、完成弹窗、笔记）→ 指南加载与已读 → 独立 Python 模块（侧边栏入口、10 课时目录、环境面板、课时正文、标记完成与进度）→ 工具搜索/分类 → 项目里程碑 → 报告编辑/保存/下载 → 设置改名/重置 → 真实浏览器 CSRF 流程（账号页正常改邮箱不得触发关卡标记；攻击页跨源表单改绑后才显示 flag）→ 手机视口折叠导航与无横向溢出。
- `npm run test:python`：在隔离靶场上依次运行 `scripts/python/` 下的 10 个脚本，核对每个脚本能从响应中提取出对应关卡的 flag（需要 Python 3.9+ 与 `requests`）。
- `npm run test:ui` 已覆盖脚本工坊：新建、编辑、流式运行、stderr、历史 flag 与详情、删除（12 步）。
- `npm run test:python` 已覆盖脚本工坊端到端流程：创建/编辑/删除脚本、流式 stdout/stderr 时序、退出事件、`.py` 文件落盘与历史记录（11 项：10 个教学脚本 + 脚本工坊）。
- 当前验证结果：`verify-labs.js` **30 / 30 通过**；`ui-smoke.js` **12 / 12 通过**，无浏览器控制台错误；`verify-python.js` **11 / 11 通过**。
- 容器验证：`docker build` 构建成功；镜像内置 Python 3 + `requests`，启动检查通过；容器内执行 `node scripts/verify-labs.js` **30 / 30 通过**、`node scripts/verify-python.js` **11 / 11 通过**；通过端口重映射实际走通 OAuth 与 CSRF 关卡；`deploy/Caddyfile` 通过 `caddy validate`。
- 视觉检查：使用 design-taste 的 `inspect.mjs --app` 在 1440 / 768 / 390 三个宽度检查全部主要页面；最终各页面 0 FAIL。`lint.mjs --app` 的剩余提示为样式表设计决定（数字/ID 使用等宽字体、弹窗阴影、焦点环与里程碑序号），已确认可保留。

## 安全边界与注意事项

- 靶场**有意包含**真实的命令执行（`child_process.exec`）、反序列化 `eval`、SQL 注入、任意文件读取、SSRF 与上传可执行 HTML 等漏洞。服务只监听 `127.0.0.1`，请只在本地隔离学习环境中运行，**不要**将 8400/8401 端口通过反向代理、隧道或端口转发暴露给公网或不可信网络。
- 所有关卡目标均为本地模拟的“星港科技”，不涉及任何真实系统、账号或数据；flag 为固定教学值。
- 命令示例使用 `127.0.0.1:8401` 与控制台 `127.0.0.1:8400`；修改端口后请相应替换命令中的地址（OAuth 关卡的 `redirect_uri` 也依赖靶场实际端口）。
- 存储型 XSS 机器人会启动无头浏览器访问本地页面；若本机没有 Chrome/Edge，会自动退化为模拟模式。可通过 `CHROME_PATH` 指定浏览器。
- `docker-compose.external.yml` 中的镜像属于第三方开源靶场，使用前请阅读其许可与说明，并确保只绑定本机地址。

## 常见问题

**端口被占用？** 关闭占用 8400/8401 的进程，或用 `PORT` / `TARGET_PORT` 换端口。`npm run verify` 与 `npm run test:ui` 使用随机高端口，不会冲突。

**提示 Node 版本不支持？** 需要 Node ≥ 22.5（`node:sqlite`）。运行 `node -v` 确认，推荐 Node 24。

**为什么在 PowerShell 里 `curl` 命令失败？** PowerShell 的 `curl` 是 `Invoke-WebRequest` 的别名；请使用 Git Bash / WSL，或显式调用 `curl.exe`。

**关卡进度在哪里？如何备份？** `data/progress.json`。复制该文件即可备份；删除后重启服务回到初始状态。设置页也提供重置按钮。

**为什么“存储型 XSS”关卡提交工单后要等一两秒？** 后台审核机器人正在用无头浏览器访问审核页并执行脚本；这是预期行为。

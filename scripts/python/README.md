# BreachLab · Python 渗透脚本教学

配套教学：Python 脚本独立学习模块（控制台 `#/python`，课时内容位于 [`content/python/`](../../content/python/)，不属于通用知识库指南）
配套项目：Python 渗透脚本工坊（控制台 `#/projects` 中查看；也可以在 `#/python/workspace` 脚本工坊中编写、编辑并运行自己的多条脚本，实时查看输出并保存运行历史）

这些脚本只针对本地/已授权靶场，默认目标是 `http://127.0.0.1:8401`。每个脚本都带 `--base-url`，部署到服务器后可指向实际靶场地址。

## 环境

```bash
python -m venv .venv
# Git Bash / Linux / macOS:
source .venv/bin/activate
# Windows PowerShell:
# .venv\Scripts\Activate.ps1

pip install -r scripts/python/requirements.txt
```

需要 Python 3.9+；唯一第三方依赖是 `requests`。

## 脚本一览

| 脚本 | 对应关卡 | 教学重点 |
| --- | --- | --- |
| `01_recon.py` | recon-backup / http-debug / js-secret | 解析 robots.txt、探测遗留备份、调试请求头、前端 JS 密钥 |
| `02_sqli_union.py` | sqli-union | 先确认响应结构，再构造 UNION 注入并读取回显列 |
| `03_sqli_blind.py` | blind-sqli | 布尔盲注 + 二分法逐字符还原，统计请求次数 |
| `04_jwt_forge.py` | jwt-weak / jwt-kid | base64url、HS256 签名、弱密钥与 `kid` 路径穿越 |
| `05_race_coupon.py` | race-coupon | `threading.Barrier` 对齐并发请求，竞态窗口利用 |
| `06_ssrf_cloud_chain.py` | ssrf-cloud | SSRF 读取元数据 → 提取 token → 访问密钥接口 |
| `07_oauth_chain.py` | oauth-redirect | 宽松 redirect_uri、授权码泄露、换 token、读 flag |
| `08_csrf_poc.py` | csrf-email | 生成自动提交表单的 PoC HTML；理解“必须由浏览器发出” |
| `09_deser_rce.py` | deserialization | 构造反序列化载荷、轮询外带收件箱 |
| `10_gateway_bypass.py` | gateway-bypass | `requests` 自动规范化路径时改用 `http.client` 发送原始路径 |

## 快速运行

```bash
# 先启动靶场（任选其一）
npm start
# 或 docker compose up -d

cd scripts/python
python 01_recon.py
python 03_sqli_blind.py
python 04_jwt_forge.py
python 05_race_coupon.py
python 06_ssrf_cloud_chain.py
python 07_oauth_chain.py
python 08_csrf_poc.py
python 09_deser_rce.py
python 10_gateway_bypass.py
```

远程部署时：

```bash
python 01_recon.py --base-url https://target.example.com
python 04_jwt_forge.py --base-url https://target.example.com
python 06_ssrf_cloud_chain.py --base-url https://target.example.com --internal-base http://127.0.0.1:8401
```

`--internal-base` 是 SSRF/反序列化载荷在**服务端内部**访问的地址：容器部署时通常是 `http://127.0.0.1:8401`，即使浏览器访问的是公网域名也不影响。

使用 Burp Suite 抓包时加 `--proxy http://127.0.0.1:8080`。脚本默认忽略系统代理，避免本地靶场流量被误送进代理。

## 自动验证

```bash
npm run test:python
```

会在随机端口启动一套隔离靶场，依次执行上述脚本并核对返回的 flag。

## 安全边界

这些脚本包含 SQL 注入、JWT 伪造、并发竞态、SSRF 和反序列化 RCE 等真实利用代码。请仅在本机靶场或你拥有书面授权的环境运行；不要修改 `--base-url` 指向未授权目标。

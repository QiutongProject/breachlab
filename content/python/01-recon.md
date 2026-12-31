---
slug: recon
order: 1
title: 信息收集：robots、备份与前端密钥
minutes: 10
script: scripts/python/01_recon.py
labs: recon-backup, http-debug, js-secret
tags: requests, robots, 信息收集
summary: 用 requests.Session 和少量正则，把 robots.txt、遗留备份、调试请求头与前端硬编码密钥串成一个可复用的侦察脚本。
---

## 学习目标

- 用 `requests.Session` 复用连接与请求头；
- 从 `robots.txt` 的 `Disallow` 条目推导遗留目录与备份文件名；
- 识别“响应随请求头变化”的接口，以及前端 JavaScript 中的密钥与隐藏路径；
- 把发现打印成可读结果，而不是在脚本里硬编码答案。

## 运行

```bash
python scripts/python/01_recon.py
# 远程部署时：
python scripts/python/01_recon.py --base-url https://target.starport.internal
```

脚本会依次访问 `/robots.txt`、`/api/status` 和 `/assets/target.js`，并输出三项发现对应的 flag。

## 核心结构

```python
session = new_session(args)
robots = session.get(f"{base}/robots.txt", timeout=args.timeout)
disallow = re.findall(r"(?im)^\s*Disallow:\s*(\S+)", robots.text)
```

`Disallow` 给出的是目录而不是完整文件，因此脚本把目录与 `config.json`、`backup.zip` 等候选文件名组合。真实项目中，这一步应该配合字典与速率限制，而不是暴力枚举。

```python
debug = session.get(f"{base}/api/status", headers={"X-Debug": "true"}, timeout=args.timeout)
script = session.get(f"{base}/assets/target.js", timeout=args.timeout)
```

`X-Debug: true` 展示的是常见的“调试开关”问题：同一个接口在不同请求头下返回不同的字段。前端 JS 中的 `apiKey` 与 `configPreview` 则说明密钥和隐藏接口经常被错误地打进静态资源。

## 工程化提醒

- 使用 `params=` 或请求头，不要手工拼接 URL 查询串；
- 检查响应状态与内容类型，不要对任意 200 都盲目解析 JSON；
- 真实目标应加 `--delay`/并发上限（这是后续课时的练习）；
- 发现结果应记录来源 URL 与请求头，方便写报告和复现。

## 对应关卡

- [recon-backup](#/labs/recon-backup)
- [http-debug](#/labs/http-debug)
- [js-secret](#/labs/js-secret)

## 练习

1. 给脚本增加 `--json` 选项，把三项发现输出成结构化 JSON；
2. 修改文件名候选列表，并解释为什么要限制候选数量；
3. 使用 `--proxy http://127.0.0.1:8080` 在 Burp Suite 中观察脚本发出的请求。

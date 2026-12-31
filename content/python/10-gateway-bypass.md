---
slug: gateway-bypass
order: 10
title: 网关路径绕过：发送未经规范化的请求
minutes: 9
script: scripts/python/10_gateway_bypass.py
labs: gateway-bypass
tags: http.client, 路径规范化, 网关
summary: 当 requests 自动把 .. 规范化时，改用 http.client 发送原始路径，理解客户端库行为对安全测试的影响。
---

## 学习目标

- 理解路径规范化：客户端、代理、网关和后端框架可能各做一次；
- 知道 `requests` 会规范化 `..`，从而掩盖真实攻击面；
- 使用 `http.client` 发送原始请求路径，必要时用 `%2e%2e` 变体。

## 运行

```bash
python scripts/python/10_gateway_bypass.py
python scripts/python/10_gateway_bypass.py --encoded
```

脚本发送：

```text
GET /gw/public/../admin/gateway-flag HTTP/1.1
```

而不是让 requests 自动处理成 `/gw/admin/gateway-flag`。网关只检查原始路径是否以 `/gw/public/` 开头，后端归一化后却路由到了管理接口，于是绕过成功。

## 关键代码

```python
raw_path = "/gw/public/../admin/gateway-flag"
connection = http.client.HTTPConnection(host, port, timeout=args.timeout)
connection.request("GET", raw_path, headers={"Host": parsed.netloc, "User-Agent": "BreachLab-Python-Lab/1.0"})
response = connection.getresponse()
```

`http.client` 不会替你把 `..` 折叠掉。如果需要 HTTPS，脚本会根据 `--base-url` 选择 `HTTPSConnection`，并支持 `--insecure` 忽略自检证书。

## 与其他工具对照

- curl 需要 `--path-as-is` 才能保留 `..`；
- 浏览器通常会在发送前规范化 URL，直接地址栏测试不一定有效；
- Burp Suite 的 Repeater 可以手工修改原始请求行，观察各层归一化差异。

## 防御要点

- 网关与后端必须使用**同一套规范化规则**，并在归一化后再做鉴权/路由；
- 不要把“路径前缀检查”当作访问控制边界；
- 拒绝含 `..`、`%2e` 等可疑段落的请求，或在规范化后重新匹配路由；
- 对管理接口做独立的认证与网络隔离。

## 对应关卡

- [gateway-bypass](#/labs/gateway-bypass)

## 练习

1. 在 Burp Repeater 中分别发送两种路径，比较响应；
2. 使用 `--encoded` 运行脚本并说明为什么编码版本也可能生效；
3. 设计一个修复方案，确保代理层与后端层的路径解析一致。

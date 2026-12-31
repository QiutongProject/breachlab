---
slug: jwt-forge
order: 4
title: JWT 伪造：弱密钥与 kid 路径穿越
minutes: 11
script: scripts/python/04_jwt_forge.py
labs: jwt-weak, jwt-kid
tags: JWT, HMAC, kid
summary: 用 Python 标准库完成 base64url 编解码与 HMAC-SHA256 签名，验证弱密钥和 kid 路径穿越两条伪造路径。
---

## 学习目标

- 理解 JWT 的三段结构：header、payload、signature；
- 用 `base64.urlsafe_b64encode` 与 `hmac` 手工生成令牌；
- 观察 `kid`（密钥 ID）未做路径校验时导致的密钥注入。

## 运行

```bash
python scripts/python/04_jwt_forge.py --mode both
python scripts/python/04_jwt_forge.py --mode weak
python scripts/python/04_jwt_forge.py --mode kid
```

脚本先从 `/api/jwt/login` 或 `/api/jwt-kid/login` 获取普通令牌并解码展示，再分别伪造管理员令牌访问对应接口。

## 核心代码

```python
def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")

signing_input = f"{encode_segment(header)}.{encode_segment(payload)}"
signature = hmac.new(key, signing_input.encode("ascii"), hashlib.sha256).digest()
token = f"{signing_input}.{b64url(signature)}"
```

弱密钥模式使用 `starport2024`；`kid` 模式把 header 的 `kid` 指向 `../public/robots.txt`，并用该公开文件的内容作为 HMAC 密钥。

## 关键观察

- 先解码原始 token，才知道服务端期望哪些字段（`role`、`scope`、`exp` 等）；
- 弱密钥并不一定是空密钥，常见口令、项目名和年份都值得检查；
- `kid` 是服务端选择密钥的索引，不能信任客户端输入；应该使用固定密钥映射，而不是直接拼路径。

## 对应关卡

- [jwt-weak](#/labs/jwt-weak)
- [jwt-kid](#/labs/jwt-kid)

## 练习

1. 给 `--mode weak` 增加一个 `--secret` 参数；
2. 写一个循环，尝试若干常见弱密钥并打印哪一个成功；
3. 阅读指南《认证、会话与 JWT》，补充 `alg=none` 与密钥混淆的防御。

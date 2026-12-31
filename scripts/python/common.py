#!/usr/bin/env python3
"""断界 BreachLab · Python 渗透脚本公共工具。

仅供本地/授权靶场学习使用。所有脚本默认指向 http://127.0.0.1:8401。
"""
from __future__ import annotations

import argparse
import os
import re
import sys
from typing import Optional

import requests

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")
except Exception:  # pragma: no cover - 旧环境或非常规 stdout
    pass

DEFAULT_BASE = os.environ.get("BREACHLAB_TARGET_URL", "http://127.0.0.1:8401")
DEFAULT_INTERNAL = os.environ.get("BREACHLAB_INTERNAL_TARGET", "http://127.0.0.1:8401")
USER_AGENT = "BreachLab-Python-Lab/1.0"
FLAG_PATTERN = re.compile(r"FLAG\{[^}\r\n]+\}")


def build_parser(description: str) -> argparse.ArgumentParser:
    """统一的命令行参数：目标地址、超时、代理与 TLS 校验。"""
    parser = argparse.ArgumentParser(description=description)
    parser.add_argument("--base-url", default=DEFAULT_BASE, help=f"靶场地址（默认 {DEFAULT_BASE}）")
    parser.add_argument("--timeout", type=float, default=10.0, help="单次请求超时秒数（默认 10）")
    parser.add_argument("--proxy", default=None, help="HTTP 代理，例如 http://127.0.0.1:8080（Burp Suite）")
    parser.add_argument("--insecure", action="store_true", help="忽略 TLS 证书校验（仅用于自签名证书的实验环境）")
    return parser


def normalize_base(value: str) -> str:
    return value.rstrip("/")


def new_session(args: argparse.Namespace) -> requests.Session:
    session = requests.Session()
    session.headers.update({"User-Agent": USER_AGENT})
    # 不读取 HTTP(S)_PROXY 等系统代理环境变量；需要抓包时显式传 --proxy。
    session.trust_env = False
    session.verify = not getattr(args, "insecure", False)
    proxy = getattr(args, "proxy", None)
    if proxy:
        session.proxies.update({"http": proxy, "https": proxy})
    return session


def login(session: requests.Session, base: str, timeout: float, username: str = "lin.xiao", password: str = "welcome123") -> None:
    """登录星港科技演示账号，会话 Cookie 保存在 session.cookies 中。"""
    response = session.post(
        f"{base}/api/login",
        data={"username": username, "password": password},
        timeout=timeout,
    )
    if not response.ok:
        raise SystemExit(f"[-] 登录失败：HTTP {response.status_code} {response.text[:160]}")
    user = response.json().get("user", {})
    print(f"[+] 登录成功：{user.get('username')} ({user.get('role')})")


def find_flag(text: Optional[str]) -> Optional[str]:
    if not text:
        return None
    match = FLAG_PATTERN.search(str(text))
    return match.group(0) if match else None


def require_flag(label: str, text: Optional[str]) -> str:
    flag = find_flag(text)
    if not flag:
        snippet = str(text or "").replace("\n", " ")[:180]
        raise SystemExit(f"[-] {label}：未找到 FLAG。响应片段：{snippet}")
    print(f"[+] {label}: {flag}")
    return flag


def require_ok(response: requests.Response, label: str) -> None:
    if not response.ok:
        raise SystemExit(f"[-] {label}：HTTP {response.status_code} {response.text[:180]}")

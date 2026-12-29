---
slug: infra-cloud
title: 内网、AD 与云原生安全
order: 14
level: 4
minutes: 30
tags: 内网, Active Directory, Kerberos, 云原生, 容器, CI/CD
summary: 从外网立足点到域管理员、从 CI 令牌到云凭证：本文给出内网渗透的基本路径与 Active Directory、容器、Kubernetes、云 IAM 与 CI/CD 供应链的关键风险地图。
---

## 从 Web 到内网：立足之后做什么

拿到一个 Shell 只是开始。内网阶段的目标通常是：确认当前位置、扩大权限、找到高价值资产、建立可达路径，并证明影响。标准动作：

1. **环境确认**：`whoami /all`、`ipconfig /all`、`systeminfo`、`hostname`、域信息；Linux 下 `id`、`uname -a`、`ip a`、`env`。
2. **凭据与配置收集**：环境变量、配置文件、SSH 密钥、浏览器存储、云实例元数据、CI 令牌、Shell 历史。
3. **网络与资产**：路由、ARP、DNS、代理配置、可访问的网段；再做有节制的服务探测。
4. **权限与路径**：本地提权、域内权限关系、云 IAM 权限。
5. **持久化与横向**：仅在授权目标与约定范围内进行，记录每一步。

## Active Directory 基础

AD 是大多数企业内网的核心。理解几个概念就能读懂大部分攻击路径：

- **域 / 林 / OU**：组织边界。
- **对象**：用户、组、计算机、GPO、组织单元。
- **认证协议**：Kerberos（票据）、NTLM（Challenge-Response）。
- **高价值目标**：Domain Admins、DC、KRBTGT、证书服务（AD CS）、Exchange、备份系统。

### 常见攻击面

| 技术 | 原理 | 防御 |
| --- | --- | --- |
| 用户名枚举 | 利用错误码/响应时间差异 | 统一错误响应、登录审计 |
| 密码喷洒 | 少量常见口令尝试多个账号，避免锁定 | 强口令、MFA、锁定策略与异常检测 |
| Kerberoasting | 请求服务票据并离线破解服务账号口令 | 服务账号使用托管服务账号 gMSA、长随机口令 |
| AS-REP Roasting | 对不需要预认证的账号获取加密票据并破解 | 禁用“不需要 Kerberos 预认证” |
| ACL 滥用 | GenericAll、WriteDACL、ForceChangePassword 等权限关系被利用 | 定期审计 ACL、最小权限 |
| 委派滥用 | 非约束/约束/基于资源的委派配置错误 | 限制委派、审查 msDS-AllowedToActOnBehalfOfOtherIdentity |
| AD CS 误配 | ESC1–ESC8 等模板/中继问题 | 审计证书模板、禁用 HTTP 注册、强制 EPA |
| DCSync | 拥有复制权限的账号导出域哈希 | 限制复制权限、监控复制请求 |
| 横向移动 | WinRM、SMB、WMI、PsExec、RDP | 分层管理、跳板机、最小管理权限、日志集中 |

工具链：BloodHound（图谱）、NetExec（枚举/验证）、Impacket（协议利用）、Certipy（AD CS）、Evil-WinRM（远程管理）。在断界的扩展项目七中，你将在隔离的 GOAD 域里完整练习这些路径。

## 云原生与容器

### 容器逃逸的常见配置错误

- 特权容器（`--privileged`）与挂载宿主机 `/`。
- 挂载 `docker.sock`，容器内可直接控制宿主机 Docker。
- `hostPID` / `hostNetwork`、危险 capability（`CAP_SYS_ADMIN`）。
- 镜像中包含硬编码密钥、CI 凭证、私有仓库令牌。
- 不安全的镜像来源与未签名制品。

### Kubernetes 风险地图

- **ServiceAccount 权限过大**：默认 SA 可列出 Secret、创建 Pod，进而挂载高权限 SA。
- **RBAC 配置错误**：通配符 `*` 权限、`escalate` / `bind` / `impersonate`。
- **Secret 管理**：明文 Secret、环境变量注入、etcd 未加密。
- **工作负载**：`hostPath` 挂载、privileged、hostNetwork、hostPID。
- **网络**：无 NetworkPolicy、元数据服务可达、内部服务无认证。
- **供应链**：公共镜像、未固定 tag、CI 中泄露 kubeconfig。

测试命令：

```bash
kubectl auth can-i --list
kubectl get pods,svc,secret -A
kubectl get pod POD -o yaml
kubectl exec -it POD -- sh
kube-hunter --remote CLUSTER_IP
trivy k8s --report summary cluster
```

防御：最小权限 RBAC、专用 ServiceAccount、禁用自动挂载 Token、Pod Security Standards、NetworkPolicy、镜像签名与准入控制、集中审计。

## 云 IAM 与元数据

云上权限的核心是身份与策略。常见问题：

- 实例角色权限过大，SSRF 可读取元数据拿到临时凭证。
- 长期 Access Key 硬编码在代码、镜像、CI 配置中。
- 对象存储桶公开可读/可写；策略允许 `Principal: "*"`。
- 跨账号信任关系过宽；角色链可被低权限身份代入。
- 元数据服务未启用 IMDSv2（AWS）或未限制网络访问。

测试思路：拿到临时凭证后，先确认身份（`aws sts get-caller-identity` / 云厂商等价命令），再枚举权限（`enumerate-iam`、Pacu、ScoutSuite），寻找高价值资源。所有操作必须在授权账号与范围内，并避免修改或删除数据。

## CI/CD 与供应链安全

供应链攻击的目标不是单个应用，而是“构建出应用的过程”。典型入口：

- 公开仓库或构建产物泄露 CI 令牌、NPM Token、云凭证。
- 部署接口只校验静态令牌，没有环境绑定与审批。
- 依赖混淆、恶意包、typosquatting、过期依赖。
- 制品仓库可被低权限用户覆盖；镜像未签名。
- 构建脚本执行 PR 中的不可信代码（Pull Request 逃逸）。

防御：短期工作负载身份（OIDC）、最小权限令牌、环境隔离、审批门禁、制品签名与验证（Sigstore/cosign）、依赖锁定与审计、构建日志脱敏、密钥扫描（Gitleaks/TruffleHog）。

断界 `ci-token` 展示了最小闭环：`.bak` 备份泄露 `deployToken` → 部署接口只校验该静态令牌 → 攻击者触发部署并获得回执。修复需要同时处理“泄露源”和“过宽的部署凭证”。

## 合规与边界

内网与云原生技术威力大，必须在明确授权的隔离环境中练习。断界的扩展项目只提供思路与开源靶场链接，任何真实环境操作都需要书面授权、范围约定与应急方案。

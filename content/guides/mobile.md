---
slug: mobile
title: 移动端应用安全测试
order: 15
level: 4
minutes: 24
tags: Android, iOS, APK, Frida, 证书固定, MASVS
summary: 移动端测试同时涉及客户端代码、运行时环境、网络流量与后端 API。本文以 Android 为主线，覆盖 APK 静态分析、代理抓包、证书固定绕过、本地存储、组件暴露与 Frida 动态 Hook。
---

## 移动端威胁模型

移动应用与 Web 的最大区别是：**客户端完全在攻击者控制之下**。任何放在本地的密钥、校验逻辑或“隐藏功能”都可能被逆向或 Hook。因此：

- 后端必须独立完成认证与授权，不能信任客户端传来的角色、价格或校验结果。
- 本地存储不应包含长期敏感凭证；必要时使用系统 Keystore/Keychain 并配合用户认证。
- 网络通信必须使用 TLS，并对敏感接口做证书固定与防重放设计。
- 组件暴露、深链、WebView 与第三方 SDK 都是攻击面。

OWASP MASVS 把移动安全分为存储、加密、认证、网络通信、平台交互、代码质量与抗逆向、隐私等控制组，可作为测试清单的骨架。

## 环境准备

- Android Studio 模拟器（建议使用带 root 的 AOSP 镜像）或已 root 的测试设备。
- 工具：`adb`、`apktool`、`jadx`、`frida`、`objection`、Burp Suite / mitmproxy、MobSF。
- 一张测试用 CA 证书；仅在实验设备与实验应用上安装。

```bash
adb devices
adb install app.apk
adb shell pm list packages | grep -i target
```

## 静态分析

### 解包与 Manifest

```bash
apktool d app.apk -o app-out
jadx -d jadx-out app.apk
```

重点检查 `AndroidManifest.xml`：

- 导出的组件：`android:exported="true"` 的 Activity、Service、Receiver、Provider。
- 权限：危险权限、自定义权限保护级别、`protectionLevel="normal"` 的敏感权限。
- `android:allowBackup`、`android:debuggable`、`usesCleartextTraffic`。
- 网络安全配置（`network_security_config`）：是否允许明文、信任哪些 CA、证书固定配置。
- 深链（intent-filter / App Links）与 URL Scheme。

### 代码与资源

- 硬编码密钥、API 地址、加密算法与模式（ECB、静态 IV、弱随机）。
- WebView 配置：`setJavaScriptEnabled(true)`、`addJavascriptInterface`、`setAllowFileAccess`。
- 证书固定实现（OkHttp `CertificatePinner`、TrustManager、network_security_config）。
- Root/模拟器检测与反调试逻辑。
- 第三方 SDK 与隐私数据收集。

## 动态分析与流量拦截

1. 配置代理（Burp 监听 8080），模拟器/设备设置代理并安装 CA。
2. Android 7.0+ 默认不信任用户 CA，需要目标应用的 `network_security_config` 允许或使用 root 设备把证书装入系统 CA。
3. 若应用做了证书固定，需要 Hook 绕过（见下节）。
4. 抓取关键流程：登录、注册、支付、资料修改、消息、上传；对比 API 是否存在客户端信任、越权或签名缺失。

## 证书固定与 Frida 绕过

证书固定让应用只信任指定证书/公钥。测试时可以使用 Frida Hook 常见实现：

```javascript
// 示例：绕过 OkHttp CertificatePinner（仅授权实验）
Java.perform(function () {
  var Pinner = Java.use('okhttp3.CertificatePinner');
  Pinner.check.overload('java.lang.String', 'java.util.List').implementation = function () {};
});
```

也可以使用 Objection：

```bash
objection -g com.example.app explore
android sslpinning disable
android root disable
```

高版本应用可能使用 native 层固定、Flutter/BoringSSL 或自定义校验，需要定位具体实现或使用通用脚本（如 frida-multiple-unpinning）。关键不是背脚本，而是理解“固定发生在哪一层”。

## 本地存储与组件

```bash
adb shell run-as com.example.app ls -la shared_prefs files databases
adb shell run-as com.example.app cat shared_prefs/config.xml
adb logcat | grep -iE 'token|password|secret|authorization'
```

检查 SharedPreferences、SQLite、缓存、外部存储、日志与剪贴板中的敏感数据。不要只因为加密了就认为安全：密钥是否硬编码、算法是否为弱模式同样重要。

### 导出组件与深链

```bash
adb shell am start -n com.example.app/.ExportedActivity --es url 'https://evil.example'
adb shell content query --uri content://com.example.app.provider/users
```

测试未授权调用、Intent 重定向、路径遍历、SQL 注入、WebView 加载任意 URL 与 JS Bridge 暴露。

## 移动端 API 测试

移动端抓到的 API 往往与 Web 共用后端，但请求格式、认证方式和版本可能不同：

- 检查硬编码的 API Key、签名算法与会话续期。
- 尝试篡改响应中的角色、价格、验证码结果。
- 检查是否存在仅在 App 侧执行的业务限制。
- 关注设备绑定、重放攻击与越权访问。

## 报告与修复建议

移动端发现通常按 MASVS 分类（STORAGE、CRYPTO、AUTH、NETWORK、PLATFORM、CODE、RESILIENCE、PRIVACY）。修复建议要落到代码与配置，例如：

- 使用 EncryptedSharedPreferences / Keystore，不在本地保存长期 Token。
- 移除不必要的 `exported=true`，为组件添加权限保护。
- 禁用 WebView 文件访问与不必要的 JS Bridge，校验加载来源。
- 使用证书固定 + 安全网络配置，但保留可轮换的备份公钥。
- 把关键校验与授权放到后端，并对抗重放。

完成项目九，选择一个故意脆弱的实验 APK 进行完整的静态 + 动态评估，并按 MASVS 输出报告。

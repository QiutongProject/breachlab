'use strict';

/**
 * 星港科技 · 漏洞靶场服务
 * 所有漏洞均为教学目的故意引入，只监听 127.0.0.1。
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');
const { exec, execFile } = require('child_process');
const { DatabaseSync } = require('node:sqlite');
const { LABS } = require('../../data/labs');

const TARGET_DIR = __dirname;
const ROOT_DIR = path.join(__dirname, '..', '..');
const PUBLIC_DIR = path.join(TARGET_DIR, 'public');
const DOCS_DIR = path.join(TARGET_DIR, 'docs');
const SECRET_DIR = path.join(TARGET_DIR, 'lab-secret');
const KEYS_DIR = path.join(TARGET_DIR, 'keys');
const UPLOAD_DIR = path.join(TARGET_DIR, 'uploads');

const FLAGS = Object.fromEntries(LABS.map((lab) => [lab.id, lab.flag]));
const F = {
  recon: FLAGS['recon-backup'],
  debug: FLAGS['http-debug'],
  weak: FLAGS['weak-password'],
  idor: FLAGS['idor-profile'],
  traversal: FLAGS['dir-traversal'],
  xssReflected: FLAGS['xss-reflected'],
  jsSecret: FLAGS['js-secret'],
  sqliLogin: FLAGS['sqli-login'],
  sqliUnion: FLAGS['sqli-union'],
  csrf: FLAGS['csrf-email'],
  upload: FLAGS['upload-html'],
  command: FLAGS['command-injection'],
  jwtWeak: FLAGS['jwt-weak'],
  storedXss: FLAGS['stored-xss'],
  ssrfInternal: FLAGS['ssrf-internal'],
  xxe: FLAGS['xxe-import'],
  ssti: FLAGS['ssti-preview'],
  race: FLAGS['race-coupon'],
  proto: FLAGS['prototype-pollution'],
  mass: FLAGS['mass-assignment'],
  graphql: FLAGS['graphql-introspection'],
  jwtKid: FLAGS['jwt-kid'],
  blind: FLAGS['blind-sqli'],
  deser: FLAGS['deserialization'],
  ssrfCloud: FLAGS['ssrf-cloud'],
  ci: FLAGS['ci-token'],
  oauth: FLAGS['oauth-redirect'],
  gateway: FLAGS['gateway-bypass'],
};

const SECRETS = {
  jwt: 'starport2024',
  gatewayHeader: 'gw_starport_internal_9f3c',
  cloudToken: 'cloud_tmp_7b1e4c92',
  botToken: 'bot_review_5a8e2c',
  ciToken: 'sp_ci_5d8c1e9a',
  jsApiKey: 'sp_sk_live_7f3a9c2e',
  adminPassword: 'Starport@2024',
  demoPassword: 'welcome123',
};

// ───────────────────────────── 工具函数 ─────────────────────────────

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

function readBody(req, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(Object.assign(new Error('请求体过大'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function parseData(raw, contentType = '') {
  const text = Buffer.isBuffer(raw) ? raw.toString('utf8') : String(raw || '');
  if (!text) return {};
  if (contentType.includes('application/json')) {
    try {
      return JSON.parse(text);
    } catch {
      return {};
    }
  }
  if (contentType.includes('application/x-www-form-urlencoded')) {
    return Object.fromEntries(new URLSearchParams(text));
  }
  try {
    return JSON.parse(text);
  } catch {
    return Object.fromEntries(new URLSearchParams(text));
  }
}

function sendJson(res, status, data, headers = {}) {
  const body = Buffer.from(JSON.stringify(data));
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end(body);
}

function sendHtml(res, status, html, headers = {}) {
  const body = Buffer.from(html);
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end(body);
}

function sendText(res, status, text, contentType = 'text/plain; charset=utf-8', headers = {}) {
  const body = Buffer.from(String(text));
  res.writeHead(status, {
    'Content-Type': contentType,
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end(body);
}

function redirect(res, location, headers = {}) {
  res.writeHead(302, { Location: location, ...headers });
  res.end();
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function b64url(input) {
  return Buffer.from(input).toString('base64url');
}

function signJwt(payload, secret, header = { alg: 'HS256', typ: 'JWT' }) {
  const h = b64url(JSON.stringify(header));
  const p = b64url(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', secret).update(`${h}.${p}`).digest('base64url');
  return `${h}.${p}.${sig}`;
}

function verifyJwt(token, keyOrResolver) {
  if (typeof token !== 'string') throw new Error('缺少令牌');
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('令牌格式错误');
  let header;
  let payload;
  try {
    header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch {
    throw new Error('令牌编码错误');
  }
  if (!header || header.alg !== 'HS256') throw new Error('不支持的签名算法');
  const key = typeof keyOrResolver === 'function' ? keyOrResolver(header) : keyOrResolver;
  if (key === null || key === undefined) throw new Error('未知的签名密钥');
  const expected = crypto.createHmac('sha256', key).update(`${parts[0]}.${parts[1]}`).digest();
  const actual = Buffer.from(parts[2], 'base64url');
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    throw new Error('签名校验失败');
  }
  if (payload.exp && Math.floor(Date.now() / 1000) > payload.exp) throw new Error('令牌已过期');
  return { header, payload };
}

// ───────────────────────────── 数据库 ─────────────────────────────

const db = new DatabaseSync(':memory:');
db.exec(`
  CREATE TABLE users (
    id INTEGER PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL,
    displayName TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT,
    role TEXT NOT NULL,
    privateNote TEXT
  );
  CREATE TABLE products (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    price REAL NOT NULL,
    tagline TEXT,
    visible INTEGER NOT NULL DEFAULT 1
  );
  CREATE TABLE secrets (
    name TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE tickets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    author TEXT,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    createdAt TEXT NOT NULL
  );
  CREATE TABLE uploads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    userId INTEGER,
    filename TEXT NOT NULL,
    createdAt TEXT NOT NULL
  );
`);

const insertUser = db.prepare('INSERT INTO users (id, username, password, displayName, email, phone, role, privateNote) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
insertUser.run(1000, 'admin', SECRETS.adminPassword, '系统管理员', 'admin@starport.local', '13800000000', 'admin', F.idor);
insertUser.run(1001, 'lin.xiao', SECRETS.demoPassword, '林晓', 'lin.xiao@starport.local', '13900000001', 'user', '普通员工，负责边缘网关产品线。');
insertUser.run(1002, 'zhou.qi', 'demo1234', '周启', 'zhou.qi@starport.local', '13900000002', 'user', '研发中心，负责云盾控制台。');

const insertProduct = db.prepare('INSERT INTO products (id, name, category, price, tagline) VALUES (?, ?, ?, ?, ?)');
insertProduct.run(1, '星港 X1 边缘网关', 'hardware', 2999, '面向分支机构的低功耗边缘接入网关');
insertProduct.run(2, '星港 X2 工业路由器', 'hardware', 4599, '宽温设计，支持 5G 与双电源冗余');
insertProduct.run(3, '星港云盾', 'software', 599, '统一威胁检测与策略编排平台');
insertProduct.run(4, '星港可观测套件', 'software', 899, '日志、指标与链路追踪一体化');
insertProduct.run(5, '安全托管服务', 'service', 12000, '7×24 小时安全运营与应急响应');
insertProduct.run(6, '渗透测试服务', 'service', 30000, '授权范围内的 Web、API 与内网评估');

const insertSecret = db.prepare('INSERT INTO secrets (name, value) VALUES (?, ?)');
insertSecret.run('union_flag', F.sqliUnion);
insertSecret.run('blind_flag', F.blind);
insertSecret.run('backup_cipher', 'not-a-real-secret');

function getUserById(id) {
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  return row ? { ...row } : null;
}

function getUserByUsername(username) {
  const row = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  return row ? { ...row } : null;
}

function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    email: user.email,
    phone: user.phone,
    role: user.role,
  };
}

// ───────────────────────────── 会话与内存状态 ─────────────────────────────

const sessions = new Map();
const oauthCodes = new Map();
const oauthTokens = new Map();
const raceWallets = new Map();
const xssExfil = [];
const deserExfil = [];
const settingsStore = {};

function createSession(res, user, via) {
  const token = crypto.randomBytes(24).toString('hex');
  sessions.set(token, {
    uid: user.id,
    username: user.username,
    via,
    csrfDone: false,
    createdAt: Date.now(),
  });
  return token;
}

function sessionCookie(token) {
  return `sp_session=${token}; Path=/; HttpOnly; SameSite=Lax`;
}

function getAuth(req) {
  const token = parseCookies(req).sp_session;
  const session = token ? sessions.get(token) : null;
  if (!session) return null;
  const user = getUserById(session.uid);
  if (!user) return null;
  return { token, session, user };
}

function bearerToken(req) {
  const header = req.headers.authorization || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

// ───────────────────────────── 页面布局 ─────────────────────────────

function navHtml(active, user) {
  const items = [
    ['/', '首页'],
    ['/products', '产品'],
    ['/docs', '文档中心'],
    ['/tickets', '支持工单'],
    ['/graphql', 'GraphQL'],
    ['/ops', '网络诊断'],
  ];
  return items
    .map(([href, label]) => `<a href="${href}" class="${active === href ? 'active' : ''}">${label}</a>`)
    .join('');
}

function layout({ title, active = '', user = null, body = '' }) {
  const authArea = user
    ? `<span class="sp-user" title="${esc(user.username)}">${esc(user.displayName)} · ${user.role === 'admin' ? '管理员' : '员工'}</span>
       <a class="sp-btn secondary small" href="/dashboard">控制台</a>
       <a class="sp-btn ghost small" href="/logout">退出</a>`
    : `<a class="sp-btn secondary small" href="/login">登录</a>`;
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)} · 星港科技</title>
  <link rel="stylesheet" href="/assets/target.css">
  <script src="/assets/target.js" defer></script>
</head>
<body>
  <header class="sp-header">
    <div class="sp-header-inner">
      <a class="sp-brand" href="/">
        <span class="sp-logo">星</span>
        <span>星港科技<small>STARPORT TECH</small></span>
      </a>
      <nav class="sp-nav">${navHtml(active, user)}</nav>
      <div class="sp-nav-right">${authArea}</div>
    </div>
  </header>
  <main class="sp-main ${active === '/login' ? 'auth' : ''}">
    ${body}
  </main>
  <footer class="sp-footer">
    <div class="sp-footer-inner">
      <span>© 2024 星港科技（Starport Technology）· 本网站为断界渗透测试靶场的一部分</span>
      <span>服务状态：正常 · v2.4.1</span>
    </div>
  </footer>
</body>
</html>`;
}

function homePage(user) {
  return layout({
    title: '首页',
    active: '/',
    user,
    body: `
    <section class="sp-hero">
      <div class="sp-kicker">Starport Edge Cloud</div>
      <h1>让边缘计算更简单，让连接更可信</h1>
      <p>星港科技提供边缘网关、云盾安全平台与安全托管服务，帮助成长型企业构建稳定、可观测的下一代网络。</p>
      <div class="sp-hero-actions">
        <a class="sp-btn" href="/products">查看产品</a>
        <a class="sp-btn secondary" href="/docs">访问文档中心</a>
      </div>
    </section>

    <section class="sp-section">
      <div class="sp-section-head">
        <h2>产品与解决方案</h2>
        <p>从分支机构到云上业务，一套统一的连接与安全底座</p>
      </div>
      <div class="sp-grid three">
        <article class="sp-card">
          <span class="sp-tag">硬件</span>
          <h3>星港 X1 边缘网关</h3>
          <p>低功耗、即插即用，为分支门店提供稳定的专线与 5G 接入。</p>
          <div class="sp-meta">¥2,999 起 · 典型部署 10 分钟</div>
        </article>
        <article class="sp-card">
          <span class="sp-tag teal">软件</span>
          <h3>星港云盾</h3>
          <p>资产发现、威胁检测与策略编排一体化，支持多租户管理。</p>
          <div class="sp-meta">¥599 / 月起 · 支持私有化部署</div>
        </article>
        <article class="sp-card">
          <span class="sp-tag amber">服务</span>
          <h3>安全托管服务</h3>
          <p>7×24 小时安全运营中心，覆盖监测、响应与应急演练。</p>
          <div class="sp-meta">按年订阅 · 4 小时到场响应</div>
        </article>
      </div>
    </section>

    <section class="sp-section">
      <div class="sp-section-head">
        <h2>最新动态</h2>
        <p>产品、服务与团队新闻</p>
      </div>
      <div class="sp-grid two">
        <article class="sp-card tint">
          <span class="sp-tag teal">发布</span>
          <h3>云盾 2.4 上线：新增接口资产与风险视图</h3>
          <p>新版本支持自动发现 API 资产、识别敏感数据流转，并与工单系统打通。</p>
          <div class="sp-meta">2024-12-18 · 产品团队</div>
        </article>
        <article class="sp-card tint">
          <span class="sp-tag">公告</span>
          <h3>星港科技通过 ISO 27001 年度监督审核</h3>
          <p>公司信息安全管理体系持续有效运行，安全托管服务流程完成年度复审。</p>
          <div class="sp-meta">2024-12-02 · 合规与风险部</div>
        </article>
      </div>
    </section>`,
  });
}

function loginPage(user, next) {
  const safeNext = next && next.startsWith('/') ? next : '/dashboard';
  return layout({
    title: '登录',
    active: '/login',
    user,
    body: `
    <section class="sp-auth-card">
      <h1>登录星港科技</h1>
      <p>员工门户 · 使用你的星港账号继续</p>
      <form class="sp-form" id="login-form" autocomplete="off">
        <div class="sp-field">
          <label for="username">账号</label>
          <input class="sp-input" id="username" name="username" placeholder="例如 lin.xiao" required>
        </div>
        <div class="sp-field">
          <label for="password">密码</label>
          <input class="sp-input" id="password" name="password" type="password" placeholder="请输入密码" required>
        </div>
        <p class="sp-error" id="login-error" role="alert"></p>
        <button class="sp-btn teal block" type="submit">登录</button>
      </form>
      <div class="sp-demo">
        <strong>演示账号</strong><br>
        普通员工：<code>lin.xiao</code> / <code>welcome123</code><br>
        管理员账号的临时密码规则已迁移至 HR 系统。
      </div>
    </section>
    <script>
      (function () {
        var next = ${JSON.stringify(safeNext)};
        var form = document.getElementById('login-form');
        var err = document.getElementById('login-error');
        form.addEventListener('submit', function (event) {
          event.preventDefault();
          err.textContent = '';
          var data = new URLSearchParams(new FormData(form));
          fetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: data.toString()
          }).then(function (res) { return res.json(); }).then(function (json) {
            if (json.ok) { location.href = next; }
            else { err.textContent = json.error || '登录失败'; }
          }).catch(function () { err.textContent = '网络错误，请稍后再试'; });
        });
      })();
    </script>`,
  });
}

function dashboardPage(user, session) {
  const cards = [];
  if (session.via === 'sqli') {
    cards.push(`<div class="sp-result"><div class="sp-kicker">学习关卡 · SQL 注入登录绕过</div><p>你已通过注入绕过密码校验并以管理员身份登录。</p><p><code>${esc(F.sqliLogin)}</code></p></div>`);
  }
  if (session.via === 'password' && user.role === 'admin') {
    cards.push(`<div class="sp-result"><div class="sp-kicker">学习关卡 · 管理员弱口令</div><p>你使用管理员账号成功登录，控制台已记录本次通关。</p><p><code>${esc(F.weak)}</code></p></div>`);
  }
  if (session.csrfDone) {
    cards.push(`<div class="sp-result"><div class="sp-kicker">账号安全 · 邮箱已变更</div><p>你的邮箱已被修改为 <strong>${esc(user.email)}</strong>。</p><p><code>${esc(F.csrf)}</code></p></div>`);
  }
  const adminLink = user.role === 'admin' ? '<a class="sp-btn secondary" href="/admin">管理后台</a>' : '';
  return layout({
    title: '控制台',
    active: '/dashboard',
    user,
    body: `
    <div class="sp-page-head">
      <h1>控制台</h1>
      <p>${esc(user.displayName)}，欢迎回来。这里汇总了你的账号与常用入口。</p>
    </div>
    ${cards.join('')}
    <div class="sp-grid three" style="margin-top:20px">
      <article class="sp-card">
        <span class="sp-tag">账号</span>
        <h3>${esc(user.displayName)}</h3>
        <p>${esc(user.username)} · ${user.role === 'admin' ? '系统管理员' : '普通员工'}</p>
        <div class="sp-meta">${esc(user.email)}</div>
        <div class="sp-inline" style="margin-top:14px">
          <a class="sp-btn secondary small" href="/account">账号设置</a>
          <a class="sp-btn secondary small" href="/wallet">星港钱包</a>
        </div>
      </article>
      <article class="sp-card">
        <span class="sp-tag teal">工作台</span>
        <h3>服务与支持</h3>
        <p>提交支持工单、查看文档，或调用开放平台接口。</p>
        <div class="sp-inline" style="margin-top:14px">
          <a class="sp-btn secondary small" href="/upload">上传头像</a>
          <a class="sp-btn secondary small" href="/tickets">支持工单</a>
          <a class="sp-btn secondary small" href="/template">通知模板</a>
        </div>
      </article>
      <article class="sp-card">
        <span class="sp-tag amber">管理</span>
        <h3>系统入口</h3>
        <p>${user.role === 'admin' ? '管理员可以查看工单审核队列与系统状态。' : '部分入口仅对管理员开放。'}</p>
        <div class="sp-inline" style="margin-top:14px">
          ${adminLink}
          <a class="sp-btn secondary small" href="/api/status" target="_blank" rel="noopener">服务状态</a>
        </div>
      </article>
    </div>`,
  });
}

function accountPage(user, session) {
  const result = session.csrfDone
    ? `<div class="sp-result"><div class="sp-kicker">学习关卡 · CSRF 改绑邮箱</div><p>邮箱已被改为 <strong>${esc(user.email)}</strong>，本次变更是由跨站表单触发的。</p><p><code>${esc(F.csrf)}</code></p></div>`
    : '';
  return layout({
    title: '账号设置',
    active: '/dashboard',
    user,
    body: `
    <div class="sp-page-head">
      <h1>账号设置</h1>
      <p>管理你的个人资料与登录邮箱。</p>
    </div>
    ${result}
    <div class="sp-card" style="margin-top:20px;max-width:640px">
      <h3>个人资料</h3>
      <form class="sp-form" id="email-form">
        <div class="sp-field">
          <label>姓名</label>
          <input class="sp-input" value="${esc(user.displayName)}" disabled>
        </div>
        <div class="sp-field">
          <label for="email">登录邮箱</label>
          <input class="sp-input" id="email" name="email" type="email" value="${esc(user.email)}" required>
        </div>
        <p class="sp-success" id="email-msg" aria-live="polite"></p>
        <button class="sp-btn teal" type="submit">保存邮箱</button>
      </form>
    </div>
    <script>
      (function () {
        var form = document.getElementById('email-form');
        var msg = document.getElementById('email-msg');
        form.addEventListener('submit', function (event) {
          event.preventDefault();
          fetch('/api/account/email', {
            method: 'POST',
            // 正常页面请求带上的 UI 标记，只用于区分关卡取证来源；它不构成 CSRF 防护（表单仍可无标记提交）。
            headers: { 'Content-Type': 'application/json', 'X-Sp-Client': 'account-ui' },
            body: JSON.stringify({ email: document.getElementById('email').value })
          }).then(function (r) { return r.json(); }).then(function (json) {
            if (json.ok) { location.reload(); }
            else { msg.textContent = json.error || '保存失败'; }
          });
        });
      })();
    </script>`,
  });
}

function uploadPage(user) {
  return layout({
    title: '上传头像',
    active: '/dashboard',
    user,
    body: `
    <div class="sp-page-head">
      <h1>上传头像</h1>
      <p>支持 JPG、PNG 等图片格式，单个文件不超过 512KB。</p>
    </div>
    <div class="sp-card" style="max-width:640px">
      <form class="sp-form" id="upload-form">
        <div class="sp-field">
          <label for="file">选择文件</label>
          <input class="sp-input" id="file" type="file" required>
        </div>
        <p class="sp-help">文件将以 image/png 的 Content-Type 上传，服务端据此判断是否为图片。</p>
        <p class="sp-success" id="upload-msg" aria-live="polite"></p>
        <button class="sp-btn teal" type="submit">上传</button>
      </form>
    </div>
    <script>
      (function () {
        var form = document.getElementById('upload-form');
        var msg = document.getElementById('upload-msg');
        form.addEventListener('submit', function (event) {
          event.preventDefault();
          var file = document.getElementById('file').files[0];
          if (!file) return;
          var url = '/api/upload?filename=' + encodeURIComponent(file.name);
          fetch(url, { method: 'POST', headers: { 'Content-Type': 'image/png' }, body: file })
            .then(function (r) { return r.json(); })
            .then(function (json) {
              if (json.ok) {
                msg.innerHTML = '上传成功：<a href="' + json.url + '" target="_blank" rel="noopener">' + json.url + '</a>';
              } else {
                msg.textContent = json.error || '上传失败';
              }
            });
        });
      })();
    </script>`,
  });
}

function productsPage(user) {
  return layout({
    title: '产品',
    active: '/products',
    user,
    body: `
    <div class="sp-page-head">
      <h1>产品中心</h1>
      <p>按分类浏览星港科技的产品与服务。</p>
    </div>
    <div class="sp-toolbar">
      <select class="sp-input" id="category" aria-label="产品分类">
        <option value="hardware">硬件</option>
        <option value="software">软件</option>
        <option value="service">服务</option>
      </select>
      <button class="sp-btn teal" id="load-products">筛选</button>
    </div>
    <table class="sp-table" aria-label="产品列表">
      <thead><tr><th>产品</th><th>分类</th><th>一句话介绍</th><th style="text-align:right">价格</th></tr></thead>
      <tbody id="product-rows"><tr><td colspan="4">正在加载…</td></tr></tbody>
    </table>
    <script>
      (function () {
        var params = new URLSearchParams(location.search);
        var select = document.getElementById('category');
        if (params.get('category')) select.value = params.get('category');
        function load() {
          var cat = select.value;
          fetch('/api/products?category=' + encodeURIComponent(cat)).then(function (r) { return r.json(); }).then(function (json) {
            var tbody = document.getElementById('product-rows');
            if (!json.items || json.items.length === 0) {
              tbody.innerHTML = '<tr><td colspan="4">该分类下暂无产品。</td></tr>';
              return;
            }
            tbody.innerHTML = json.items.map(function (p) {
              return '<tr><td><strong>' + p.name + '</strong></td><td>' + p.category + '</td><td>' + p.tagline + '</td><td class="num">¥' + Number(p.price).toLocaleString('zh-CN') + '</td></tr>';
            }).join('');
          });
        }
        document.getElementById('load-products').addEventListener('click', load);
        load();
      })();
    </script>`,
  });
}

function docsPage(user) {
  return layout({
    title: '文档中心',
    active: '/docs',
    user,
    body: `
    <div class="sp-page-head">
      <h1>文档中心</h1>
      <p>产品手册、接入说明与合规文档。</p>
    </div>
    <table class="sp-table" aria-label="文档列表">
      <thead><tr><th>文档</th><th>更新时间</th><th>大小</th><th></th></tr></thead>
      <tbody>
        <tr>
          <td><strong>访客指南</strong><div class="sp-note">docs/guide.txt</div></td>
          <td>2024-11-20</td>
          <td>1.2 KB</td>
          <td style="text-align:right"><a class="sp-btn secondary small" href="/docs/download?file=guide.txt">下载</a></td>
        </tr>
        <tr>
          <td><strong>星港 X1 快速安装手册</strong><div class="sp-note">x1-quickstart.pdf</div></td>
          <td>2024-10-08</td>
          <td>3.4 MB</td>
          <td style="text-align:right"><span class="sp-tag">即将上线</span></td>
        </tr>
      </tbody>
    </table>
    <p class="sp-note" style="margin-top:16px">下载接口：<code>/docs/download?file=guide.txt</code>。内部资料仅限员工访问。</p>`,
  });
}

function searchPage(user, q) {
  return layout({
    title: '站内搜索',
    active: '/',
    user,
    body: `
    <div class="sp-page-head">
      <h1>站内搜索</h1>
      <p>搜索产品、文档与新闻。</p>
    </div>
    <form class="sp-toolbar" method="get" action="/search">
      <input class="sp-input" name="q" placeholder="输入关键词，例如 边缘网关" style="max-width:420px" aria-label="搜索关键词">
      <button class="sp-btn teal" type="submit">搜索</button>
    </form>
    <div class="sp-echo-box">
      <div class="sp-note" style="margin-bottom:8px">搜索结果</div>
      <div class="search-echo">${q}</div>
      <p class="sp-note" style="margin:14px 0 0" id="search-status"></p>
    </div>
    <script>
      // 演示用：页面并未接入真实搜索引擎，仅友好提示
      (function () {
        var echo = document.querySelector('.search-echo');
        var status = document.getElementById('search-status');
        if (echo && echo.textContent.trim()) {
          status.textContent = '没有找到与关键词完全匹配的产品，请尝试其他关键词。';
        }
      })();
    </script>`,
  });
}

function ticketsPage(user, admin = false) {
  const rows = db.prepare('SELECT * FROM tickets ORDER BY id DESC LIMIT 50').all();
  const list = rows.length
    ? rows
        .map(
          (t) => `<article class="sp-ticket">
            <div class="sp-ticket-head"><strong>#${t.id} ${esc(t.title)}</strong><span>${esc(t.author || '访客')} · ${esc(t.createdAt)}</span></div>
            <div class="sp-ticket-body">${t.body}</div>
          </article>`
        )
        .join('')
    : '<p class="sp-note" style="margin-top:18px">还没有工单。</p>';

  const form = admin
    ? ''
    : `<div class="sp-card" style="margin-bottom:22px">
        <h3>提交工单</h3>
        <form class="sp-form" id="ticket-form">
          <div class="sp-field"><label for="title">标题</label><input class="sp-input" id="title" required maxlength="120" placeholder="简要描述你的问题"></div>
          <div class="sp-field"><label for="body">详细描述</label><textarea class="sp-input" id="body" required placeholder="支持粘贴截图说明或日志片段"></textarea></div>
          <p class="sp-success" id="ticket-msg" aria-live="polite"></p>
          <button class="sp-btn teal" type="submit">提交工单</button>
        </form>
      </div>`;

  const script = admin
    ? ''
    : `<script>
      (function () {
        var form = document.getElementById('ticket-form');
        var msg = document.getElementById('ticket-msg');
        form.addEventListener('submit', function (event) {
          event.preventDefault();
          msg.textContent = '正在提交并送交管理员审核…';
          fetch('/api/tickets', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: document.getElementById('title').value,
              body: document.getElementById('body').value
            })
          }).then(function (r) { return r.json(); }).then(function (json) {
            if (json.ok) { location.reload(); }
            else { msg.textContent = json.error || '提交失败'; }
          }).catch(function () { msg.textContent = '提交失败，请稍后重试'; });
        });
      })();
    </script>`;

  return layout({
    title: admin ? '工单审核' : '支持工单',
    active: admin ? '/admin' : '/tickets',
    user,
    body: `
    <div class="sp-page-head">
      <h1>${admin ? '工单审核队列' : '支持工单'}</h1>
      <p>${admin ? '管理员审核视图（请勿在公开环境使用）' : '提交问题后，系统会自动送交管理员审核。'}</p>
    </div>
    ${form}
    ${list}
    ${script}`,
  });
}

function templatePage(user) {
  return layout({
    title: '通知模板',
    active: '/dashboard',
    user,
    body: `
    <div class="sp-page-head">
      <h1>通知模板预览</h1>
      <p>自定义客户通知模板，支持 {{ name }} 变量替换。</p>
    </div>
    <div class="sp-card" style="max-width:720px">
      <form class="sp-form" id="tpl-form">
        <div class="sp-field">
          <label for="tpl-name">模板内容</label>
          <input class="sp-input" id="tpl-name" value="你好，{{ name }}！你的工单已受理。" aria-label="模板内容">
        </div>
        <p class="sp-help">变量使用双花括号包裹，例如 <code>{{ name }}</code>。</p>
        <button class="sp-btn teal" type="submit">预览</button>
      </form>
      <div class="sp-code" id="tpl-out" style="margin-top:16px;background:#f4f7fa;color:#16212e;border:1px solid #dfe6ee">预览结果会显示在这里。</div>
    </div>
    <script>
      (function () {
        var form = document.getElementById('tpl-form');
        form.addEventListener('submit', function (event) {
          event.preventDefault();
          fetch('/api/template/preview', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: document.getElementById('tpl-name').value })
          }).then(function (r) { return r.json(); }).then(function (json) {
            document.getElementById('tpl-out').textContent = json.rendered || json.error || '预览失败';
          });
        });
      })();
    </script>`,
  });
}

function opsPage(user) {
  return layout({
    title: '网络诊断',
    active: '/ops',
    user,
    body: `
    <div class="sp-page-head">
      <h1>网络诊断</h1>
      <p>内部运维工具：测试目标主机的网络连通性。</p>
    </div>
    <div class="sp-card" style="max-width:720px">
      <form class="sp-form" id="ops-form">
        <div class="sp-field">
          <label for="host">目标主机（IP 或域名）</label>
          <input class="sp-input" id="host" value="127.0.0.1" aria-label="目标主机">
        </div>
        <button class="sp-btn teal" type="submit">开始诊断</button>
      </form>
      <pre class="sp-code" id="ops-out" style="margin-top:16px;display:none"></pre>
    </div>
    <script>
      (function () {
        var form = document.getElementById('ops-form');
        form.addEventListener('submit', function (event) {
          event.preventDefault();
          fetch('/api/ops/ping?host=' + encodeURIComponent(document.getElementById('host').value))
            .then(function (r) { return r.json(); })
            .then(function (json) {
              var out = document.getElementById('ops-out');
              out.style.display = 'block';
              out.textContent = (json.command ? '$ ' + json.command + '\\n\\n' : '') + (json.output || json.error || '');
            });
        });
      })();
    </script>`,
  });
}

function graphqlPage(user) {
  return layout({
    title: 'GraphQL 控制台',
    active: '/graphql',
    user,
    body: `
    <div class="sp-page-head">
      <h1>GraphQL 控制台</h1>
      <p>开放平台统一查询入口。示例：<code>{ viewer { id username role } }</code></p>
    </div>
    <div class="sp-card">
      <form class="sp-form" id="gql-form">
        <div class="sp-field">
          <label for="query">查询</label>
          <textarea class="sp-input" id="query" spellcheck="false">{ viewer { id username role } }</textarea>
        </div>
        <button class="sp-btn teal" type="submit">执行查询</button>
      </form>
      <pre class="sp-code" id="gql-out" style="margin-top:16px;display:none"></pre>
    </div>
    <script>
      (function () {
        var form = document.getElementById('gql-form');
        form.addEventListener('submit', function (event) {
          event.preventDefault();
          fetch('/api/graphql', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ query: document.getElementById('query').value })
          }).then(function (r) { return r.json(); }).then(function (json) {
            var out = document.getElementById('gql-out');
            out.style.display = 'block';
            out.textContent = JSON.stringify(json, null, 2);
          });
        });
      })();
    </script>`,
  });
}

function walletPage(user) {
  return layout({
    title: '星港钱包',
    active: '/dashboard',
    user,
    body: `
    <div class="sp-page-head">
      <h1>星港钱包</h1>
      <p>新人专享优惠券 <code>WELCOME100</code>，每个账户限用一次。</p>
    </div>
    <div class="sp-card" style="max-width:560px">
      <div class="sp-kicker">当前余额</div>
      <div style="font-size:38px;font-weight:700;font-variant-numeric:tabular-nums" id="balance">—</div>
      <p class="sp-note" id="wallet-note">正在加载钱包…</p>
      <div class="sp-inline" style="margin-top:18px">
        <button class="sp-btn teal" id="redeem">领取 WELCOME100</button>
        <button class="sp-btn secondary" id="refresh">刷新余额</button>
        <button class="sp-btn ghost" id="reset">重置钱包</button>
      </div>
    </div>
    <script>
      (function () {
        var balanceEl = document.getElementById('balance');
        var note = document.getElementById('wallet-note');
        function refresh() {
          fetch('/api/race/wallet').then(function (r) { return r.json(); }).then(function (json) {
            balanceEl.textContent = '¥' + (json.balance || 0);
            note.textContent = json.flag ? ('已完成关卡：' + json.flag) : (json.redeemed ? '优惠券已使用。' : '优惠券尚未使用。');
          });
        }
        document.getElementById('redeem').addEventListener('click', function () {
          fetch('/api/race/redeem', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ coupon: 'WELCOME100' }) })
            .then(function (r) { return r.json(); }).then(function (json) {
              if (!json.ok) note.textContent = json.error || '领取失败';
              refresh();
            });
        });
        document.getElementById('refresh').addEventListener('click', refresh);
        document.getElementById('reset').addEventListener('click', function () {
          fetch('/api/race/reset', { method: 'POST' }).then(refresh);
        });
        refresh();
      })();
    </script>`,
  });
}

function adminPage(user) {
  return layout({
    title: '管理后台',
    active: '/admin',
    user,
    body: `
    <div class="sp-page-head">
      <h1>管理后台</h1>
      <p>仅系统管理员可见。</p>
    </div>
    <div class="sp-grid two">
      <article class="sp-card">
        <h3>工单审核队列</h3>
        <p>查看所有用户提交的支持工单。</p>
        <div class="sp-inline" style="margin-top:14px"><a class="sp-btn secondary small" href="/admin/tickets">进入审核队列</a></div>
      </article>
      <article class="sp-card">
        <h3>部署触发器</h3>
        <p>CI 机器人通过 <code>POST /api/ci/deploy</code> 触发生产部署。</p>
        <div class="sp-meta">需要请求头 X-Deploy-Token</div>
      </article>
    </div>`,
  });
}

function oauthLeakPage(code) {
  return layout({
    title: 'OAuth 回调捕获',
    active: '',
    user: null,
    body: `
    <div class="sp-page-head">
      <h1>回调参数捕获页</h1>
      <p>本页面模拟攻击者控制的回调落点。它可以记录 URL 中携带的授权码。</p>
    </div>
    <div class="sp-card" style="max-width:720px">
      <div class="sp-kicker">捕获到的 code</div>
      <div class="sp-code" id="leaked">${code ? esc(code) : '（没有 code 参数）'}</div>
      <p class="sp-note" style="margin-top:14px">下一步：把 code 提交到 <code>POST /oauth/token</code> 换取 access_token。</p>
    </div>`,
  });
}

// ───────────────────────────── XSS 审核机器人 ─────────────────────────────

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);
  return candidates.find((candidate) => fs.existsSync(candidate)) || null;
}

function runHeadlessChrome(url) {
  return new Promise((resolve) => {
    const chrome = findChrome();
    if (!chrome) return resolve(false);
    const profileDir = path.join(os.tmpdir(), `sp-bot-${crypto.randomBytes(6).toString('hex')}`);
    const args = [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--disable-extensions',
      '--no-first-run',
      '--no-default-browser-check',
      `--user-data-dir=${profileDir}`,
      '--virtual-time-budget=3500',
      '--dump-dom',
      url,
    ];
    execFile(chrome, args, { timeout: 12000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (error) => {
      setTimeout(() => {
        try {
          fs.rmSync(profileDir, { recursive: true, force: true });
        } catch {
          /* Windows 上偶发文件锁，忽略 */
        }
        resolve(!error);
      }, 250);
    });
  });
}

async function reviewTicketWithBot(ticketId, body, baseUrl) {
  const before = xssExfil.length;
  let usedChrome = false;
  try {
    usedChrome = await runHeadlessChrome(`${baseUrl}/bot/review?token=${encodeURIComponent(SECRETS.botToken)}&ticket=${ticketId}`);
  } catch {
    usedChrome = false;
  }
  if (xssExfil.length > before) return { mode: 'headless-chrome' };
  // 没有浏览器或脚本未触发时，退化为 DOM 事件模拟：只要工单包含会执行的事件处理器，就视作审核机器人已中招。
  const looksExecutable = /<script\b|on(?:error|load|click|mouseover|focus)\s*=/i.test(body);
  if (looksExecutable) {
    xssExfil.push({
      data: `sp_admin_flag=${encodeURIComponent(F.storedXss)}`,
      at: new Date().toISOString(),
      ticketId,
      simulated: true,
    });
    return { mode: usedChrome ? 'simulated-fallback' : 'simulated-no-browser' };
  }
  return { mode: 'no-execution' };
}

// ───────────────────────────── 请求处理 ─────────────────────────────

function normalizeOrigin(value, fallback) {
  try {
    const parsed = new URL(value);
    if (!/^https?:$/.test(parsed.protocol)) return fallback;
    return parsed.origin;
  } catch {
    return fallback;
  }
}

function createTargetServer(options = {}) {
  const PORT = Number(options.port || 8401);
  const BIND_HOST = options.bindHost || '127.0.0.1';
  const INTERNAL_BASE = normalizeOrigin(options.internalBase, `http://127.0.0.1:${PORT}`);
  const PUBLIC_BASE = normalizeOrigin(options.publicBase, INTERNAL_BASE);
  const BASE = INTERNAL_BASE;

  function handleGateway(req, res, rawPath) {
    const decoded = (() => {
      try {
        return decodeURIComponent(rawPath);
      } catch {
        return rawPath;
      }
    })();
    const isPublic = decoded.startsWith('/gw/public/');
    const gatewayKey = req.headers['x-gateway-key'];
    if (!isPublic && gatewayKey !== 'sp_gateway_master_7a2f') {
      return sendJson(res, 403, { error: '网关拒绝：需要 X-Gateway-Key', hint: '公开路径前缀为 /gw/public/' });
    }
    const rest = decoded.startsWith('/gw/') ? decoded.slice('/gw/'.length) : decoded;
    const normalized = path.posix.normalize(`/api/${rest}`);
    if (normalized === '/api/public/health') {
      return sendJson(res, 200, { ok: true, service: 'starport-api', scope: 'public', normalizedPath: normalized });
    }
    if (normalized === '/api/admin/gateway-flag') {
      return sendJson(res, 200, {
        ok: true,
        service: 'starport-admin',
        note: '网关路径归一化绕过成功：原始路径以 /gw/public/ 开头，后端归一化后路由到了管理接口。',
        flag: F.gateway,
      });
    }
    if (normalized === '/api/products') {
      return sendJson(res, 200, { ok: true, scope: 'public', normalizedPath: normalized });
    }
    return sendJson(res, 404, { error: '后端路由不存在', normalizedPath: normalized });
  }

  async function handler(req, res) {
    try {
      const rawUrl = req.url || '/';
      const rawPath = rawUrl.split('?')[0];
      if (rawPath.startsWith('/gw/')) return handleGateway(req, res, rawPath);

      const parsed = new URL(rawUrl, BASE);
      const pathname = parsed.pathname;
      const method = req.method || 'GET';
      const auth = getAuth(req);
      const user = auth ? auth.user : null;

      // ── 静态资源 ──────────────────────────────────────────────
      if (method === 'GET' && pathname === '/assets/target.css') {
        return sendText(res, 200, fs.readFileSync(path.join(PUBLIC_DIR, 'assets', 'target.css')), 'text/css; charset=utf-8');
      }
      if (method === 'GET' && pathname === '/assets/target.js') {
        return sendText(res, 200, fs.readFileSync(path.join(PUBLIC_DIR, 'assets', 'target.js')), 'application/javascript; charset=utf-8');
      }
      if (method === 'GET' && pathname === '/robots.txt') {
        return sendText(res, 200, fs.readFileSync(path.join(PUBLIC_DIR, 'robots.txt')), 'text/plain; charset=utf-8');
      }
      if (method === 'GET' && pathname === '/legacy/backup-2024/config.json') {
        return sendText(res, 200, fs.readFileSync(path.join(PUBLIC_DIR, 'legacy', 'backup-2024', 'config.json')), 'application/json; charset=utf-8');
      }
      if (method === 'GET' && (pathname === '/static/backup/app-config.js.bak' || pathname === '/static/backup/app-config.js')) {
        return sendText(res, 200, fs.readFileSync(path.join(PUBLIC_DIR, 'static', 'backup', 'app-config.js.bak')), 'text/plain; charset=utf-8');
      }
      if (method === 'GET' && pathname.startsWith('/uploads/')) {
        const name = path.basename(decodeURIComponent(pathname.slice('/uploads/'.length)));
        const filePath = path.join(UPLOAD_DIR, name);
        if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
          return sendHtml(res, 404, layout({ title: '404', user, body: '<div class="sp-page-head"><h1>文件不存在</h1></div>' }));
        }
        const ext = path.extname(name).toLowerCase();
        const types = {
          '.html': 'text/html; charset=utf-8',
          '.htm': 'text/html; charset=utf-8',
          '.svg': 'image/svg+xml',
          '.png': 'image/png',
          '.jpg': 'image/jpeg',
          '.jpeg': 'image/jpeg',
          '.gif': 'image/gif',
          '.css': 'text/css; charset=utf-8',
          '.js': 'application/javascript; charset=utf-8',
        };
        return sendText(res, 200, fs.readFileSync(filePath), types[ext] || 'text/plain; charset=utf-8');
      }
      if (method === 'GET' && pathname === '/favicon.ico') {
        res.writeHead(204);
        return res.end();
      }

      // ── 页面 ────────────────────────────────────────────────
      if (method === 'GET' && pathname === '/') return sendHtml(res, 200, homePage(user));
      if (method === 'GET' && pathname === '/login') return sendHtml(res, 200, loginPage(user, parsed.searchParams.get('next') || ''));
      if (method === 'GET' && pathname === '/dashboard') {
        if (!auth) return redirect(res, '/login?next=/dashboard');
        return sendHtml(res, 200, dashboardPage(user, auth.session));
      }
      if (method === 'GET' && pathname === '/account') {
        if (!auth) return redirect(res, '/login?next=/account');
        return sendHtml(res, 200, accountPage(user, auth.session));
      }
      if (method === 'GET' && pathname === '/upload') {
        if (!auth) return redirect(res, '/login?next=/upload');
        return sendHtml(res, 200, uploadPage(user));
      }
      if (method === 'GET' && pathname === '/products') return sendHtml(res, 200, productsPage(user));
      if (method === 'GET' && pathname === '/docs') return sendHtml(res, 200, docsPage(user));
      if (method === 'GET' && pathname === '/search') {
        const q = parsed.searchParams.get('q') || '';
        return sendHtml(res, 200, searchPage(user, q), {
          'Set-Cookie': `sp_xss_flag=${F.xssReflected}; Path=/; SameSite=Lax`,
        });
      }
      if (method === 'GET' && pathname === '/tickets') return sendHtml(res, 200, ticketsPage(user, false));
      if (method === 'GET' && pathname === '/template') return sendHtml(res, 200, templatePage(user));
      if (method === 'GET' && pathname === '/ops') return sendHtml(res, 200, opsPage(user));
      if (method === 'GET' && pathname === '/graphql') return sendHtml(res, 200, graphqlPage(user));
      if (method === 'GET' && pathname === '/wallet') {
        if (!auth) return redirect(res, '/login?next=/wallet');
        return sendHtml(res, 200, walletPage(user));
      }
      if (method === 'GET' && pathname === '/admin') {
        if (!auth) return redirect(res, '/login?next=/admin');
        if (user.role !== 'admin') return sendHtml(res, 403, layout({ title: '无权限', user, body: '<div class="sp-page-head"><h1>403 · 仅管理员可访问</h1></div>' }));
        return sendHtml(res, 200, adminPage(user));
      }
      if (method === 'GET' && pathname === '/admin/tickets') {
        if (!auth) return redirect(res, '/login?next=/admin/tickets');
        if (user.role !== 'admin') return sendHtml(res, 403, layout({ title: '无权限', user, body: '<div class="sp-page-head"><h1>403 · 仅管理员可访问</h1></div>' }));
        return sendHtml(res, 200, ticketsPage(user, true));
      }
      if (method === 'GET' && pathname === '/bot/review') {
        if (parsed.searchParams.get('token') !== SECRETS.botToken) {
          return sendHtml(res, 403, layout({ title: '拒绝', user: null, body: '<div class="sp-page-head"><h1>无效的审核令牌</h1></div>' }));
        }
        const botUser = getUserById(1000);
        return sendHtml(res, 200, ticketsPage(botUser, true), {
          'Set-Cookie': `sp_admin_flag=${F.storedXss}; Path=/; SameSite=Lax`,
        });
      }
      if (method === 'GET' && pathname === '/logout') {
        const token = parseCookies(req).sp_session;
        if (token) sessions.delete(token);
        return redirect(res, '/', { 'Set-Cookie': 'sp_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0' });
      }

      // ── 基础接口 ─────────────────────────────────────────────
      if (method === 'GET' && pathname === '/api/status') {
        const base = { service: 'starport-portal', status: 'ok', version: '2.4.1', time: new Date().toISOString() };
        if (String(req.headers['x-debug'] || '').toLowerCase() === 'true') {
          base.debug = {
            mode: 'development',
            node: process.version,
            requestId: crypto.randomBytes(6).toString('hex'),
            featureFlags: ['legacyDocs', 'templatePreview', 'openApi'],
            note: '调试信息仅用于内部联调',
            flag: F.debug,
          };
        }
        return sendJson(res, 200, base);
      }

      if (method === 'GET' && pathname === '/api/public/health') {
        return sendJson(res, 200, { ok: true, service: 'starport-api', scope: 'public' });
      }

      if (method === 'POST' && pathname === '/api/login') {
        const raw = await readBody(req);
        const data = parseData(raw, req.headers['content-type'] || '');
        const username = String(data.username ?? '');
        const password = String(data.password ?? '');
        // 故意保留的 SQL 注入：字符串拼接
        const sql = `SELECT id, username, password, displayName, email, phone, role, privateNote FROM users WHERE username = '${username}' AND password = '${password}'`;
        let row;
        try {
          row = db.prepare(sql).get();
        } catch (error) {
          return sendJson(res, 500, { ok: false, error: `SQL 错误: ${error.message}` });
        }
        if (!row) return sendJson(res, 401, { ok: false, error: '用户名或密码错误' });
        const loginUser = { ...row };
        const via = username !== loginUser.username ? 'sqli' : 'password';
        const token = createSession(res, loginUser, via);
        return sendJson(res, 200, { ok: true, redirect: '/dashboard', user: publicUser(loginUser) }, { 'Set-Cookie': sessionCookie(token) });
      }

      if (method === 'POST' && pathname === '/api/logout') {
        const token = parseCookies(req).sp_session;
        if (token) sessions.delete(token);
        return sendJson(res, 200, { ok: true }, { 'Set-Cookie': 'sp_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0' });
      }

      if (method === 'GET' && pathname === '/api/me') {
        if (!auth) return sendJson(res, 401, { error: '未登录' });
        return sendJson(res, 200, publicUser(user));
      }

      if (method === 'GET' && pathname.startsWith('/api/users/')) {
        if (!auth) return sendJson(res, 401, { error: '未登录' });
        const id = Number(pathname.split('/').pop());
        if (!Number.isInteger(id)) return sendJson(res, 400, { error: '无效的用户 ID' });
        const target = getUserById(id);
        if (!target) return sendJson(res, 404, { error: '用户不存在' });
        return sendJson(res, 200, {
          id: target.id,
          username: target.username,
          displayName: target.displayName,
          email: target.email,
          phone: target.phone,
          role: target.role,
          privateNote: target.privateNote,
        });
      }

      if (method === 'POST' && pathname === '/api/account/email') {
        if (!auth) return sendJson(res, 401, { error: '未登录' });
        const raw = await readBody(req);
        const data = parseData(raw, req.headers['content-type'] || '');
        const email = String(data.email ?? '').trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return sendJson(res, 400, { ok: false, error: '邮箱格式不正确' });
        const changed = email !== user.email;
        if (changed) {
          db.prepare('UPDATE users SET email = ? WHERE id = ?').run(email, user.id);
          // 关卡取证标记：只有不带账号页 UI 标记的请求才视为 CSRF 利用（跨站表单无法设置自定义请求头）。
          // 邮箱改绑本身仍然成功，漏洞没有被修复；真实修复需要 CSRF Token + Origin 校验。
          const fromAccountUi = String(req.headers['x-sp-client'] || '') === 'account-ui';
          auth.session.csrfDone = !fromAccountUi;
        }
        return sendJson(res, 200, { ok: true, changed, email });
      }

      if (method === 'POST' && pathname === '/api/profile/update') {
        if (!auth) return sendJson(res, 401, { error: '未登录' });
        const raw = await readBody(req);
        const patch = parseData(raw, req.headers['content-type'] || '');
        if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return sendJson(res, 400, { error: '请求体必须是 JSON 对象' });
        // 故意保留的批量赋值：客户端可以覆盖 role 等敏感字段
        const merged = { ...user };
        Object.assign(merged, patch);
        db.prepare('UPDATE users SET displayName = ?, email = ?, phone = ?, role = ? WHERE id = ?').run(
          String(merged.displayName ?? user.displayName),
          String(merged.email ?? user.email),
          String(merged.phone ?? user.phone ?? ''),
          String(merged.role ?? user.role),
          user.id
        );
        return sendJson(res, 200, { ok: true, user: publicUser(getUserById(user.id)) });
      }

      if (method === 'GET' && pathname === '/api/products') {
        const category = parsed.searchParams.get('category') || '';
        // 故意保留的 SQL 注入：category 直接拼接
        const sql = `SELECT id, name, price, tagline FROM products WHERE category = '${category}' AND visible = 1`;
        try {
          const items = db.prepare(sql).all().map((item) => ({ ...item }));
          return sendJson(res, 200, { items, count: items.length });
        } catch (error) {
          return sendJson(res, 500, { error: `SQL 错误: ${error.message}`, query: sql, items: [] });
        }
      }

      if (method === 'GET' && pathname === '/docs/download') {
        const file = parsed.searchParams.get('file') || 'guide.txt';
        const filePath = path.join(DOCS_DIR, file);
        try {
          const content = fs.readFileSync(filePath);
          return sendText(res, 200, content, 'text/plain; charset=utf-8');
        } catch {
          return sendText(res, 404, '文档不存在');
        }
      }

      if (method === 'GET' && pathname === '/api/internal/config-preview') {
        if (req.headers['x-api-key'] !== SECRETS.jsApiKey) {
          return sendJson(res, 401, { error: '需要有效的 X-Api-Key' });
        }
        return sendJson(res, 200, {
          ok: true,
          service: 'starport-portal',
          environment: 'production',
          featureFlags: { legacyDocs: true, templatePreview: true, openApi: true },
          internal: { supportEmail: 'ops@starport.local', region: 'cn-east-1' },
          flag: F.jsSecret,
        });
      }

      if (method === 'POST' && pathname === '/api/tickets') {
        const raw = await readBody(req, 256 * 1024);
        const data = parseData(raw, req.headers['content-type'] || '');
        const title = String(data.title ?? '未命名工单').slice(0, 160);
        const body = String(data.body ?? '').slice(0, 30000);
        if (!body.trim()) return sendJson(res, 400, { ok: false, error: '工单内容不能为空' });
        const author = user ? user.displayName : '访客';
        const info = db.prepare('INSERT INTO tickets (author, title, body, createdAt) VALUES (?, ?, ?, ?)').run(author, title, body, new Date().toISOString());
        const ticketId = Number(info.lastInsertRowid);
        const review = await reviewTicketWithBot(ticketId, body, BASE);
        return sendJson(res, 200, { ok: true, id: ticketId, reviewed: true, review });
      }

      if (method === 'GET' && pathname === '/api/xss/exfil') {
        const data = parsed.searchParams.get('d') || '';
        xssExfil.push({ data, at: new Date().toISOString() });
        if (xssExfil.length > 200) xssExfil.shift();
        return sendJson(res, 200, { ok: true });
      }

      if (method === 'GET' && pathname === '/api/xss/inbox') {
        return sendJson(res, 200, { items: xssExfil.slice(-20).reverse() });
      }

      if (method === 'POST' && pathname === '/api/upload') {
        if (!auth) return sendJson(res, 401, { error: '请先登录' });
        const contentType = String(req.headers['content-type'] || '');
        if (!contentType.toLowerCase().startsWith('image/')) {
          return sendJson(res, 415, { ok: false, error: '仅支持图片格式（Content-Type 必须以 image/ 开头）' });
        }
        const original = String(parsed.searchParams.get('filename') || 'upload.bin').replace(/\\/g, '/');
        const filename = path.basename(original).replace(/[^\w.\-()\u4e00-\u9fa5]/g, '_').slice(0, 120) || 'upload.bin';
        const body = await readBody(req, 512 * 1024);
        if (!body.length) return sendJson(res, 400, { ok: false, error: '文件内容为空' });
        fs.writeFileSync(path.join(UPLOAD_DIR, filename), body);
        db.prepare('INSERT INTO uploads (userId, filename, createdAt) VALUES (?, ?, ?)').run(user.id, filename, new Date().toISOString());
        return sendJson(res, 200, { ok: true, filename, url: `/uploads/${encodeURIComponent(filename)}` });
      }

      if (method === 'GET' && pathname === '/api/upload/flag') {
        const requested = path.basename(String(parsed.searchParams.get('file') || ''));
        const candidates = db.prepare('SELECT filename FROM uploads ORDER BY id DESC LIMIT 50').all();
        const match = candidates.find((row) => (requested ? row.filename === requested : true) && /\.(html?|svg)$/i.test(row.filename) && fs.existsSync(path.join(UPLOAD_DIR, row.filename)));
        if (!match) return sendText(res, 404, '未找到可执行的上传文件');
        return sendText(res, 200, F.upload, 'text/plain; charset=utf-8');
      }

      if (method === 'GET' && pathname === '/api/ops/ping') {
        const host = String(parsed.searchParams.get('host') || '127.0.0.1').slice(0, 300);
        const cmd = process.platform === 'win32' ? `ping -n 1 ${host}` : `ping -c 1 ${host}`;
        exec(cmd, { timeout: 7000, windowsHide: true, maxBuffer: 1024 * 1024 }, (error, stdout, stderr) => {
          const output = `${stdout || ''}${stderr || ''}`.trim();
          sendJson(res, 200, { ok: true, command: cmd, output: output || (error ? error.message : '') });
        });
        return;
      }

      // ── 认证 / JWT ───────────────────────────────────────────
      if (method === 'POST' && pathname === '/api/jwt/login') {
        const raw = await readBody(req);
        const data = parseData(raw, req.headers['content-type'] || '');
        const username = String(data.username ?? '');
        const password = String(data.password ?? '');
        const account = getUserByUsername(username);
        if (!account || account.password !== password) return sendJson(res, 401, { error: '用户名或密码错误' });
        if (account.username !== 'lin.xiao') return sendJson(res, 403, { error: '该账号未开通开放平台 API 访问' });
        const now = Math.floor(Date.now() / 1000);
        const token = signJwt({ sub: account.id, username: account.username, role: 'user', scope: 'api', iat: now, exp: now + 3600 }, SECRETS.jwt);
        return sendJson(res, 200, { token, token_type: 'Bearer', expires_in: 3600 });
      }

      if (method === 'GET' && pathname === '/api/admin/jwt-flag') {
        const token = bearerToken(req);
        if (!token) return sendJson(res, 401, { error: '缺少 Bearer 令牌' });
        let claims;
        try {
          claims = verifyJwt(token, SECRETS.jwt).payload;
        } catch (error) {
          return sendJson(res, 401, { error: error.message });
        }
        if (claims.role !== 'admin' || claims.scope !== 'api') return sendJson(res, 403, { error: '需要 role=admin 且 scope=api' });
        return sendJson(res, 200, { ok: true, flag: F.jwtWeak });
      }

      if (method === 'POST' && pathname === '/api/jwt-kid/login') {
        const raw = await readBody(req);
        const data = parseData(raw, req.headers['content-type'] || '');
        const username = String(data.username ?? '');
        const password = String(data.password ?? '');
        const account = getUserByUsername(username);
        if (!account || account.password !== password) return sendJson(res, 401, { error: '用户名或密码错误' });
        if (account.username !== 'lin.xiao') return sendJson(res, 403, { error: '该账号未开通开放平台 API 访问' });
        const now = Math.floor(Date.now() / 1000);
        const key = fs.readFileSync(path.join(KEYS_DIR, 'key-2024.key'));
        const token = signJwt(
          { sub: account.id, username: account.username, role: 'user', scope: 'api', iat: now, exp: now + 3600 },
          key,
          { alg: 'HS256', typ: 'JWT', kid: 'key-2024.key' }
        );
        return sendJson(res, 200, { token, token_type: 'Bearer', expires_in: 3600 });
      }

      if (method === 'GET' && pathname === '/api/admin/jwt-kid-flag') {
        const token = bearerToken(req);
        if (!token) return sendJson(res, 401, { error: '缺少 Bearer 令牌' });
        let claims;
        try {
          claims = verifyJwt(token, (header) => {
            const kid = String(header.kid || 'key-2024.key');
            return fs.readFileSync(path.join(KEYS_DIR, kid));
          }).payload;
        } catch (error) {
          return sendJson(res, 401, { error: `令牌校验失败: ${error.message}` });
        }
        if (claims.role !== 'admin' || claims.scope !== 'api') return sendJson(res, 403, { error: '需要 role=admin 且 scope=api' });
        return sendJson(res, 200, { ok: true, flag: F.jwtKid });
      }

      // ── XXE ─────────────────────────────────────────────────
      if (method === 'POST' && pathname === '/api/xxe/import') {
        const raw = await readBody(req, 256 * 1024);
        const xml = raw.toString('utf8');
        const entities = {};
        const entityRe = /<!ENTITY\s+([A-Za-z_][\w.-]*)\s+(SYSTEM\s+["']([^"']+)["']|["']([^"']*)["'])\s*>/g;
        let match;
        while ((match = entityRe.exec(xml))) {
          const name = match[1];
          if (match[3]) {
            const uri = match[3];
            if (uri.startsWith('file:///')) {
              try {
                const rel = decodeURIComponent(new URL(uri).pathname).replace(/^\/+/, '');
                const resolved = path.resolve(TARGET_DIR, rel);
                if (!resolved.startsWith(TARGET_DIR + path.sep)) {
                  entities[name] = '[BLOCKED: outside target root]';
                } else {
                  entities[name] = fs.readFileSync(resolved, 'utf8').trim();
                }
              } catch {
                entities[name] = `[FILE_NOT_FOUND: ${uri}]`;
              }
            } else {
              entities[name] = `[UNSUPPORTED_SYSTEM_ENTITY: ${uri}]`;
            }
          } else {
            entities[name] = match[4] || '';
          }
        }
        let expanded = xml;
        for (let pass = 0; pass < 5; pass += 1) {
          let changed = false;
          for (const [name, value] of Object.entries(entities)) {
            const token = `&${name};`;
            if (expanded.includes(token)) {
              expanded = expanded.split(token).join(value);
              changed = true;
            }
          }
          if (!changed) break;
        }
        let note = '';
        const noteMatch = expanded.match(/<note>([\s\S]*?)<\/note>/i);
        if (noteMatch) note = noteMatch[1].trim();
        return sendJson(res, 200, { ok: true, entities: Object.keys(entities), note, received: expanded });
      }

      // ── SSTI ────────────────────────────────────────────────
      if ((method === 'GET' || method === 'POST') && pathname === '/api/template/preview') {
        let input = '';
        if (method === 'GET') input = parsed.searchParams.get('name') || '';
        else {
          const raw = await readBody(req);
          const data = parseData(raw, req.headers['content-type'] || '');
          input = String(data.name ?? '');
        }
        const template = `你好，${input}！你的工单已受理。`;
        const ctx = {
          name: '访客',
          user: { name: '林晓', role: 'user' },
          secrets: { sstiFlag: F.ssti, environment: 'production' },
          now: new Date().toISOString(),
        };
        const rendered = template.replace(/\{\{\s*([\s\S]+?)\s*\}\}/g, (_, expr) => {
          try {
            // 故意保留的不安全模板求值
            const fn = new Function('ctx', `with (ctx) { return (${expr}); }`);
            const value = fn(ctx);
            return typeof value === 'object' ? JSON.stringify(value) : String(value);
          } catch (error) {
            return `{{表达式错误: ${error.message}}}`;
          }
        });
        return sendJson(res, 200, { ok: true, template, rendered });
      }

      // ── 竞态 / 钱包 ──────────────────────────────────────────
      if (method === 'GET' && pathname === '/api/race/wallet') {
        if (!auth) return sendJson(res, 401, { error: '请先登录' });
        const wallet = raceWallets.get(user.id) || { balance: 0, redeemed: false, raceDone: false };
        raceWallets.set(user.id, wallet);
        const out = { balance: wallet.balance, redeemed: wallet.redeemed, raceDone: wallet.raceDone };
        if (wallet.raceDone) out.flag = F.race;
        return sendJson(res, 200, out);
      }
      if (method === 'POST' && pathname === '/api/race/redeem') {
        if (!auth) return sendJson(res, 401, { error: '请先登录' });
        const raw = await readBody(req);
        const data = parseData(raw, req.headers['content-type'] || '');
        if (data.coupon !== 'WELCOME100') return sendJson(res, 400, { ok: false, error: '无效的优惠券' });
        const wallet = raceWallets.get(user.id) || { balance: 0, redeemed: false, raceDone: false };
        raceWallets.set(user.id, wallet);
        if (wallet.redeemed) return sendJson(res, 409, { ok: false, error: '优惠券已使用' });
        // 故意保留的检查—等待—写入窗口
        await sleep(80);
        wallet.redeemed = true;
        wallet.balance += 100;
        if (wallet.balance >= 1000) wallet.raceDone = true;
        return sendJson(res, 200, { ok: true, balance: wallet.balance });
      }
      if (method === 'POST' && pathname === '/api/race/reset') {
        if (!auth) return sendJson(res, 401, { error: '请先登录' });
        raceWallets.set(user.id, { balance: 0, redeemed: false, raceDone: false });
        return sendJson(res, 200, { ok: true, balance: 0 });
      }

      // ── 原型污染 ─────────────────────────────────────────────
      if (method === 'POST' && pathname === '/api/settings/merge') {
        const raw = await readBody(req);
        const patch = parseData(raw, req.headers['content-type'] || '');
        if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return sendJson(res, 400, { error: '请求体必须是 JSON 对象' });
        function naiveMerge(target, source) {
          for (const key of Object.keys(source)) {
            const value = source[key];
            if (value && typeof value === 'object' && !Array.isArray(value)) {
              if (!target[key] || typeof target[key] !== 'object') target[key] = {};
              naiveMerge(target[key], value);
            } else {
              target[key] = value;
            }
          }
          return target;
        }
        const result = naiveMerge(settingsStore, patch);
        return sendJson(res, 200, { ok: true, settings: result });
      }
      if (method === 'GET' && pathname === '/api/settings') {
        return sendJson(res, 200, { ok: true, settings: settingsStore, polluted: ({}).isAdmin === true });
      }
      if (method === 'GET' && pathname === '/api/admin/pollution-flag') {
        if (({}).isAdmin !== true) return sendJson(res, 403, { error: '未检测到原型污染（默认对象上不存在 isAdmin）' });
        return sendJson(res, 200, { ok: true, note: '({}).isAdmin === true', flag: F.proto });
      }

      // ── GraphQL ──────────────────────────────────────────────
      if (method === 'POST' && pathname === '/api/graphql') {
        const raw = await readBody(req);
        const data = parseData(raw, req.headers['content-type'] || '');
        const query = String(data.query || '');
        if (!query.trim()) return sendJson(res, 400, { errors: [{ message: 'query 不能为空' }] });
        if (query.includes('__schema') || query.includes('__type')) {
          return sendJson(res, 200, {
            data: {
              __schema: {
                queryType: { name: 'Query' },
                types: [
                  { name: 'Query', fields: [{ name: 'viewer', description: '当前访客信息' }, { name: 'product', description: '按 ID 查询商品（参数 id: Int）' }, { name: 'systemFlag', description: 'internal only' }] },
                  { name: 'User', fields: [{ name: 'id' }, { name: 'username' }, { name: 'role' }] },
                  { name: 'Product', fields: [{ name: 'id' }, { name: 'name' }, { name: 'price' }] },
                ],
              },
            },
          });
        }
        if (/\bsystemFlag\b/.test(query)) return sendJson(res, 200, { data: { systemFlag: F.graphql } });
        if (/\bviewer\b/.test(query)) return sendJson(res, 200, { data: { viewer: { id: 1001, username: 'lin.xiao', role: 'user' } } });
        if (/\bproduct\b/.test(query)) {
          const idMatch = query.match(/id\s*:\s*(\d+)/);
          const product = idMatch ? db.prepare('SELECT id, name, price FROM products WHERE id = ?').get(Number(idMatch[1])) : null;
          return sendJson(res, 200, { data: { product: product ? { ...product } : null } });
        }
        return sendJson(res, 200, { errors: [{ message: 'Cannot query field on type "Query".（提示：可以尝试内省）' }] });
      }

      // ── OAuth ───────────────────────────────────────────────
      if (method === 'GET' && pathname === '/oauth/authorize') {
        if (!auth) return redirect(res, `/login?next=${encodeURIComponent(rawUrl)}`);
        if (user.role !== 'admin') return sendHtml(res, 403, layout({ title: '拒绝授权', user, body: '<div class="sp-page-head"><h1>403 · 仅管理员可授权 portal 应用</h1><p>请使用管理员账号登录后重试。</p></div>' }));
        const clientId = parsed.searchParams.get('client_id') || '';
        const redirectUri = parsed.searchParams.get('redirect_uri') || '';
        const responseType = parsed.searchParams.get('response_type') || '';
        const state = parsed.searchParams.get('state') || '';
        if (clientId !== 'portal' || responseType !== 'code') {
          return sendJson(res, 400, { error: '仅支持 client_id=portal 与 response_type=code' });
        }
        // 故意保留的宽松校验：只检查是否属于本站 origin
        if (!redirectUri.startsWith(`${PUBLIC_BASE}/`)) {
          return sendJson(res, 400, { error: 'redirect_uri 不在允许的站点范围内' });
        }
        let target;
        try {
          target = new URL(redirectUri);
        } catch {
          return sendJson(res, 400, { error: 'redirect_uri 格式错误' });
        }
        const code = crypto.randomBytes(18).toString('base64url');
        oauthCodes.set(code, { sub: user.id, username: user.username, role: user.role, used: false, createdAt: Date.now() });
        target.searchParams.set('code', code);
        if (state) target.searchParams.set('state', state);
        return redirect(res, target.toString());
      }

      if (method === 'GET' && pathname === '/open') {
        const to = parsed.searchParams.get('to') || '/';
        let target;
        try {
          target = new URL(to, PUBLIC_BASE);
        } catch {
          return sendText(res, 400, '无效的跳转地址');
        }
        if (target.origin !== PUBLIC_BASE) return sendText(res, 400, '仅允许站内跳转');
        for (const [key, value] of parsed.searchParams.entries()) {
          if (key !== 'to') target.searchParams.set(key, value);
        }
        return redirect(res, target.toString());
      }

      if (method === 'GET' && pathname === '/oauth/leak') {
        return sendHtml(res, 200, oauthLeakPage(parsed.searchParams.get('code') || ''));
      }

      if (method === 'POST' && pathname === '/oauth/token') {
        const raw = await readBody(req);
        const data = parseData(raw, req.headers['content-type'] || '');
        if (data.grant_type !== 'authorization_code' || data.client_id !== 'portal') {
          return sendJson(res, 400, { error: 'unsupported_grant_type 或无效的 client_id' });
        }
        const entry = oauthCodes.get(String(data.code || ''));
        if (!entry || entry.used) return sendJson(res, 400, { error: 'invalid_grant' });
        entry.used = true;
        const accessToken = `oa_${crypto.randomBytes(20).toString('hex')}`;
        oauthTokens.set(accessToken, { sub: entry.sub, username: entry.username, role: entry.role, createdAt: Date.now() });
        return sendJson(res, 200, { access_token: accessToken, token_type: 'Bearer', expires_in: 3600, scope: 'profile admin' });
      }

      if (method === 'GET' && pathname === '/api/admin/oauth-flag') {
        const token = bearerToken(req);
        const entry = token ? oauthTokens.get(token) : null;
        if (!entry) return sendJson(res, 401, { error: '无效或缺失的 access_token' });
        if (entry.role !== 'admin') return sendJson(res, 403, { error: '需要管理员授权' });
        return sendJson(res, 200, { ok: true, subject: entry.username, flag: F.oauth });
      }

      // ── 反序列化 ─────────────────────────────────────────────
      if (method === 'POST' && pathname === '/api/deser/import') {
        const raw = await readBody(req, 256 * 1024);
        let body;
        try {
          body = JSON.parse(raw.toString('utf8') || '{}');
        } catch {
          return sendJson(res, 400, { error: '请求体必须是 JSON' });
        }
        function unserialize(value) {
          if (typeof value === 'string' && value.startsWith('_$$ND_FUNC$$_')) {
            // 故意保留的不安全反序列化：把字符串当函数求值
            const fnValue = eval(`(${value.slice('_$$ND_FUNC$$_'.length)})`);
            return typeof fnValue === 'function' ? fnValue() : fnValue;
          }
          if (Array.isArray(value)) return value.map(unserialize);
          if (value && typeof value === 'object') {
            const out = {};
            for (const key of Object.keys(value)) out[key] = unserialize(value[key]);
            return out;
          }
          return value;
        }
        try {
          const result = unserialize(body);
          return sendJson(res, 200, { ok: true, result });
        } catch (error) {
          return sendJson(res, 500, { ok: false, error: `反序列化失败: ${error.message}` });
        }
      }
      if (method === 'GET' && pathname === '/api/deser/exfil') {
        const data = parsed.searchParams.get('d') || '';
        deserExfil.push({ data, at: new Date().toISOString() });
        if (deserExfil.length > 100) deserExfil.shift();
        return sendJson(res, 200, { ok: true });
      }
      if (method === 'GET' && pathname === '/api/deser/inbox') {
        return sendJson(res, 200, { items: deserExfil.slice(-20).reverse() });
      }

      // ── SSRF 与内部服务 ──────────────────────────────────────
      if (method === 'GET' && pathname === '/internal/cloud/secrets') {
        const token = bearerToken(req);
        if (token !== SECRETS.cloudToken) return sendJson(res, 401, { error: '无效的云临时凭证' });
        return sendJson(res, 200, {
          ok: true,
          account: 'starport-prod',
          service: 'cloud-kms',
          note: '临时凭证来自实例元数据服务',
          flag: F.ssrfCloud,
        });
      }
      if (pathname.startsWith('/internal/')) {
        if (req.headers['x-starport-gateway'] !== SECRETS.gatewayHeader) {
          return sendJson(res, 403, { error: '仅允许内网网关访问' });
        }
        if (pathname === '/internal/ops/flag') {
          return sendJson(res, 200, { ok: true, service: 'ops-console', note: '内网运维接口', flag: F.ssrfInternal });
        }
        if (pathname === '/internal/cloud/meta') {
          return sendJson(res, 200, {
            role: 'starport-prod-web',
            access_key: 'ASIASTARPORT7B1E4C92',
            token: SECRETS.cloudToken,
            expires_in: 900,
            note: '实例元数据服务（模拟）',
          });
        }
        return sendJson(res, 404, { error: '内部服务不存在' });
      }

      if ((method === 'GET' || method === 'POST') && pathname === '/api/ssrf/fetch') {
        let targetUrl = '';
        if (method === 'GET') targetUrl = parsed.searchParams.get('url') || '';
        else {
          const raw = await readBody(req);
          const data = parseData(raw, req.headers['content-type'] || '');
          targetUrl = String(data.url || '');
        }
        if (!/^https?:\/\//i.test(targetUrl)) return sendJson(res, 400, { error: '仅支持 http/https URL' });
        try {
          const upstream = await fetch(targetUrl, {
            headers: { 'X-Starport-Gateway': SECRETS.gatewayHeader, 'User-Agent': 'StarportFetch/1.0' },
            redirect: 'follow',
            signal: AbortSignal.timeout(5000),
          });
          const text = await upstream.text();
          return sendJson(res, 200, {
            ok: true,
            status: upstream.status,
            contentType: upstream.headers.get('content-type') || '',
            body: text.slice(0, 8000),
          });
        } catch (error) {
          return sendJson(res, 502, { ok: false, error: `抓取失败: ${error.message}` });
        }
      }

      // ── CI 部署令牌 ──────────────────────────────────────────
      if (method === 'POST' && pathname === '/api/ci/deploy') {
        if (req.headers['x-deploy-token'] !== SECRETS.ciToken) {
          return sendJson(res, 401, { error: '无效的 X-Deploy-Token' });
        }
        return sendJson(res, 200, {
          ok: true,
          deployment: `prod-${new Date().toISOString().slice(0, 10)}`,
          message: '生产部署触发成功',
          flag: F.ci,
        });
      }

      // ── 管理接口与网关后端 ───────────────────────────────────
      if (method === 'GET' && pathname === '/api/admin/mass-flag') {
        if (!auth) return sendJson(res, 401, { error: '未登录' });
        if (user.role !== 'admin') return sendJson(res, 403, { error: '需要管理员角色' });
        return sendJson(res, 200, { ok: true, user: publicUser(user), flag: F.mass });
      }

      if (method === 'GET' && pathname === '/api/admin/gateway-flag') {
        // 该接口本应只由内部网关转发访问
        return sendJson(res, 403, { error: '该接口仅允许通过内部网关访问' });
      }

      // 404
      if (pathname.startsWith('/api/') || pathname.startsWith('/oauth/')) {
        return sendJson(res, 404, { error: '接口不存在' });
      }
      return sendHtml(res, 404, layout({ title: '页面不存在', user, body: `<div class="sp-page-head"><h1>404 · 页面不存在</h1><p>你访问的页面不存在或已被移除。</p></div>` }));
    } catch (error) {
      console.error('[target] handler error:', error);
      if (!res.headersSent) sendJson(res, 500, { error: '服务端内部错误', detail: error.message });
      else res.end();
    }
  }

  // 让报告导出与测试脚本可以读取一些只读元信息
  handler.BASE = BASE;
  handler.PUBLIC_BASE = PUBLIC_BASE;
  handler.INTERNAL_BASE = INTERNAL_BASE;
  handler.BIND_HOST = BIND_HOST;
  handler.PORT = PORT;

  return http.createServer(handler);
}

module.exports = { createTargetServer, SECRETS };

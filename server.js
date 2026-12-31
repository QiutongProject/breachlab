'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const { LABS, LEVELS } = require('./data/labs');
const { PROJECTS } = require('./data/projects');
const { TOOLS, TOOL_CATEGORIES } = require('./data/tools');
const { loadGuides, guideMeta, getGuide } = require('./lib/guides');
const { modulePayload, pythonMeta, getPythonLesson, loadPythonLessons } = require('./lib/python-module');
const { checkPythonEnvironment } = require('./lib/python-env');
const { listScripts, getScript, createScript, updateScript, deleteScript, listRuns, getRun } = require('./lib/python-scripts');
const { startPythonRun } = require('./lib/python-runner');
const progress = require('./lib/progress');
const { buildMarkdown } = require('./lib/report');
const { createTargetServer } = require('./labs/target/server');

const PORT = Number(process.env.PORT || 8400);
const TARGET_PORT = Number(process.env.TARGET_PORT || 8401);
const BIND_HOST = process.env.BIND_HOST || '127.0.0.1';
const PUBLIC_DIR = path.join(__dirname, 'public');
const VERSION = '2.2.0';

function normalizeBaseUrl(value, fallback) {
  const raw = String(value || fallback || '').trim();
  try {
    const parsed = new URL(raw);
    if (!/^https?:$/.test(parsed.protocol)) return fallback;
    return parsed.origin;
  } catch {
    return fallback;
  }
}

const CONTROL_BASE = normalizeBaseUrl(process.env.CONTROL_PUBLIC_URL, `http://127.0.0.1:${PORT}`);
const TARGET_BASE = normalizeBaseUrl(process.env.TARGET_PUBLIC_URL, `http://127.0.0.1:${TARGET_PORT}`);
const TARGET_INTERNAL_BASE = normalizeBaseUrl(process.env.TARGET_INTERNAL_URL, `http://127.0.0.1:${TARGET_PORT}`);

let pythonEnvCache = null;
function getPythonEnv(refresh = false) {
  if (refresh || !pythonEnvCache) pythonEnvCache = checkPythonEnvironment();
  return pythonEnvCache;
}

// 把内容里的本地默认地址替换为部署时对外公布的地址。
// SSRF 的 url= 参数与 Payload 速查里的 /internal/ 目标必须留在容器内部；其他 curl 地址改为对外地址。
function rewritePublicUrls(value) {
  if (typeof value !== 'string') return value;
  const guarded = [];
  let out = value.replace(/(url=|^|\n)(http:\/\/127\.0\.0\.1:8401\/internal\/[^\s'"`]+)/g, (match, prefix, url) => {
    guarded.push(url);
    return `${prefix}\u0000G${guarded.length - 1}\u0000`;
  });
  out = out
    .replace(/http:\/\/127\.0\.0\.1:8401/g, TARGET_BASE)
    .replace(/http:\/\/127\.0\.0\.1:8400/g, CONTROL_BASE);
  out = out.replace(/\u0000G(\d+)\u0000/g, (match, index) => guarded[Number(index)]);
  return out;
}

function rewriteDeep(value) {
  if (typeof value === 'string') return rewritePublicUrls(value);
  if (Array.isArray(value)) return value.map(rewriteDeep);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [key, item] of Object.entries(value)) out[key] = rewriteDeep(item);
    return out;
  }
  return value;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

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

function readJson(req, limit = 1024 * 1024) {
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
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8').trim();
      if (!text) return resolve({});
      try {
        resolve(JSON.parse(text));
      } catch {
        reject(Object.assign(new Error('请求体不是有效的 JSON'), { statusCode: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function publicLab(lab) {
  const { flag, ...rest } = lab;
  return rest;
}

function bootstrapPayload() {
  const state = progress.getPublicState();
  const guides = loadGuides();
  const pythonLessons = loadPythonLessons();
  const pythonEnv = getPythonEnv();
  return rewriteDeep({
    product: {
      name: '断界',
      latin: 'BreachLab',
      tagline: '本地渗透测试实训靶场',
      version: VERSION,
      controlBase: CONTROL_BASE,
      targetBase: TARGET_BASE,
      bindHost: BIND_HOST,
      targetPort: TARGET_PORT,
    },
    levels: LEVELS,
    labs: LABS.map(publicLab),
    guides: guides.map(guideMeta),
    pythonModule: { ...modulePayload(), env: pythonEnv },
    projects: PROJECTS,
    tools: TOOLS,
    toolCategories: TOOL_CATEGORIES,
    state,
    meta: {
      labCount: LABS.length,
      guideCount: guides.length,
      projectCount: PROJECTS.length,
      milestoneCount: PROJECTS.reduce((sum, p) => sum + p.milestones.length, 0),
      toolCount: TOOLS.length,
      pythonLessonCount: pythonLessons.length,
      totalXp: state.stats.labsPointsTotal
        + guides.length * progress.POINTS.lesson
        + pythonLessons.length * progress.POINTS.python
        + PROJECTS.reduce((sum, p) => sum + p.milestones.length, 0) * progress.POINTS.milestone,
    },
  });
}

function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/') rel = '/index.html';
  const filePath = path.resolve(PUBLIC_DIR, `.${rel}`);
  if (!filePath.startsWith(PUBLIC_DIR + path.sep) && filePath !== path.join(PUBLIC_DIR, 'index.html')) {
    return sendJson(res, 403, { error: 'forbidden' });
  }
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      const notFound = Buffer.from('Not Found');
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Length': notFound.length });
      return res.end(notFound);
    }
    const ext = path.extname(filePath).toLowerCase();
    const headers = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=60',
    };
    res.writeHead(200, headers);
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(filePath).pipe(res);
  });
}

async function handleApi(req, res, pathname, url) {
  const method = req.method || 'GET';

  if (method === 'GET' && pathname === '/api/bootstrap') {
    return sendJson(res, 200, bootstrapPayload());
  }

  if (method === 'GET' && pathname === '/api/state') {
    return sendJson(res, 200, { state: progress.getPublicState() });
  }

  if (method === 'GET' && pathname === '/api/config') {
    return sendJson(res, 200, { controlBase: CONTROL_BASE, targetBase: TARGET_BASE });
  }

  if (method === 'GET' && pathname === '/api/python/status') {
    return sendJson(res, 200, { ok: true, pythonEnv: getPythonEnv(true) });
  }

  if (method === 'GET' && pathname === '/api/python/scripts') {
    return sendJson(res, 200, { scripts: listScripts() });
  }

  if (method === 'POST' && pathname === '/api/python/scripts') {
    const body = await readJson(req);
    const script = createScript({ name: body.name, code: body.code });
    return sendJson(res, 201, { ok: true, script });
  }

  const pythonScriptMatch = pathname.match(/^\/api\/python\/scripts\/([^/]+)$/);
  if (pythonScriptMatch) {
    const id = decodeURIComponent(pythonScriptMatch[1]);
    if (method === 'GET') {
      const script = getScript(id);
      if (!script) return sendJson(res, 404, { error: '脚本不存在' });
      return sendJson(res, 200, { script });
    }
    if (method === 'PUT' || method === 'PATCH') {
      const body = await readJson(req);
      const script = updateScript(id, { name: body.name, code: body.code });
      if (!script) return sendJson(res, 404, { error: '脚本不存在' });
      return sendJson(res, 200, { ok: true, script });
    }
    if (method === 'DELETE') {
      if (!deleteScript(id)) return sendJson(res, 404, { error: '脚本不存在' });
      return sendJson(res, 200, { ok: true });
    }
    return sendJson(res, 405, { error: '不支持的请求方法' });
  }

  const pythonRunMatch = pathname.match(/^\/api\/python\/scripts\/([^/]+)\/run$/);
  if (method === 'POST' && pythonRunMatch) {
    const id = decodeURIComponent(pythonRunMatch[1]);
    if (!getScript(id)) return sendJson(res, 404, { error: '脚本不存在' });
    await readJson(req);
    res.writeHead(200, {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Accel-Buffering': 'no',
    });
    if (typeof res.flushHeaders === 'function') res.flushHeaders();
    const writeEvent = (event) => {
      if (res.writableEnded) return;
      try {
        res.write(`${JSON.stringify(event)}\n`);
      } catch {
        /* 客户端可能已断开 */
      }
    };
    const runHandle = startPythonRun(id, {
      targetUrl: TARGET_INTERNAL_BASE,
      controlUrl: CONTROL_BASE,
      onEvent: writeEvent,
    });
    res.on('close', () => {
      if (!res.writableEnded) runHandle.cancel();
    });
    runHandle.promise
      .then(() => {
        if (!res.writableEnded) res.end();
      })
      .catch((error) => {
        writeEvent({ type: 'error', message: error.message || '脚本运行失败' });
        if (!res.writableEnded) res.end();
      });
    return;
  }

  if (method === 'GET' && pathname === '/api/python/runs') {
    return sendJson(res, 200, { runs: listRuns(50) });
  }

  const pythonRunDetailMatch = pathname.match(/^\/api\/python\/runs\/([^/]+)$/);
  if (method === 'GET' && pythonRunDetailMatch) {
    const run = getRun(decodeURIComponent(pythonRunDetailMatch[1]));
    if (!run) return sendJson(res, 404, { error: '运行记录不存在' });
    return sendJson(res, 200, { run });
  }

  if (method === 'GET' && pathname.startsWith('/api/python/')) {
    const slug = decodeURIComponent(pathname.slice('/api/python/'.length));
    const lesson = getPythonLesson(slug);
    if (!lesson) return sendJson(res, 404, { error: 'Python 课时不存在' });
    return sendJson(res, 200, rewriteDeep({ ...pythonMeta(lesson), html: lesson.html, toc: lesson.toc }));
  }

  if (method === 'GET' && pathname.startsWith('/api/guides/')) {
    const slug = decodeURIComponent(pathname.slice('/api/guides/'.length));
    const guide = getGuide(slug);
    if (!guide) return sendJson(res, 404, { error: '指南不存在' });
    return sendJson(res, 200, rewriteDeep({ ...guideMeta(guide), html: guide.html, toc: guide.toc }));
  }

  if (method === 'GET' && pathname === '/healthz') {
    return sendJson(res, 200, {
      ok: true,
      service: 'breachlab-control',
      version: VERSION,
      controlBase: CONTROL_BASE,
      targetBase: TARGET_BASE,
      targetPort: TARGET_PORT,
      bindHost: BIND_HOST,
      pythonReady: getPythonEnv().ok,
    });
  }

  if (method === 'GET' && pathname === '/api/report/export') {
    const state = progress.getPublicState();
    const markdown = rewritePublicUrls(buildMarkdown(state));
    const date = state.report.date || progress.today();
    const body = Buffer.from(markdown, 'utf8');
    const inline = url.searchParams.get('inline') === '1';
    res.writeHead(200, {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Content-Length': body.length,
      'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="breachlab-report-${date}.md"`,
      'Cache-Control': 'no-store',
    });
    return res.end(body);
  }

  if (method === 'POST' && pathname === '/api/progress/reset') {
    const body = await readJson(req);
    if (body.confirm !== true && body.confirm !== 'RESET') {
      return sendJson(res, 400, { error: '需要 confirm: true 才能重置' });
    }
    return sendJson(res, 200, { ok: true, state: progress.resetState() });
  }

  if (method === 'POST' && pathname === '/api/profile') {
    const body = await readJson(req);
    return sendJson(res, 200, { ok: true, state: progress.setProfile(body.name) });
  }

  if (method === 'POST' && pathname === '/api/progress/lesson') {
    const body = await readJson(req);
    const state = progress.setLesson(String(body.slug || ''), Boolean(body.done));
    if (!state) return sendJson(res, 404, { error: '指南不存在' });
    return sendJson(res, 200, { ok: true, state });
  }

  if (method === 'POST' && pathname === '/api/progress/python') {
    const body = await readJson(req);
    const state = progress.setPythonDone(String(body.slug || ''), Boolean(body.done));
    if (!state) return sendJson(res, 404, { error: 'Python 课时不存在' });
    return sendJson(res, 200, { ok: true, state });
  }

  if (method === 'POST' && pathname === '/api/progress/project') {
    const body = await readJson(req);
    const state = progress.setMilestone(String(body.projectId || ''), String(body.milestoneId || ''), Boolean(body.done));
    if (!state) return sendJson(res, 404, { error: '项目或里程碑不存在' });
    return sendJson(res, 200, { ok: true, state });
  }

  if (method === 'POST' && pathname === '/api/report') {
    const body = await readJson(req);
    const patch = body && typeof body.patch === 'object' ? body.patch : body;
    const state = progress.setReport(patch || {});
    return sendJson(res, 200, { ok: true, state });
  }

  let match = pathname.match(/^\/api\/labs\/([^/]+)\/submit$/);
  if (method === 'POST' && match) {
    const labId = decodeURIComponent(match[1]);
    const body = await readJson(req);
    const result = progress.recordSolve(labId, body.flag);
    if (result.error === 'not_found') return sendJson(res, 404, { error: '关卡不存在' });
    return sendJson(res, 200, {
      correct: result.correct,
      firstSolve: result.firstSolve,
      alreadySolved: result.correct && !result.firstSolve,
      points: result.points,
      labId,
      state: result.state,
    });
  }

  match = pathname.match(/^\/api\/labs\/([^/]+)\/note$/);
  if (method === 'POST' && match) {
    const labId = decodeURIComponent(match[1]);
    const body = await readJson(req);
    const state = progress.setNote(labId, body.text);
    if (!state) return sendJson(res, 404, { error: '关卡不存在' });
    return sendJson(res, 200, { ok: true, state });
  }

  return sendJson(res, 404, { error: '接口不存在' });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', CONTROL_BASE);
    const pathname = decodeURIComponent(url.pathname);
    if (pathname.startsWith('/api/') || pathname === '/healthz') {
      return await handleApi(req, res, pathname, url);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Method Not Allowed');
    }
    if (pathname === '/favicon.ico') {
      res.writeHead(204);
      return res.end();
    }
    return serveStatic(req, res, url.pathname);
  } catch (error) {
    const status = error.statusCode || 500;
    if (!res.headersSent) sendJson(res, status, { error: error.message || '服务端错误' });
    else res.end();
  }
});

const targetServer = createTargetServer({
  port: TARGET_PORT,
  bindHost: BIND_HOST,
  publicBase: TARGET_BASE,
  internalBase: TARGET_INTERNAL_BASE,
});

function listen(serverInstance, port) {
  return new Promise((resolve, reject) => {
    serverInstance.once('error', reject);
    serverInstance.listen(port, BIND_HOST, () => {
      serverInstance.removeListener('error', reject);
      resolve();
    });
  });
}

async function main() {
  await listen(targetServer, TARGET_PORT);
  await listen(server, PORT);
  const pythonEnv = getPythonEnv(true);
  console.log('');
  console.log('  断界 BreachLab · 渗透测试实训靶场');
  console.log('  ─────────────────────────────────────────────');
  console.log(`  监听地址   ${BIND_HOST}:${PORT} / ${BIND_HOST}:${TARGET_PORT}`);
  console.log(`  控制台     ${CONTROL_BASE}`);
  console.log(`  漏洞靶场   ${TARGET_BASE}`);
  console.log(`  内部靶场   ${TARGET_INTERNAL_BASE}`);
  console.log(`  关卡 ${LABS.length} 个 · 指南 ${loadGuides().length} 篇 · Python 课时 ${loadPythonLessons().length} 个 · 项目 ${PROJECTS.length} 个 · 工具 ${TOOLS.length} 条`);
  if (pythonEnv.ok) {
    console.log(`  Python 环境检查通过：Python ${pythonEnv.version}（${pythonEnv.executable}）· requests ${pythonEnv.requestsVersion}`);
  } else {
    console.log('  Python 环境检查未通过：');
    for (const hint of pythonEnv.hints) console.log(`    - ${hint}`);
    console.log('    Python 脚本模块仍可阅读，但脚本命令需要先完成上述环境准备。');
  }
  console.log('  按 Ctrl+C 停止服务');
  console.log('');
}

function shutdown() {
  server.close();
  targetServer.close();
  setTimeout(() => process.exit(0), 100).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

if (require.main === module) {
  main().catch((error) => {
    console.error('[breachlab] 启动失败：', error.message);
    if (error.code === 'EADDRINUSE') {
      console.error('  端口已被占用。请先停止占用 8400 / 8401 的进程，或使用 PORT 与 TARGET_PORT 环境变量指定其他端口。');
    }
    process.exit(1);
  });
}

module.exports = { server, targetServer, bootstrapPayload };

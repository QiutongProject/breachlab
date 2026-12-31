'use strict';

/**
 * Python 教学脚本验证：启动隔离端口的靶场，依次运行 scripts/python 下的 10 个脚本，
 * 核对每个脚本都能从响应中提取出对应关卡的 flag。
 *
 * 用法：npm run test:python
 */

const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const { LABS } = require('../data/labs');
const FLAGS = Object.fromEntries(LABS.map((lab) => [lab.id, lab.flag]));

const CPORT = 27900 + Math.floor(Math.random() * 400);
const TPORT = CPORT + 1;
const CB = `http://127.0.0.1:${CPORT}`;
const TB = `http://127.0.0.1:${TPORT}`;
const VERIFY_TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'breachlab-python-verify-'));
const PROGRESS_FILE = path.join(VERIFY_TMP_DIR, 'progress.json');
const POC_FILE = path.join(VERIFY_TMP_DIR, 'csrf-poc.html');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function findPython() {
  const candidates = [process.env.PYTHON, process.platform === 'win32' ? 'python' : 'python3', 'python'].filter(Boolean);
  for (const command of [...new Set(candidates)]) {
    const probe = spawnSync(command, ['--version'], { encoding: 'utf8' });
    if (probe.status === 0) return command;
  }
  return null;
}

async function waitForServer(child) {
  let logs = '';
  child.stdout.on('data', (chunk) => { logs += chunk.toString(); });
  child.stderr.on('data', (chunk) => { logs += chunk.toString(); });
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`服务提前退出：${logs}`);
    try {
      const response = await fetch(`${CB}/healthz`, { signal: AbortSignal.timeout(800) });
      if (response.ok) return;
    } catch {
      /* 继续等待 */
    }
    await sleep(200);
  }
  throw new Error(`等待服务启动超时：${logs}`);
}

async function readJson(response) {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

async function verifyWorkspace() {
  const debugFlag = FLAGS['http-debug'];
  const createResponse = await fetch(`${CB}/api/python/scripts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: '自动验证脚本', code: 'print("placeholder")' }),
  });
  const created = await readJson(createResponse);
  if (!createResponse.ok || !created.script || !created.script.id) throw new Error('创建用户脚本失败');
  const id = created.script.id;

  const code = [
    'import os, sys, time, requests',
    'base = os.environ.get("BREACHLAB_TARGET_URL", "http://127.0.0.1:8401")',
    'resp = requests.get(base + "/api/status", headers={"X-Debug": "true"}, timeout=10)',
    'print("first-chunk", flush=True)',
    'time.sleep(0.8)',
    'print("stderr-marker", file=sys.stderr, flush=True)',
    'print("debug:", resp.json().get("debug", {}).get("flag"), flush=True)',
  ].join('\n');
  const updateResponse = await fetch(`${CB}/api/python/scripts/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: '自动验证脚本（已编辑）', code }),
  });
  const updated = await readJson(updateResponse);
  if (!updateResponse.ok || updated.script.name !== '自动验证脚本（已编辑）' || !updated.script.code.includes('stderr-marker')) {
    throw new Error('编辑用户脚本失败');
  }
  const scriptFile = path.join(VERIFY_TMP_DIR, 'python-scripts', `${id}.py`);
  if (!fs.existsSync(scriptFile) || !fs.readFileSync(scriptFile, 'utf8').includes('stderr-marker')) {
    throw new Error('用户脚本未保存到进度目录');
  }

  const runStarted = Date.now();
  const runResponse = await fetch(`${CB}/api/python/scripts/${id}/run`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
    signal: AbortSignal.timeout(30000),
  });
  if (!runResponse.ok || !(runResponse.headers.get('content-type') || '').includes('application/x-ndjson')) {
    throw new Error(`运行接口响应异常：HTTP ${runResponse.status}`);
  }
  const reader = runResponse.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let firstStdoutAt = 0;
  let exitEvent = null;
  const events = [];
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let newline;
    while ((newline = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (!line) continue;
      const event = JSON.parse(line);
      events.push(event);
      if (event.type === 'stdout' && !firstStdoutAt) firstStdoutAt = Date.now();
      if (event.type === 'exit') exitEvent = event;
    }
  }
  if (!events.some((event) => event.type === 'stderr')) throw new Error('未收到 stderr 流');
  if (!exitEvent) throw new Error('未收到运行结束事件');
  if (exitEvent.exitCode !== 0) throw new Error(`脚本退出码异常：${exitEvent.exitCode} ${exitEvent.error || ''}`);
  if (!exitEvent.flags.includes(debugFlag)) throw new Error(`运行结束事件缺少 flag：${JSON.stringify(exitEvent.flags)}`);
  if (!firstStdoutAt) throw new Error('未收到 stdout 流');
  if (exitEvent.durationMs - (firstStdoutAt - runStarted) < 500) {
    throw new Error(`实时输出时序异常：首块 ${firstStdoutAt - runStarted}ms，总耗时 ${exitEvent.durationMs}ms`);
  }

  const runs = await readJson(await fetch(`${CB}/api/python/runs`));
  const history = (runs.runs || []).find((run) => run.id === exitEvent.historyId);
  if (!history || !history.flags.includes(debugFlag) || history.exitCode !== 0) {
    throw new Error('运行历史缺少 flag 或退出码');
  }
  const detail = await readJson(await fetch(`${CB}/api/python/runs/${exitEvent.historyId}`));
  if (!detail.run || !detail.run.stdout.includes('debug:') || !detail.run.stderr.includes('stderr-marker')) {
    throw new Error('运行历史详情缺少输出或错误信息');
  }

  const deleteResponse = await fetch(`${CB}/api/python/scripts/${id}`, { method: 'DELETE' });
  if (!deleteResponse.ok) throw new Error('删除用户脚本失败');
  const afterDelete = await fetch(`${CB}/api/python/scripts/${id}`);
  if (afterDelete.status !== 404) throw new Error('删除后脚本仍可访问');
  if (fs.existsSync(scriptFile)) throw new Error('删除后脚本文件仍存在');
  return { id, historyId: exitEvent.historyId, events: events.length, durationMs: exitEvent.durationMs };
}

async function main() {
  const python = findPython();
  if (!python) {
    console.error('未找到 Python，请安装 Python 3.9+ 后重试（或设置 PYTHON 环境变量）。');
    process.exit(1);
  }
  const dependency = spawnSync(python, ['-c', 'import requests'], { encoding: 'utf8' });
  if (dependency.status !== 0) {
    console.error('缺少 Python 依赖 requests，请先执行：pip install -r scripts/python/requirements.txt');
    process.exit(1);
  }

  console.log(`\nPython 教学脚本验证（${python}）`);
  console.log(`控制台 ${CB} · 靶场 ${TB}\n`);

  const child = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: String(CPORT),
      TARGET_PORT: String(TPORT),
      BREACHLAB_PROGRESS: PROGRESS_FILE,
      CONTROL_PUBLIC_URL: CB,
      TARGET_PUBLIC_URL: TB,
      TARGET_INTERNAL_URL: TB,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const cases = [
    { script: '01_recon.py', labs: ['recon-backup', 'http-debug', 'js-secret'] },
    { script: '02_sqli_union.py', labs: ['sqli-union'] },
    { script: '03_sqli_blind.py', labs: ['blind-sqli'], args: ['--delay', '0'] },
    { script: '04_jwt_forge.py', labs: ['jwt-weak', 'jwt-kid'] },
    { script: '05_race_coupon.py', labs: ['race-coupon'], args: ['--workers', '12'] },
    { script: '06_ssrf_cloud_chain.py', labs: ['ssrf-cloud'], args: ['--internal-base', TB] },
    { script: '07_oauth_chain.py', labs: ['oauth-redirect'] },
    { script: '08_csrf_poc.py', labs: [], args: ['--output', POC_FILE], poc: true },
    { script: '09_deser_rce.py', labs: ['deserialization'], args: ['--internal-base', TB, '--wait', '15'] },
    { script: '10_gateway_bypass.py', labs: ['gateway-bypass'] },
  ];

  let failed = 0;
  let workspaceOk = false;
  try {
    await waitForServer(child);
    for (const testCase of cases) {
      const started = Date.now();
      const args = [path.join('scripts', 'python', testCase.script), '--base-url', TB, ...(testCase.args || [])];
      const run = spawnSync(python, args, {
        cwd: ROOT,
        encoding: 'utf8',
        timeout: 90000,
        env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
      });
      let ok = run.status === 0;
      let detail = '';
      if (!ok) {
        detail = (run.stderr || run.stdout || `exit ${run.status}`).trim().split(/\r?\n/).slice(-1)[0].slice(0, 180);
      } else {
        const output = `${run.stdout || ''}\n${run.stderr || ''}`;
        for (const labId of testCase.labs) {
          if (!output.includes(FLAGS[labId])) {
            ok = false;
            detail = `输出缺少 ${labId} 的 flag`;
            break;
          }
        }
        if (ok && testCase.poc) {
          const html = fs.existsSync(POC_FILE) ? fs.readFileSync(POC_FILE, 'utf8') : '';
          if (!html.includes(`action="${TB}/api/account/email"`) || !html.includes('name="email"')) {
            ok = false;
            detail = 'CSRF PoC 文件内容不完整';
          }
        }
      }
      if (!ok) failed += 1;
      console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${testCase.script.padEnd(24)} ${ok ? `${testCase.labs.length ? testCase.labs.join(', ') : 'csrf-poc'}  ${Date.now() - started}ms` : detail}`);
    }

    try {
      const workspace = await verifyWorkspace();
      workspaceOk = true;
      console.log(`  PASS  ${'python-workspace'.padEnd(24)} CRUD + NDJSON + history + flags  ${workspace.durationMs}ms`);
    } catch (error) {
      failed += 1;
      console.log(`  FAIL  ${'python-workspace'.padEnd(24)} ${error.message}`);
    }

    const total = cases.length + 1;
    console.log('\n─────────────────────────────────────────────');
    console.log(`结果：${total - failed} / ${total} 项通过（10 个教学脚本 + 脚本工坊）`);
    if (failed || !workspaceOk) {
      process.exitCode = 1;
    } else {
      console.log('全部 Python 教学脚本与脚本工坊均已对隔离靶场验证通过。');
    }
  } catch (error) {
    console.error('验证启动失败：', error.message);
    process.exitCode = 1;
  } finally {
    try { child.kill(); } catch { /* ignore */ }
    await sleep(300);
    try { fs.rmSync(VERIFY_TMP_DIR, { recursive: true, force: true }); } catch { /* ignore */ }
  }
}

main();

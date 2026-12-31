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
const PROGRESS_FILE = path.join(ROOT, 'scripts', `.verify-python-${process.pid}.json`);
const POC_FILE = path.join(os.tmpdir(), `breachlab-csrf-poc-${process.pid}.html`);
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

    console.log('\n─────────────────────────────────────────────');
    console.log(`结果：${cases.length - failed} / ${cases.length} 个 Python 脚本通过`);
    if (failed) {
      process.exitCode = 1;
    } else {
      console.log('全部 Python 教学脚本均已对隔离靶场验证通过。');
    }
  } catch (error) {
    console.error('验证启动失败：', error.message);
    process.exitCode = 1;
  } finally {
    try { child.kill(); } catch { /* ignore */ }
    await sleep(300);
    for (const file of [PROGRESS_FILE, POC_FILE]) {
      try { fs.rmSync(file, { force: true }); } catch { /* ignore */ }
    }
  }
}

main();

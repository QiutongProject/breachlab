'use strict';

/**
 * 浏览器端冒烟测试：用真实 Chrome 走通关键学习流程。
 * 用法：npm run test:ui
 */

const { spawn } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright-core');

const ROOT = path.join(__dirname, '..');
const { LABS } = require('../data/labs');
const FLAG_RECON = LABS.find((lab) => lab.id === 'recon-backup').flag;

const CPORT = Number(process.env.UI_CONTROL_PORT || 29640 + Math.floor(Math.random() * 200));
const TPORT = CPORT + 1;
const BASE = `http://127.0.0.1:${CPORT}`;
const UI_TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'breachlab-ui-'));
const PROGRESS_FILE = path.join(UI_TMP_DIR, 'progress.json');
const SHOTS_DIR = path.join(ROOT, '.taste-skill', 'ui');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);
  return candidates.find((candidate) => fs.existsSync(candidate)) || null;
}

async function waitForServer(child) {
  let logs = '';
  child.stdout.on('data', (chunk) => { logs += chunk.toString(); });
  child.stderr.on('data', (chunk) => { logs += chunk.toString(); });
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`服务提前退出：${logs}`);
    try {
      const res = await fetch(`${BASE}/healthz`, { signal: AbortSignal.timeout(800) });
      if (res.ok) return;
    } catch {
      /* retry */
    }
    await sleep(200);
  }
  throw new Error(`等待服务超时：${logs}`);
}

async function main() {
  const chromePath = findChrome();
  if (!chromePath) throw new Error('未找到 Chrome/Edge 可执行文件；请设置 CHROME_PATH');
  fs.mkdirSync(SHOTS_DIR, { recursive: true });

  const child = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: String(CPORT),
      TARGET_PORT: String(TPORT),
      BREACHLAB_PROGRESS: PROGRESS_FILE,
      CONTROL_PUBLIC_URL: BASE,
      TARGET_PUBLIC_URL: `http://127.0.0.1:${TPORT}`,
      TARGET_INTERNAL_URL: `http://127.0.0.1:${TPORT}`,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let browser;
  const errors = [];
  const passes = [];
  const step = async (name, fn) => {
    try {
      await fn();
      passes.push(name);
      console.log(`  PASS  ${name}`);
    } catch (error) {
      console.error(`  FAIL  ${name}: ${error.message}`);
      throw error;
    }
  };

  try {
    await waitForServer(child);
    browser = await chromium.launch({ executablePath: chromePath, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, locale: 'zh-CN' });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(`console: ${message.text()}`);
    });

    console.log(`\n断界 BreachLab · 浏览器冒烟测试（${BASE}）\n`);

    await step('打开总览，标题与导航正确', async () => {
      await page.goto(`${BASE}/#/overview`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('.page-head h1');
      const h1 = await page.locator('.page-head h1').innerText();
      if (h1 !== '总览') throw new Error(`标题为「${h1}」`);
      if ((await page.locator('.nav-link').count()) < 8) throw new Error('侧边导航项不足');
      if (!(await page.locator('.next-title').innerText()).includes('被遗忘的备份文件')) throw new Error('下一步推荐不正确');
      await page.screenshot({ path: path.join(SHOTS_DIR, '01-overview.png') });
    });

    await step('靶场列表筛选与搜索', async () => {
      await page.locator('a.nav-link', { hasText: '靶场' }).click();
      await page.waitForFunction(() => location.hash === '#/labs');
      await page.waitForFunction(() => document.querySelectorAll('#lab-region tbody tr').length === 28);
      await page.fill('input[data-filter="lab-query"]', 'OAuth');
      await page.waitForFunction(() => document.querySelectorAll('#lab-region tbody tr').length === 1);
      const title = await page.locator('#lab-region .row-title').innerText();
      if (!title.includes('OAuth')) throw new Error(`搜索 OAuth 得到「${title}」`);
      await page.fill('input[data-filter="lab-query"]', '');
      await page.waitForFunction(() => document.querySelectorAll('#lab-region tbody tr').length === 28);
      await page.selectOption('select[data-filter="lab-level"]', '1');
      await page.waitForFunction(() => document.querySelectorAll('#lab-region tbody tr').length === 7);
      await page.selectOption('select[data-filter="lab-level"]', 'all');
      await page.selectOption('select[data-filter="lab-category"]', '注入');
      await page.waitForFunction(() => document.querySelectorAll('#lab-region tbody tr').length === 4);
      await page.selectOption('select[data-filter="lab-category"]', 'all');
      await page.waitForFunction(() => document.querySelectorAll('#lab-region tbody tr').length === 28);
      await page.screenshot({ path: path.join(SHOTS_DIR, '02-labs.png') });
    });

    await step('关卡详情：提示、错误 Flag、正确 Flag 与完成弹窗', async () => {
      await page.locator('#lab-region .row-title', { hasText: '被遗忘的备份文件' }).click();
      await page.waitForFunction(() => location.hash === '#/labs/recon-backup');
      await page.waitForSelector('#flag-form');
      await page.locator('button[data-action="reveal-hint"]').click();
      await page.waitForSelector('.hint.revealed');
      const hint = await page.locator('.hint.revealed').innerText();
      if (!hint.includes('robots.txt')) throw new Error('提示内容未显示');
      await page.locator('button[data-action="toggle-solution"]').click();
      await page.waitForSelector('.cmd pre code');
      const cmd = await page.locator('.cmd pre code').first().innerText();
      if (!cmd.includes('/robots.txt')) throw new Error('解题命令未显示');
      await page.fill('#flag-input', 'FLAG{definitely_wrong}');
      await page.locator('#flag-form button[type="submit"]').click();
      await page.waitForFunction(() => (document.getElementById('flag-error') || {}).textContent.includes('Flag 不正确'));
      await page.fill('#flag-input', FLAG_RECON);
      await page.locator('#flag-form button[type="submit"]').click();
      await page.waitForSelector('#modal[open]');
      const modalText = await page.locator('#modal').innerText();
      if (!modalText.includes('关卡完成') || !modalText.includes('+100 XP')) throw new Error(`完成弹窗内容异常：${modalText.slice(0, 80)}`);
      await page.screenshot({ path: path.join(SHOTS_DIR, '03-lab-solved.png') });
      await page.locator('#modal button', { hasText: '留在本页' }).click();
      await page.waitForSelector('.flag-panel.is-solved');
      const flagPanel = await page.locator('.flag-panel').innerText();
      if (!flagPanel.includes('已通关')) throw new Error('通关状态未更新');
      const xp = await page.evaluate(async () => (await (await fetch('/api/state')).json()).state.xp);
      if (xp !== 100) throw new Error(`经验值应为 100，实际 ${xp}`);
      await page.locator('#lab-note').fill('自动化测试笔记：根因、利用、修复。');
      await page.locator('button[data-action="save-note"]').click();
      await page.waitForFunction(() => (document.getElementById('note-msg') || {}).textContent.includes('已保存'));
    });

    await step('知识库：默认等级筛选、指南加载与标记已读', async () => {
      await page.locator('a.nav-link', { hasText: '知识库' }).click();
      await page.waitForFunction(() => location.hash === '#/knowledge');
      await page.waitForSelector('.featured-guide');
      const activeTab = await page.locator('.tab.active').innerText();
      if (!activeTab.includes('L1')) throw new Error(`默认指南等级应为 L1，实际「${activeTab}」`);
      await page.locator('.featured-main a.btn-primary').click();
      await page.waitForSelector('.guide-article h1');
      await page.waitForSelector('.guide-body h2');
      const title = await page.locator('.guide-article h1').innerText();
      if (!title) throw new Error('指南标题为空');
      const headings = await page.locator('.guide-body h2').count();
      if (headings < 4) throw new Error(`指南章节过少：${headings}`);
      await page.locator('.toc-foot button').click();
      await page.waitForFunction(() => document.querySelector('.toc-foot button').textContent.includes('已读'));
      const xp = await page.evaluate(async () => (await (await fetch('/api/state')).json()).state.xp);
      if (xp !== 120) throw new Error(`指南已读后 XP 应为 120，实际 ${xp}`);
      await page.screenshot({ path: path.join(SHOTS_DIR, '04-guide.png') });
    });

    await step('Python 脚本模块：独立入口、目录、环境检查与课时进度', async () => {
      await page.locator('a.nav-link', { hasText: 'Python 脚本' }).click();
      await page.waitForFunction(() => location.hash === '#/python');
      await page.waitForSelector('.python-lesson-list');
      if ((await page.locator('.python-lesson-row').count()) !== 10) throw new Error('Python 模块课时目录应有 10 项');
      if ((await page.locator('.python-env').count()) !== 1) throw new Error('Python 模块缺少运行环境检查面板');
      await page.locator('.python-lesson-row').first().click();
      await page.waitForFunction(() => location.hash === '#/python/recon');
      await page.waitForSelector('.guide-article .guide-head h1');
      await page.waitForSelector('.python-nav-list .python-nav-item');
      const title = await page.locator('.guide-article .guide-head h1').innerText();
      if (!title.includes('信息收集')) throw new Error(`Python 课时标题不正确：${title}`);
      await page.locator('.guide-foot button[data-action="toggle-python"]').click();
      await page.waitForFunction(async () => (await (await fetch('/api/state')).json()).state.stats.pythonDone === 1);
      const xp = await page.evaluate(async () => (await (await fetch('/api/state')).json()).state.xp);
      if (xp !== 140) throw new Error(`完成 Python 课时后 XP 应为 140，实际 ${xp}`);
      await page.goto(`${BASE}/#/python`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('.python-lesson-list');
      if ((await page.locator('.python-lesson-row .pill-positive').count()) !== 1) throw new Error('Python 课目录未显示完成状态');
      const progressText = await page.locator('.python-progress .rank-progress-meta').innerText();
      if (!progressText.includes('1 / 10')) throw new Error(`Python 模块进度不正确：${progressText}`);
      await page.screenshot({ path: path.join(SHOTS_DIR, '04b-python-module.png') });
    });

    await step('Python 脚本工坊：新建、编辑、流式运行、历史 flag 与删除', async () => {
      await page.locator('a[href="#/python/workspace"]').click();
      await page.waitForFunction(() => location.hash === '#/python/workspace');
      await page.waitForSelector('.python-empty');
      await page.locator('button[data-action="new-python-script"]').first().click();
      await page.waitForSelector('#python-script-code');
      await page.fill('#python-script-name', 'UI 验证脚本');
      const code = [
        'import os, sys, time, requests',
        'base = os.environ.get("BREACHLAB_TARGET_URL", "http://127.0.0.1:8401")',
        'resp = requests.get(base + "/api/status", headers={"X-Debug": "true"}, timeout=10)',
        'print("ui-first", flush=True)',
        'time.sleep(0.5)',
        'print("ui-stderr", file=sys.stderr, flush=True)',
        'print("debug:", resp.json().get("debug", {}).get("flag"), flush=True)',
      ].join('\n');
      await page.fill('#python-script-code', code);
      await page.locator('button[data-action="run-python-script"]').click();
      await page.waitForFunction(() => {
        const output = document.getElementById('python-output');
        const status = document.getElementById('python-run-status');
        return output && status && output.textContent.includes('FLAG{debug_header_2f9e}') && status.textContent.includes('运行完成');
      }, null, { timeout: 20000 });
      const consoleText = await page.locator('#python-output').innerText();
      if (!consoleText.includes('ui-first') || !consoleText.includes('ui-stderr')) throw new Error('实时输出缺少 stdout/stderr 内容');
      const historyText = await page.locator('.python-history').innerText();
      if (!historyText.includes('FLAG{debug_header_2f9e}')) throw new Error('运行历史未显示返回的 flag');
      await page.locator('.python-history-item button[data-action="view-python-run"]').first().click();
      await page.waitForSelector('.python-history-detail');
      const detailText = await page.locator('.python-history-detail').innerText();
      if (!detailText.includes('ui-first') || !detailText.includes('ui-stderr')) throw new Error('历史详情缺少运行输出');
      await page.fill('#python-script-name', 'UI 验证脚本（已编辑）');
      await page.fill('#python-script-code', 'print("edited-ok")');
      await page.locator('button[data-action="save-python-script"]').click();
      await page.waitForFunction(() => {
        const el = document.querySelector('.python-script-item.active .python-script-name-text');
        return el && el.textContent.includes('已编辑');
      });
      await page.locator('.python-script-item.active .python-script-delete').click();
      await page.waitForSelector('#modal[open]');
      await page.locator('#modal button[data-action="confirm-delete-python-script"]').click();
      await page.waitForSelector('.python-empty');
      if ((await page.locator('.python-history-item').count()) < 1) throw new Error('删除脚本后运行历史应保留');
      await page.screenshot({ path: path.join(SHOTS_DIR, '04c-python-workspace.png') });
    });

    await step('工具速查：默认分类、搜索与分类切换', async () => {
      await page.locator('a.nav-link', { hasText: '工具速查' }).click();
      await page.waitForFunction(() => location.hash === '#/tools');
      await page.waitForSelector('.tool-row');
      if ((await page.locator('.tool-row').count()) < 5) throw new Error('默认分类工具过少');
      await page.fill('input[data-filter="tool-query"]', 'nmap');
      await page.waitForFunction(() => document.querySelectorAll('.tool-row').length === 1);
      const name = await page.locator('.tool-info h3').innerText();
      if (name !== 'Nmap') throw new Error(`搜索结果应为 Nmap，实际 ${name}`);
      await page.fill('input[data-filter="tool-query"]', '');
      await page.locator('.tab', { hasText: 'Payload 速查' }).click();
      await page.waitForFunction(() => document.querySelectorAll('.tool-row').length === 6);
      await page.locator('.tab', { hasText: '全部' }).click();
      await page.waitForFunction(() => document.querySelectorAll('.tool-row').length === 38);
      await page.screenshot({ path: path.join(SHOTS_DIR, '05-tools-all.png') });
    });

    await step('实战项目：打开项目并完成里程碑', async () => {
      await page.locator('a.nav-link', { hasText: '实战项目' }).click();
      await page.waitForFunction(() => location.hash === '#/projects');
      await page.waitForSelector('.project-row');
      await page.locator('.project-row').first().click();
      await page.waitForFunction(() => location.hash.includes('#/projects/'));
      await page.waitForSelector('.milestone');
      const first = page.locator('.milestone').first();
      await first.click();
      await page.waitForFunction(() => document.querySelector('.milestone').getAttribute('aria-pressed') === 'true');
      const progText = await page.locator('.project-progress-line').innerText();
      if (!progText.includes('25%')) throw new Error(`里程碑进度应为 25%，实际「${progText}」`);
      const xp = await page.evaluate(async () => (await (await fetch('/api/state')).json()).state.xp);
      if (xp !== 165) throw new Error(`完成里程碑后 XP 应为 165，实际 ${xp}`);
      await page.screenshot({ path: path.join(SHOTS_DIR, '06-project.png') });
    });

    await step('报告工坊：编辑、预览、保存与导出 Markdown', async () => {
      await page.locator('a.nav-link', { hasText: '报告工坊' }).click();
      await page.waitForFunction(() => location.hash === '#/report');
      await page.waitForSelector('.finding-row');
      if ((await page.locator('.finding-row').count()) !== 1) throw new Error('报告发现数量应为 1');
      await page.fill('#report-tester', '自动化测试员');
      await page.fill('#report-summary', '本次评估验证了信息泄露风险，并建议清理遗留目录。');
      await page.waitForFunction(() => document.getElementById('report-preview').textContent.includes('自动化测试员'));
      await page.waitForFunction(() => document.getElementById('report-preview').textContent.includes('本次评估验证了信息泄露风险'));
      await page.locator('button[data-action="save-report"]').click();
      await page.waitForFunction(() => document.getElementById('report-save-state').textContent.includes('已保存'));
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.locator('button[data-action="export-report"]').click(),
      ]);
      const filePath = await download.path();
      const markdown = fs.readFileSync(filePath, 'utf8');
      if (!markdown.includes('# 星港科技 Web 应用渗透测试报告')) throw new Error('导出报告缺少标题');
      if (!markdown.includes('自动化测试员')) throw new Error('导出报告缺少测试人员');
      if (!markdown.includes('### F-01 · 被遗忘的备份文件')) throw new Error('导出报告缺少发现 F-01');
      if (!markdown.includes('自动化测试笔记')) throw new Error('导出报告缺少关卡笔记');
      if (!download.suggestedFilename().endsWith('.md')) throw new Error('下载文件名不是 .md');
      await page.screenshot({ path: path.join(SHOTS_DIR, '07-report.png') });
    });

    await step('设置：修改显示名称与重置学习数据', async () => {
      await page.locator('a.nav-link', { hasText: '设置' }).click();
      await page.waitForFunction(() => location.hash === '#/settings');
      await page.fill('#profile-name', '测试学员');
      await page.locator('#profile-form button[type="submit"]').click();
      await page.waitForFunction(() => document.querySelector('.profile-name').textContent === '测试学员');
      await page.locator('button[data-action="reset-progress"]').click();
      await page.waitForSelector('#modal[open]');
      await page.locator('#modal button', { hasText: '确认重置' }).click();
      await page.waitForFunction(() => location.hash === '#/overview');
      await page.waitForFunction(async () => {
        const data = await (await fetch('/api/state')).json();
        return data.state.xp === 0 && data.state.stats.labsSolved === 0 && data.state.stats.pythonDone === 0;
      });
      const sidebarName = await page.locator('.profile-name').innerText();
      if (sidebarName !== '测试学员') throw new Error('重置后个人名称不应被清空');
    });

    await step('CSRF：正常改邮箱不触发标记，攻击页跨端口改绑后显示 flag', async () => {
      const targetBase = `http://127.0.0.1:${TPORT}`;
      await page.goto(`${targetBase}/login`, { waitUntil: 'domcontentloaded' });
      await page.fill('#username', 'lin.xiao');
      await page.fill('#password', 'welcome123');
      await page.locator('#login-form button[type="submit"]').click();
      await page.waitForURL('**/dashboard');
      await page.goto(`${targetBase}/account`, { waitUntil: 'domcontentloaded' });
      await page.fill('#email', 'manual-ui@example.test');
      const reloaded = page.waitForEvent('load');
      await page.locator('#email-form button[type="submit"]').click();
      await reloaded;
      await page.waitForFunction(() => document.querySelector('#email') && document.querySelector('#email').value === 'manual-ui@example.test');
      let bodyText = await page.locator('body').innerText();
      if ((await page.inputValue('#email')) !== 'manual-ui@example.test') throw new Error('正常账号页修改邮箱未生效');
      if (bodyText.includes('FLAG{csrf_email_changed_8b2e}')) throw new Error('正常账号页修改邮箱不应触发 CSRF 关卡标记');
      await page.goto(`${BASE}/lab/csrf-attacker.html`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => document.getElementById('status').textContent.includes('请求已提交'));
      await page.goto(`${targetBase}/account`, { waitUntil: 'domcontentloaded' });
      bodyText = await page.locator('body').innerText();
      if ((await page.inputValue('#email')) !== 'attacker@evil.test') throw new Error('CSRF 表单未把邮箱改为 attacker@evil.test');
      if (!bodyText.includes('FLAG{csrf_email_changed_8b2e}')) throw new Error('CSRF 利用后账号页未显示关卡 flag');
      await page.screenshot({ path: path.join(SHOTS_DIR, '11-csrf-account.png') });
      await page.goto(`${BASE}/#/overview`, { waitUntil: 'domcontentloaded' });
    });

    await step('手机视口：导航折叠、抽屉可用、无横向溢出', async () => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`${BASE}/#/overview`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('.mobile-topbar');
      const sidebarDisplay = await page.locator('#sidebar').evaluate((el) => getComputedStyle(el).display);
      if (sidebarDisplay !== 'none') throw new Error('手机视口下侧边栏未折叠');
      await page.screenshot({ path: path.join(SHOTS_DIR, '08-mobile-overview.png') });
      await page.locator('button[data-action="toggle-sidebar"]').click();
      await page.waitForFunction(() => getComputedStyle(document.getElementById('sidebar')).display !== 'none');
      await page.screenshot({ path: path.join(SHOTS_DIR, '09-mobile-nav.png') });
      await page.locator('#sidebar a.nav-link', { hasText: '靶场' }).click();
      await page.waitForFunction(() => location.hash === '#/labs');
      await page.waitForSelector('.labs-table');
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (overflow > 1) throw new Error(`手机页面存在横向溢出：${overflow}px`);
      const rows = await page.locator('#lab-region tbody tr').count();
      if (rows !== 28) throw new Error(`手机端关卡行数应为 28，实际 ${rows}`);
      await page.screenshot({ path: path.join(SHOTS_DIR, '10-mobile-labs.png') });
    });

    if (errors.length) {
      console.error('\n浏览器控制台错误：');
      for (const error of errors) console.error('  ' + error);
      throw new Error(`捕获到 ${errors.length} 个控制台/页面错误`);
    }

    console.log(`\n结果：${passes.length} / ${passes.length} 步通过，无控制台错误。`);
    console.log(`截图目录：${path.relative(ROOT, SHOTS_DIR)}`);
  } finally {
    try { if (browser) await browser.close(); } catch { /* ignore */ }
    try { child.kill(); } catch { /* ignore */ }
    await sleep(250);
    try { fs.rmSync(UI_TMP_DIR, { recursive: true, force: true }); } catch { /* ignore */ }
  }
}

main().catch((error) => {
  console.error('\nUI 冒烟测试失败：', error.message);
  process.exitCode = 1;
});

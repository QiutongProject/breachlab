'use strict';

const { LABS, LEVELS } = require('../data/labs');
const { loadGuides } = require('./guides');
const { today } = require('./progress');

const SEVERITY_ORDER = { 严重: 0, 高危: 1, 中危: 2, 低危: 3 };

function levelOf(id) {
  return LEVELS.find((l) => l.id === id);
}

function getFindings(state) {
  const excluded = new Set(Array.isArray(state.report?.excluded) ? state.report.excluded : []);
  const solvedIds = new Set(Object.keys(state.solved || {}));
  return LABS.filter((lab) => solvedIds.has(lab.id) && !excluded.has(lab.id))
    .map((lab) => ({ lab, note: (state.notes || {})[lab.id] || '' }))
    .sort((a, b) => (SEVERITY_ORDER[a.lab.severity] ?? 9) - (SEVERITY_ORDER[b.lab.severity] ?? 9) || a.lab.order - b.lab.order);
}

function countBySeverity(findings) {
  const counts = { 严重: 0, 高危: 0, 中危: 0, 低危: 0 };
  for (const { lab } of findings) {
    if (counts[lab.severity] !== undefined) counts[lab.severity] += 1;
  }
  return counts;
}

function autoSummary(findings) {
  if (!findings.length) {
    return '本次评估尚未纳入已确认的发现。请先在靶场中完成关卡并提交 flag，报告工坊会自动把已通关关卡整理为发现；也可以继续完成更多测试后重新生成。';
  }
  const counts = countBySeverity(findings);
  const categories = {};
  for (const { lab } of findings) categories[lab.category] = (categories[lab.category] || 0) + 1;
  const topCategories = Object.entries(categories)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name, count]) => `${name}（${count} 项）`)
    .join('、');
  const critical = findings.filter(({ lab }) => lab.severity === '严重' || lab.severity === '高危').slice(0, 3);
  const priority = critical.length
    ? `建议优先处理：${critical.map(({ lab }) => lab.title).join('、')}。`
    : '建议优先处理严重级别较高、可利用性最强的发现，并在修复后进行复测。';
  return `本次评估共确认并验证 ${findings.length} 个安全问题，其中严重 ${counts.严重} 个、高危 ${counts.高危} 个、中危 ${counts.中危} 个、低危 ${counts.低危} 个。问题主要集中在${topCategories}。${priority}`;
}

function sanitizeCell(value) {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

function buildMarkdown(state) {
  const report = { ...(state.report || {}) };
  const findings = getFindings(state);
  const counts = countBySeverity(findings);
  const generatedAt = new Date();
  const date = report.date || today();
  const title = report.projectName || '渗透测试报告';
  const summary = (report.summary || '').trim() || autoSummary(findings);
  const lines = [];

  lines.push(`# ${title}`);
  lines.push('');
  lines.push(`- **客户**：${report.client || '未填写'}`);
  lines.push(`- **测试人员**：${report.tester || state.profile?.name || '未填写'}`);
  lines.push(`- **测试日期**：${date}`);
  lines.push(`- **报告生成时间**：${generatedAt.toISOString()}`);
  lines.push(`- **评估范围**：${report.scope || '未填写'}`);
  lines.push('');

  lines.push('## 一、管理层摘要');
  lines.push('');
  lines.push(summary);
  lines.push('');
  lines.push(`| 严重级别 | 数量 |`);
  lines.push(`| --- | ---: |`);
  lines.push(`| 严重 | ${counts.严重} |`);
  lines.push(`| 高危 | ${counts.高危} |`);
  lines.push(`| 中危 | ${counts.中危} |`);
  lines.push(`| 低危 | ${counts.低危} |`);
  lines.push(`| 合计 | ${findings.length} |`);
  lines.push('');

  lines.push('## 二、发现概览');
  lines.push('');
  if (!findings.length) {
    lines.push('> 本次报告尚未纳入已确认的发现。');
    lines.push('');
  } else {
    lines.push('| 编号 | 发现 | 严重级别 | 等级 | 分类 | CWE |');
    lines.push('| --- | --- | --- | --- | --- | --- |');
    findings.forEach(({ lab }, index) => {
      const level = levelOf(lab.level);
      lines.push(`| F-${String(index + 1).padStart(2, '0')} | ${sanitizeCell(lab.title)} | ${lab.severity} | ${level.code} ${level.name} | ${lab.category} | ${lab.cwe} |`);
    });
    lines.push('');
  }

  lines.push('## 三、详细发现');
  lines.push('');
  if (!findings.length) {
    lines.push('暂无详细发现。');
    lines.push('');
  }
  findings.forEach(({ lab, note }, index) => {
    const level = levelOf(lab.level);
    lines.push(`### F-${String(index + 1).padStart(2, '0')} · ${lab.title}`);
    lines.push('');
    lines.push(`- **严重级别**：${lab.severity}`);
    lines.push(`- **风险分类**：${lab.category} · ${level.code} ${level.name}（${lab.difficulty}）`);
    lines.push(`- **OWASP 映射**：${lab.owasp}`);
    lines.push(`- **CWE**：${lab.cwe}`);
    lines.push(`- **测试入口**：${lab.entry}`);
    lines.push('');
    lines.push('**影响**');
    lines.push('');
    lines.push(lab.impact);
    lines.push('');
    lines.push('**证据与复现**');
    lines.push('');
    lines.push(lab.evidence);
    lines.push('');
    if (note.trim()) {
      lines.push('**测试记录**');
      lines.push('');
      lines.push(note.trim());
      lines.push('');
    }
    lines.push('**修复建议**');
    lines.push('');
    lines.push(lab.remediation);
    lines.push('');
    lines.push(`**复测要点**：${lab.solution?.verify || '按复现步骤重新验证，确认漏洞不再可利用。'}`);
    lines.push('');
  });

  lines.push('## 四、测试方法与说明');
  lines.push('');
  lines.push('- 评估在本地隔离的断界（BreachLab）靶场环境中完成，目标为模拟企业门户 `http://127.0.0.1:8401`。');
  lines.push('- 测试方法参考 PTES 流程、OWASP Web Security Testing Guide 与 OWASP Top 10 2021。');
  lines.push('- 每条发现均通过实际请求验证并取得 flag 作为利用证据；未纳入的条目可通过报告工坊的“纳入报告”开关调整。');
  lines.push('- 本报告为授权靶场练习产出，不包含任何真实生产系统或个人信息。');
  lines.push('');
  lines.push('## 附录：关联指南');
  lines.push('');
  const guideSlugs = new Set();
  findings.forEach(({ lab }) => {
    (lab.guides || []).forEach((slug) => guideSlugs.add(slug));
  });
  const guideMap = new Map(loadGuides().map((g) => [g.slug, g]));
  if (!guideSlugs.size) {
    lines.push('暂无（尚未有已通关关卡）。');
  } else {
    for (const slug of guideSlugs) {
      const guide = guideMap.get(slug);
      if (guide) lines.push(`- ${guide.title}`);
    }
  }
  lines.push('');
  lines.push('---');
  lines.push('');
  lines.push(`*本报告由断界 BreachLab 报告工坊生成${report.tester ? ` · 测试人员：${report.tester}` : ''}*`);
  lines.push('');

  return lines.join('\n');
}

module.exports = { SEVERITY_ORDER, getFindings, countBySeverity, autoSummary, buildMarkdown };

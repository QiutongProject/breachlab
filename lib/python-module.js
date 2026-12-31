'use strict';

const fs = require('fs');
const path = require('path');
const { renderMarkdown } = require('./markdown');

const PYTHON_DIR = path.join(__dirname, '..', 'content', 'python');
let cache = null;

const PYTHON_MODULE = {
  id: 'python-scripting',
  title: 'Python 渗透脚本',
  kicker: '独立学习模块',
  summary: '用 10 个可运行脚本，把手工验证过的漏洞沉淀成可复用的自动化工具。',
  description: '本模块独立于知识库指南，按脚本组织 10 个学习课时，拥有自己的入口、目录与进度跟踪。每完成一个课时 +20 XP。',
  setup: [
    'python -m venv .venv',
    'source .venv/bin/activate  # Windows PowerShell: .venv\\Scripts\\Activate.ps1',
    'pip install -r scripts/python/requirements.txt',
  ],
  runCommand: 'python scripts/python/01_recon.py',
  verifyCommand: 'npm run test:python',
};

function parseFrontMatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return { meta: {}, body: raw };
  const meta = {};
  for (const line of match[1].split(/\r?\n/)) {
    if (!line.trim()) continue;
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    meta[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
  }
  return { meta, body: match[2] };
}

function loadPythonLessons() {
  if (cache) return cache;
  if (!fs.existsSync(PYTHON_DIR)) {
    cache = [];
    return cache;
  }
  const files = fs
    .readdirSync(PYTHON_DIR)
    .filter((name) => name.endsWith('.md'))
    .sort();
  const lessons = files.map((file) => {
    const raw = fs.readFileSync(path.join(PYTHON_DIR, file), 'utf8');
    const { meta, body } = parseFrontMatter(raw);
    const rendered = renderMarkdown(body);
    return {
      slug: meta.slug || file.replace(/\.md$/, ''),
      order: Number(meta.order || 999),
      title: meta.title || file,
      minutes: Number(meta.minutes || 10),
      script: meta.script || '',
      labs: (meta.labs || '')
        .split(/[,，]/)
        .map((item) => item.trim())
        .filter(Boolean),
      tags: (meta.tags || '')
        .split(/[,，]/)
        .map((item) => item.trim())
        .filter(Boolean),
      summary: meta.summary || '',
      html: rendered.html,
      toc: rendered.toc,
      charCount: body.replace(/\s+/g, '').length,
    };
  });
  lessons.sort((a, b) => a.order - b.order);
  cache = lessons;
  return lessons;
}

function pythonMeta(lesson) {
  const { html, toc, ...meta } = lesson;
  return { ...meta, sections: toc.length };
}

function getPythonLesson(slug) {
  return loadPythonLessons().find((lesson) => lesson.slug === slug) || null;
}

function modulePayload() {
  const lessons = loadPythonLessons();
  return {
    ...PYTHON_MODULE,
    lessonCount: lessons.length,
    lessons: lessons.map(pythonMeta),
  };
}

module.exports = { PYTHON_MODULE, loadPythonLessons, pythonMeta, getPythonLesson, modulePayload };

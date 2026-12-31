'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { STATE_DIR } = require('./progress');

const SCRIPTS_DIR = path.join(STATE_DIR, 'python-scripts');
const INDEX_FILE = path.join(SCRIPTS_DIR, 'index.json');
const RUNS_FILE = path.join(STATE_DIR, 'python-runs.json');
const MAX_SCRIPT_BYTES = 200000;
const MAX_RUNS = 100;
const MAX_NAME_LENGTH = 80;

const DEFAULT_SCRIPT_CODE = `# 断界 BreachLab · Python 脚本工坊
import os
import requests

BASE = os.environ.get("BREACHLAB_TARGET_URL", "http://127.0.0.1:8401")
resp = requests.get(f"{BASE}/api/status", timeout=10)
print("status:", resp.status_code)
print(resp.text[:500])
`;

function ensureDir() {
  fs.mkdirSync(SCRIPTS_DIR, { recursive: true });
}

function atomicWrite(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, content, 'utf8');
  fs.renameSync(tmp, file);
}

function normalizeName(value, fallback = '未命名脚本') {
  const name = String(value || '').trim().replace(/\s+/g, ' ');
  if (!name) return fallback;
  return name.slice(0, MAX_NAME_LENGTH);
}

function validId(id) {
  return typeof id === 'string' && /^py-[a-z0-9]+-[a-f0-9]{6}$/.test(id);
}

function scriptPath(id) {
  if (!validId(id)) return null;
  return path.join(SCRIPTS_DIR, `${id}.py`);
}

function readIndex() {
  ensureDir();
  if (!fs.existsSync(INDEX_FILE)) return { scripts: [] };
  try {
    const parsed = JSON.parse(fs.readFileSync(INDEX_FILE, 'utf8'));
    const scripts = Array.isArray(parsed.scripts) ? parsed.scripts : [];
    return {
      scripts: scripts.filter((item) => item && validId(item.id)).map((item) => ({
        id: item.id,
        name: normalizeName(item.name, '未命名脚本'),
        createdAt: item.createdAt || new Date().toISOString(),
        updatedAt: item.updatedAt || item.createdAt || new Date().toISOString(),
      })),
    };
  } catch {
    return { scripts: [] };
  }
}

function writeIndex(index) {
  atomicWrite(INDEX_FILE, `${JSON.stringify(index, null, 2)}\n`);
}

function readCode(id) {
  const file = scriptPath(id);
  if (!file || !fs.existsSync(file)) return '';
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return '';
  }
}

function listScripts() {
  return readIndex().scripts
    .map((meta) => ({ ...meta, code: readCode(meta.id) }))
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
}

function getScript(id) {
  const meta = readIndex().scripts.find((item) => item.id === id);
  if (!meta) return null;
  return { ...meta, code: readCode(id) };
}

function createScript({ name, code } = {}) {
  const index = readIndex();
  const now = new Date().toISOString();
  const id = `py-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
  const meta = { id, name: normalizeName(name, '未命名脚本'), createdAt: now, updatedAt: now };
  const source = String(code === undefined || code === null || code === '' ? DEFAULT_SCRIPT_CODE : code).slice(0, MAX_SCRIPT_BYTES);
  atomicWrite(scriptPath(id), source);
  index.scripts.unshift(meta);
  writeIndex(index);
  return { ...meta, code: source };
}

function updateScript(id, patch = {}) {
  const index = readIndex();
  const meta = index.scripts.find((item) => item.id === id);
  if (!meta) return null;
  if (patch.name !== undefined) meta.name = normalizeName(patch.name, meta.name);
  if (patch.code !== undefined) {
    atomicWrite(scriptPath(id), String(patch.code || '').slice(0, MAX_SCRIPT_BYTES));
  }
  meta.updatedAt = new Date().toISOString();
  writeIndex(index);
  return { ...meta, code: readCode(id) };
}

function deleteScript(id) {
  const index = readIndex();
  const exists = index.scripts.some((item) => item.id === id);
  if (!exists) return false;
  index.scripts = index.scripts.filter((item) => item.id !== id);
  writeIndex(index);
  const file = scriptPath(id);
  if (file) {
    try {
      fs.unlinkSync(file);
    } catch {
      /* 文件可能已不存在 */
    }
  }
  return true;
}

function readRuns() {
  ensureDir();
  if (!fs.existsSync(RUNS_FILE)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(RUNS_FILE, 'utf8'));
    const runs = Array.isArray(parsed) ? parsed : parsed && Array.isArray(parsed.runs) ? parsed.runs : [];
    return runs.filter((run) => run && typeof run.id === 'string');
  } catch {
    return [];
  }
}

function writeRuns(runs) {
  atomicWrite(RUNS_FILE, `${JSON.stringify({ runs }, null, 2)}\n`);
}

function appendRun(run) {
  const runs = [run, ...readRuns()].slice(0, MAX_RUNS);
  writeRuns(runs);
  return run;
}

function listRuns(limit = 50) {
  return readRuns()
    .slice(0, Math.max(1, Math.min(MAX_RUNS, Number(limit) || 50)))
    .map((run) => {
      const { stdout, stderr, scriptCode, ...summary } = run;
      return summary;
    });
}

function getRun(id) {
  return readRuns().find((run) => run.id === id) || null;
}

module.exports = {
  SCRIPTS_DIR,
  RUNS_FILE,
  DEFAULT_SCRIPT_CODE,
  listScripts,
  getScript,
  getScriptPath: scriptPath,
  createScript,
  updateScript,
  deleteScript,
  appendRun,
  listRuns,
  getRun,
};

'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const REQUIRED_VERSION = '>=3.9';

function candidateList() {
  const list = [];
  if (process.env.PYTHON) list.push({ command: process.env.PYTHON, args: [], label: process.env.PYTHON });
  const venvWin = path.join(ROOT, '.venv', 'Scripts', 'python.exe');
  const venvUnix = path.join(ROOT, '.venv', 'bin', 'python');
  if (fs.existsSync(venvWin)) list.push({ command: venvWin, args: [], label: venvWin });
  if (fs.existsSync(venvUnix)) list.push({ command: venvUnix, args: [], label: venvUnix });
  list.push({ command: 'python3', args: [], label: 'python3' });
  list.push({ command: 'python', args: [], label: 'python' });
  if (process.platform === 'win32') list.push({ command: 'py', args: ['-3'], label: 'py -3' });
  const seen = new Set();
  return list.filter((item) => {
    const key = `${item.command}|${item.args.join(' ')}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function run(command, args, timeout = 5000) {
  try {
    return spawnSync(command, args, {
      encoding: 'utf8',
      timeout,
      windowsHide: true,
    });
  } catch (error) {
    return { status: null, stdout: '', stderr: error.message };
  }
}

function parseVersion(output) {
  const match = String(output || '').match(/Python\s+(\d+)\.(\d+)(?:\.(\d+))?/i);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3] || 0),
    text: `${match[1]}.${match[2]}.${match[3] || 0}`,
  };
}

function versionSatisfies(version) {
  if (!version) return false;
  return version.major > 3 || (version.major === 3 && version.minor >= 9);
}

function probeCandidate(candidate) {
  const versionResult = run(candidate.command, [...candidate.args, '--version']);
  if (versionResult.status !== 0) return null;
  const version = parseVersion(`${versionResult.stdout || ''}\n${versionResult.stderr || ''}`);
  if (!version) return null;

  const requestsResult = run(candidate.command, [
    ...candidate.args,
    '-c',
    "import requests; print(requests.__version__)",
  ]);
  let requestsVersion = '';
  if (requestsResult.status === 0) {
    const lines = String(requestsResult.stdout || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    requestsVersion = lines[lines.length - 1] || 'unknown';
  }

  return {
    command: candidate.command,
    args: candidate.args,
    label: candidate.label,
    major: version.major,
    minor: version.minor,
    version: version.text,
    versionOk: versionSatisfies(version),
    requestsAvailable: requestsResult.status === 0,
    requestsVersion,
    installCommand: `${candidate.label} -m pip install -r scripts/python/requirements.txt`,
  };
}

function resolvePythonRuntime() {
  let fallback = null;
  for (const candidate of candidateList()) {
    const info = probeCandidate(candidate);
    if (!info) continue;
    if (info.versionOk && info.requestsAvailable) return info;
    if (!fallback || (info.versionOk && !fallback.versionOk)) fallback = info;
  }
  return fallback;
}

function checkPythonEnvironment() {
  const checkedAt = new Date().toISOString();
  const info = resolvePythonRuntime();
  if (info) return buildResult(info, Boolean(info.versionOk && info.requestsAvailable), checkedAt);

  return {
    checkedAt,
    ok: false,
    pythonAvailable: false,
    version: null,
    versionOk: false,
    executable: null,
    requiredVersion: REQUIRED_VERSION,
    requestsAvailable: false,
    requestsVersion: '',
    installCommand: 'python -m pip install -r scripts/python/requirements.txt',
    hints: [
      '未检测到 Python 3.9+，Python 脚本模块暂时无法执行命令。',
      '请安装 Python 3.9 或更高版本，并确保 python / python3 在 PATH 中；也可以在项目目录创建 .venv 后重试。',
    ],
  };
}

function buildResult(info, ok, checkedAt) {
  const hints = [];
  if (!info.versionOk) hints.push(`检测到 Python ${info.version}，但本模块需要 ${REQUIRED_VERSION}。`);
  if (!info.requestsAvailable) hints.push(`缺少 Python 依赖 requests，请执行：${info.installCommand}`);
  return {
    checkedAt,
    ok,
    pythonAvailable: true,
    version: info.version,
    versionOk: info.versionOk,
    executable: info.label,
    requiredVersion: REQUIRED_VERSION,
    requestsAvailable: info.requestsAvailable,
    requestsVersion: info.requestsVersion || '',
    installCommand: info.installCommand,
    hints,
  };
}

module.exports = { checkPythonEnvironment, resolvePythonRuntime, REQUIRED_VERSION };

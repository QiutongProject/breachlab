'use strict';

const crypto = require('crypto');
const path = require('path');
const { spawn } = require('child_process');
const { resolvePythonRuntime } = require('./python-env');
const { getScript, getScriptPath, appendRun } = require('./python-scripts');

const ROOT = path.join(__dirname, '..');
const MAX_OUTPUT = 200000;
const DEFAULT_TIMEOUT = Math.max(1000, Number(process.env.PYTHON_RUN_TIMEOUT_MS) || 30000);

function extractFlags(text) {
  const flags = new Set();
  for (const match of String(text || '').matchAll(/FLAG\{[^}\r\n]+\}/g)) flags.add(match[0]);
  return [...flags];
}

function startPythonRun(scriptId, options = {}) {
  const onEvent = typeof options.onEvent === 'function' ? options.onEvent : () => {};
  const timeoutMs = Math.max(1000, Math.min(300000, Number(options.timeoutMs) || DEFAULT_TIMEOUT));
  const emit = (event) => {
    try {
      onEvent(event);
    } catch {
      /* 客户端可能已断开 */
    }
  };

  const script = getScript(scriptId);
  const runId = `run-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
  const startedAt = new Date().toISOString();
  const startedMs = Date.now();
  let child = null;
  let timer = null;
  let finalized = false;
  let cancelled = false;
  let timedOut = false;
  let resolvePromise;
  let stdout = '';
  let stderr = '';
  let truncated = false;
  let errorMessage = null;
  let pythonLabel = '';
  let runtime = null;

  const promise = new Promise((resolve) => {
    resolvePromise = resolve;
  });

  function finish(code, signal, extra = {}) {
    if (finalized) return;
    finalized = true;
    if (timer) clearTimeout(timer);
    const record = {
      id: runId,
      scriptId,
      scriptName: script ? script.name : '未知脚本',
      scriptCode: script ? script.code : '',
      startedAt,
      finishedAt: new Date().toISOString(),
      durationMs: Date.now() - startedMs,
      exitCode: code,
      signal: signal || null,
      timedOut: Boolean(extra.timedOut || timedOut),
      cancelled: Boolean(cancelled),
      error: extra.error || errorMessage || (timedOut ? `执行超时（${timeoutMs} ms）` : null),
      python: pythonLabel,
      stdout,
      stderr,
      flags: extractFlags(`${stdout}\n${stderr}`),
    };
    try {
      appendRun(record);
    } catch (error) {
      emit({ type: 'error', message: `保存运行历史失败：${error.message}` });
    }
    emit({
      type: 'exit',
      runId,
      historyId: runId,
      exitCode: record.exitCode,
      signal: record.signal,
      timedOut: record.timedOut,
      cancelled: record.cancelled,
      durationMs: record.durationMs,
      flags: record.flags,
      error: record.error,
      python: record.python,
    });
    resolvePromise(record);
  }

  if (!script) {
    errorMessage = '脚本不存在';
    emit({ type: 'error', message: errorMessage });
    finish(null, null, { error: errorMessage });
    return { promise, cancel() {} };
  }

  runtime = resolvePythonRuntime();
  pythonLabel = runtime ? `${runtime.version} (${runtime.label})` : '';

  if (!runtime || !runtime.versionOk || !runtime.requestsAvailable) {
    const hints = [];
    if (!runtime) {
      hints.push('未检测到 Python 3.9+');
    } else {
      if (!runtime.versionOk) hints.push(`检测到 Python ${runtime.version}，但需要 >=3.9`);
      if (!runtime.requestsAvailable) hints.push(`缺少 requests，请执行：${runtime.installCommand}`);
    }
    errorMessage = `Python 环境未就绪：${hints.join('；')}`;
    emit({ type: 'error', message: errorMessage, hints });
    finish(null, null, { error: errorMessage });
    return { promise, cancel() {} };
  }

  emit({
    type: 'start',
    runId,
    scriptId,
    scriptName: script.name,
    python: pythonLabel,
    startedAt,
    timeoutMs,
  });

  const env = {
    ...process.env,
    PYTHONUNBUFFERED: '1',
    PYTHONIOENCODING: 'utf-8',
    BREACHLAB_TARGET_URL: options.targetUrl || process.env.BREACHLAB_TARGET_URL || 'http://127.0.0.1:8401',
    BREACHLAB_CONTROL_URL: options.controlUrl || process.env.BREACHLAB_CONTROL_URL || 'http://127.0.0.1:8400',
    PYTHONPATH: [path.join(ROOT, 'scripts', 'python'), process.env.PYTHONPATH].filter(Boolean).join(path.delimiter),
  };

  try {
    child = spawn(runtime.command, [...runtime.args, '-u', getScriptPath(scriptId)], {
      cwd: ROOT,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
  } catch (error) {
    errorMessage = `启动 Python 失败：${error.message}`;
    emit({ type: 'error', message: errorMessage });
    finish(null, null, { error: errorMessage });
    return { promise, cancel() {} };
  }

  timer = setTimeout(() => {
    timedOut = true;
    emit({ type: 'error', message: `执行超时（${timeoutMs} ms），正在终止进程` });
    try {
      child.kill('SIGTERM');
      setTimeout(() => {
        if (!finalized && child) {
          try {
            child.kill('SIGKILL');
          } catch {
            /* ignore */
          }
        }
      }, 800).unref();
    } catch {
      /* ignore */
    }
  }, timeoutMs);

  child.stdout.on('data', (chunk) => {
    const text = chunk.toString('utf8');
    if (!text) return;
    const room = MAX_OUTPUT - stdout.length;
    if (room <= 0) {
      if (!truncated) {
        truncated = true;
        emit({ type: 'notice', message: '输出超过限制，后续内容已截断' });
      }
      return;
    }
    const slice = text.slice(0, room);
    stdout += slice;
    emit({ type: 'stdout', data: slice });
    if (slice.length < text.length && !truncated) {
      truncated = true;
      emit({ type: 'notice', message: '输出超过限制，后续内容已截断' });
    }
  });

  child.stderr.on('data', (chunk) => {
    const text = chunk.toString('utf8');
    if (!text) return;
    const room = MAX_OUTPUT - stderr.length;
    if (room <= 0) {
      if (!truncated) {
        truncated = true;
        emit({ type: 'notice', message: '输出超过限制，后续内容已截断' });
      }
      return;
    }
    const slice = text.slice(0, room);
    stderr += slice;
    emit({ type: 'stderr', data: slice });
    if (slice.length < text.length && !truncated) {
      truncated = true;
      emit({ type: 'notice', message: '输出超过限制，后续内容已截断' });
    }
  });

  child.on('error', (error) => {
    errorMessage = errorMessage || `Python 进程错误：${error.message}`;
    emit({ type: 'error', message: errorMessage });
    finish(null, null, { error: errorMessage });
  });

  child.on('close', (code, signal) => {
    if (cancelled) errorMessage = errorMessage || '运行被取消';
    finish(code, signal, { timedOut, error: errorMessage });
  });

  return {
    promise,
    cancel() {
      if (finalized) return;
      cancelled = true;
      if (child) {
        try {
          child.kill('SIGTERM');
          setTimeout(() => {
            if (!finalized && child) {
              try {
                child.kill('SIGKILL');
              } catch {
                /* ignore */
              }
            }
          }, 800).unref();
        } catch {
          /* ignore */
        }
      }
    },
  };
}

module.exports = { startPythonRun, extractFlags, DEFAULT_TIMEOUT };

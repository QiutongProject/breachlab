'use strict';

const fs = require('fs');
const path = require('path');
const { LABS, LEVELS } = require('../data/labs');
const { PROJECTS } = require('../data/projects');
const { loadGuides } = require('./guides');
const { loadPythonLessons } = require('./python-module');

const DATA_FILE = process.env.BREACHLAB_PROGRESS || path.join(__dirname, '..', 'data', 'progress.json');
const STATE_DIR = path.resolve(path.dirname(DATA_FILE));

const POINTS = { lesson: 20, python: 20, milestone: 25 };

const RANKS = [
  { min: 0, name: '见习探员', label: '刚进入靶场，先熟悉 HTTP 与信息收集' },
  { min: 600, name: '初级安全工程师', label: '能够独立完成常见 Web 漏洞复现' },
  { min: 1600, name: '渗透测试工程师', label: '能完成完整 Web 渗透并写出清晰发现' },
  { min: 3000, name: '高级渗透测试工程师', label: '能处理服务端利用链与复杂业务逻辑' },
  { min: 5000, name: '安全专家', label: '具备高级利用、云原生与综合评估能力' },
  { min: 7500, name: '首席安全顾问', label: '完成全部关卡与项目，能独立交付与答辩' },
];

const CATEGORY_ORDER = ['信息收集', '认证与会话', '注入', '客户端', '文件与执行', '服务端', 'API 安全', '业务逻辑', '高级利用', '云原生与供应链'];

function today() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function defaultReport() {
  return {
    projectName: '星港科技 Web 应用渗透测试报告',
    client: '星港科技（BreachLab 模拟靶场）',
    tester: '',
    date: '',
    scope: 'http://127.0.0.1:8401 星港科技员工门户（本地靶场全部页面与 API）；控制台 127.0.0.1:8400 仅作为学习平台，不纳入测试范围。',
    summary: '',
    excluded: [],
  };
}

function defaultState() {
  return {
    profile: { name: '安全学员' },
    solved: {},
    lessons: {},
    python: {},
    projects: {},
    notes: {},
    report: defaultReport(),
    createdAt: new Date().toISOString(),
  };
}

function normalize(raw) {
  const base = defaultState();
  const state = { ...base, ...(raw && typeof raw === 'object' ? raw : {}) };
  state.profile = { ...base.profile, ...(state.profile || {}) };
  state.solved = state.solved && typeof state.solved === 'object' ? state.solved : {};
  state.lessons = state.lessons && typeof state.lessons === 'object' ? state.lessons : {};
  state.python = state.python && typeof state.python === 'object' ? state.python : {};
  state.projects = state.projects && typeof state.projects === 'object' ? state.projects : {};
  state.notes = state.notes && typeof state.notes === 'object' ? state.notes : {};
  state.report = { ...defaultReport(), ...(state.report || {}) };
  state.report.excluded = Array.isArray(state.report.excluded) ? state.report.excluded : [];
  return state;
}

function loadState() {
  if (!fs.existsSync(DATA_FILE)) return defaultState();
  try {
    return normalize(JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')));
  } catch {
    return defaultState();
  }
}

function saveState(state) {
  const dir = path.dirname(DATA_FILE);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${DATA_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(normalize(state), null, 2), 'utf8');
  fs.renameSync(tmp, DATA_FILE);
}

function decorate(state) {
  const guides = loadGuides();
  const guideSlugs = new Set(guides.map((g) => g.slug));
  const pythonLessons = loadPythonLessons();
  const pythonSlugs = new Set(pythonLessons.map((lesson) => lesson.slug));
  const projectIds = new Set(PROJECTS.map((p) => p.id));

  const solved = {};
  for (const lab of LABS) {
    const rec = state.solved[lab.id];
    if (rec) solved[lab.id] = { at: rec.at || null, points: lab.points };
  }
  const lessons = {};
  for (const slug of Object.keys(state.lessons)) {
    if (guideSlugs.has(slug)) lessons[slug] = state.lessons[slug];
  }
  const python = {};
  for (const slug of Object.keys(state.python)) {
    if (pythonSlugs.has(slug)) python[slug] = state.python[slug];
  }
  const projects = {};
  let milestonesDone = 0;
  const milestoneTotal = PROJECTS.reduce((sum, p) => sum + p.milestones.length, 0);
  const projectProgress = {};
  for (const project of PROJECTS) {
    const saved = state.projects[project.id] || {};
    const savedMs = saved.milestones && typeof saved.milestones === 'object' ? saved.milestones : {};
    const cleaned = {};
    for (const ms of project.milestones) {
      if (savedMs[ms.id]) cleaned[ms.id] = savedMs[ms.id];
    }
    const done = Object.keys(cleaned).length;
    milestonesDone += done;
    if (done > 0) projects[project.id] = { milestones: cleaned };
    projectProgress[project.id] = { done, total: project.milestones.length, pct: done / project.milestones.length };
  }

  const labPoints = LABS.reduce((sum, lab) => sum + (solved[lab.id] ? lab.points : 0), 0);
  const lessonsDone = Object.keys(lessons).length;
  const lessonPoints = lessonsDone * POINTS.lesson;
  const pythonDone = Object.keys(python).length;
  const pythonPoints = pythonDone * POINTS.python;
  const milestonePoints = milestonesDone * POINTS.milestone;
  const xp = labPoints + lessonPoints + pythonPoints + milestonePoints;

  let rankIndex = 0;
  for (let i = 0; i < RANKS.length; i += 1) {
    if (xp >= RANKS[i].min) rankIndex = i;
  }
  const rank = { ...RANKS[rankIndex], index: rankIndex };
  const nextRank = RANKS[rankIndex + 1] || null;
  const rankPct = nextRank ? Math.min(1, Math.max(0, (xp - rank.min) / (nextRank.min - rank.min))) : 1;
  const xpToNext = nextRank ? Math.max(0, nextRank.min - xp) : 0;

  const levelStats = LEVELS.map((level) => {
    const labs = LABS.filter((l) => l.level === level.id);
    const done = labs.filter((l) => solved[l.id]).length;
    const points = labs.reduce((sum, l) => sum + (solved[l.id] ? l.points : 0), 0);
    const total = labs.reduce((sum, l) => sum + l.points, 0);
    const levelGuides = guides.filter((g) => g.level === level.id);
    const guidesDone = levelGuides.filter((g) => lessons[g.slug]).length;
    return { id: level.id, code: level.code, name: level.name, title: level.title, solved: done, total: labs.length, pct: done / labs.length, points, totalPoints: total, guidesDone, guidesTotal: levelGuides.length };
  });

  const categoryStats = CATEGORY_ORDER.map((category) => {
    const labs = LABS.filter((l) => l.category === category);
    const done = labs.filter((l) => solved[l.id]).length;
    return { category, solved: done, total: labs.length, pct: labs.length ? done / labs.length : 0 };
  }).filter((c) => c.total > 0);

  const recent = Object.entries(solved)
    .filter(([, rec]) => rec.at)
    .map(([id, rec]) => {
      const lab = LABS.find((l) => l.id === id);
      return { id, at: rec.at, points: lab.points, title: lab.title, level: lab.level, category: lab.category };
    })
    .sort((a, b) => new Date(b.at) - new Date(a.at))
    .slice(0, 8);

  return {
    profile: state.profile,
    solved,
    lessons,
    python,
    projects: projects,
    projectProgress,
    notes: state.notes,
    report: state.report,
    xp,
    rank,
    nextRank,
    xpToNext,
    rankPct,
    stats: {
      labsSolved: Object.keys(solved).length,
      labsTotal: LABS.length,
      labPoints,
      labsPointsTotal: LABS.reduce((sum, l) => sum + l.points, 0),
      lessonsDone,
      lessonsTotal: guides.length,
      lessonPoints,
      pythonDone,
      pythonTotal: pythonLessons.length,
      pythonPoints,
      milestonesDone,
      milestonesTotal: milestoneTotal,
      milestonePoints,
      totalXp: xp,
    },
    levelStats,
    categoryStats,
    recent,
    ranks: RANKS.map((r, index) => ({ ...r, index, current: index === rankIndex })),
  };
}

// ─────────────────────────── 状态变更 ───────────────────────────

function getPublicState() {
  return decorate(loadState());
}

function recordSolve(labId, flag) {
  const lab = LABS.find((l) => l.id === labId);
  if (!lab) return { error: 'not_found' };
  const state = loadState();
  if (state.solved[labId]) {
    return { correct: true, firstSolve: false, points: 0, lab, state: decorate(state) };
  }
  if (String(flag || '').trim() !== lab.flag) {
    return { correct: false, firstSolve: false, points: 0, lab, state: decorate(state) };
  }
  state.solved[labId] = { at: new Date().toISOString(), flag: lab.flag };
  saveState(state);
  return { correct: true, firstSolve: true, points: lab.points, lab, state: decorate(state) };
}

function setLesson(slug, done) {
  const guide = loadGuides().find((g) => g.slug === slug);
  if (!guide) return null;
  const state = loadState();
  if (done) state.lessons[slug] = new Date().toISOString();
  else delete state.lessons[slug];
  saveState(state);
  return decorate(state);
}

function setPythonDone(slug, done) {
  const lesson = loadPythonLessons().find((item) => item.slug === slug);
  if (!lesson) return null;
  const state = loadState();
  if (done) state.python[slug] = new Date().toISOString();
  else delete state.python[slug];
  saveState(state);
  return decorate(state);
}

function setMilestone(projectId, milestoneId, done) {
  const project = PROJECTS.find((p) => p.id === projectId);
  if (!project || !project.milestones.some((m) => m.id === milestoneId)) return null;
  const state = loadState();
  if (!state.projects[projectId]) state.projects[projectId] = { milestones: {} };
  if (!state.projects[projectId].milestones) state.projects[projectId].milestones = {};
  if (done) state.projects[projectId].milestones[milestoneId] = new Date().toISOString();
  else delete state.projects[projectId].milestones[milestoneId];
  saveState(state);
  return decorate(state);
}

function setNote(labId, text) {
  if (!LABS.some((l) => l.id === labId)) return null;
  const state = loadState();
  const value = String(text || '').slice(0, 6000);
  if (value.trim()) state.notes[labId] = value;
  else delete state.notes[labId];
  saveState(state);
  return decorate(state);
}

function setProfile(name) {
  const state = loadState();
  const value = String(name || '').trim().slice(0, 40);
  state.profile.name = value || '安全学员';
  saveState(state);
  return decorate(state);
}

function setReport(patch) {
  const state = loadState();
  const next = { ...state.report, ...(patch || {}) };
  state.report = {
    ...defaultReport(),
    ...next,
    excluded: Array.isArray(next.excluded) ? next.excluded.filter((id) => LABS.some((l) => l.id === id)) : [],
  };
  for (const key of ['projectName', 'client', 'tester', 'date', 'scope', 'summary']) {
    state.report[key] = String(state.report[key] ?? '').slice(0, key === 'summary' ? 12000 : 600);
  }
  saveState(state);
  return decorate(state);
}

function resetState() {
  const previous = loadState();
  const state = defaultState();
  state.profile.name = previous.profile.name || baseProfileName();
  state.report.date = '';
  saveState(state);
  return decorate(state);
}

function baseProfileName() {
  return '安全学员';
}

module.exports = {
  RANKS,
  POINTS,
  CATEGORY_ORDER,
  DATA_FILE,
  STATE_DIR,
  today,
  loadState,
  saveState,
  getPublicState,
  recordSolve,
  setLesson,
  setPythonDone,
  setMilestone,
  setNote,
  setProfile,
  setReport,
  resetState,
};

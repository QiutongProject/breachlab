/* global window, document, location, fetch, FormData, IntersectionObserver, requestAnimationFrame */
(function () {
  'use strict';

  // ───────────────────────────── 全局状态 ─────────────────────────────

  const S = {
    data: null,
    route: { name: 'overview', id: null },
    guideCache: new Map(),
    pythonCache: new Map(),
    ui: {
      sidebarOpen: false,
      labTab: 'all',
      labLevel: 'all',
      labCategory: 'all',
      labQuery: '',
      pathLevel: null,
      projectLevel: 'all',
      guideLevel: null,
      guideQuery: '',
      toolCategory: '侦察与测绘',
      toolQuery: '',
      currentLab: null,
      labHints: {},
      labSolutionOpen: false,
      labError: '',
      labNoteDraft: null,
      labNoteMsg: '',
      loadingGuide: null,
      guideError: '',
      loadingPython: null,
      pythonError: '',
      pythonEnvBusy: false,
      pythonScripts: null,
      pythonScriptsLoading: false,
      pythonScriptsError: '',
      pythonScriptId: null,
      pythonRuns: null,
      pythonRunning: false,
      pythonOutputParts: [],
      pythonRunStatus: '',
      pythonRunDetail: null,
      tocObserver: null,
      reportDirty: false,
      reportSavedAt: null,
    },
  };

  const SEV_ORDER = { 严重: 0, 高危: 1, 中危: 2, 低危: 3 };
  const SEV_CLASS = { 严重: 'critical', 高危: 'high', 中危: 'medium', 低危: 'low' };

  // ───────────────────────────── 基础工具 ─────────────────────────────

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function fmtNum(n) {
    return Number(n || 0).toLocaleString('zh-CN');
  }

  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function fmtDateTime(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }

  function fmtRelative(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfDate = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const days = Math.round((startOfToday - startOfDate) / 86400000);
    if (days <= 0) return '今天';
    if (days === 1) return '昨天';
    if (days < 7) return `${days} 天前`;
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function pct(value) {
    return `${Math.round(Math.max(0, Math.min(1, Number(value) || 0)) * 100)}%`;
  }

  function getLevel(id) {
    return S.data.levels.find((level) => level.id === Number(id)) || S.data.levels[0];
  }

  function levelLabel(id) {
    const level = getLevel(id);
    return `${level.code} · ${level.name}`;
  }

  function getLab(id) {
    return S.data.labs.find((lab) => lab.id === id) || null;
  }

  function getGuideMeta(slug) {
    return S.data.guides.find((guide) => guide.slug === slug) || null;
  }

  function getPythonLessonMeta(slug) {
    return ((S.data.pythonModule && S.data.pythonModule.lessons) || []).find((lesson) => lesson.slug === slug) || null;
  }

  function getPythonScriptById(id) {
    return ((S.ui && S.ui.pythonScripts) || []).find((script) => script.id === id) || null;
  }

  function getProject(id) {
    return S.data.projects.find((project) => project.id === id) || null;
  }

  function getTool(id) {
    return S.data.tools.find((tool) => tool.id === id) || null;
  }

  function isSolved(labId) {
    return Boolean(S.data && S.data.state.solved[labId]);
  }

  function isLessonRead(slug) {
    return Boolean(S.data && S.data.state.lessons[slug]);
  }

  function isPythonDone(slug) {
    return Boolean(S.data && S.data.state.python && S.data.state.python[slug]);
  }

  function linkify(text) {
    return esc(text).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');
  }

  function hostOf(url) {
    try {
      return new URL(url).host;
    } catch (error) {
      return String(url || '');
    }
  }

  // ───────────────────────────── 图标 ─────────────────────────────

  const ICONS = {
    overview: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    path: '<path d="M4 18c4.2 0 3.8-6 8-6s3.8-6 8-6"/><circle cx="4" cy="18" r="1.6"/><circle cx="20" cy="6" r="1.6"/>',
    terminal: '<polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/>',
    code: '<polyline points="8 7 3 12 8 17"/><polyline points="16 7 21 12 16 17"/><line x1="14" y1="4.5" x2="10" y2="19.5"/>',
    folder: '<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2h7.5A2.5 2.5 0 0 1 21 9.5v7A2.5 2.5 0 0 1 18.5 19h-13A2.5 2.5 0 0 1 3 16.5z"/>',
    book: '<path d="M5 4.5A2.5 2.5 0 0 1 7.5 2H19v17H7.5A2.5 2.5 0 0 0 5 21.5z"/><path d="M5 19a2.5 2.5 0 0 1 2.5-2.5H19"/>',
    tool: '<path d="M14.5 6.5a4 4 0 0 0-5.2 5.2L4 17l3 3 5.3-5.3a4 4 0 0 0 5.2-5.2l-2.6 2.6-2.3-.7-.7-2.3z"/>',
    report: '<path d="M6 2.5h8.5L19 7v14.5H6z"/><path d="M14.5 2.5V7H19"/><path d="M9 12h6M9 16h6M9 8h2.5"/>',
    settings: '<line x1="4" y1="6" x2="20" y2="6"/><circle cx="9" cy="6" r="2"/><line x1="4" y1="12" x2="20" y2="12"/><circle cx="15" cy="12" r="2"/><line x1="4" y1="18" x2="20" y2="18"/><circle cx="7" cy="18" r="2"/>',
    search: '<circle cx="11" cy="11" r="7"/><line x1="16.5" y1="16.5" x2="21" y2="21"/>',
    arrowRight: '<line x1="4" y1="12" x2="19" y2="12"/><polyline points="13 6 19 12 13 18"/>',
    chevronRight: '<polyline points="9 5 16 12 9 19"/>',
    check: '<polyline points="4.5 12.5 9.5 17.5 19.5 6.5"/>',
    close: '<line x1="5" y1="5" x2="19" y2="19"/><line x1="19" y1="5" x2="5" y2="19"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    external: '<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v4.5A1.5 1.5 0 0 1 16.5 20h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><polyline points="12 7 12 12 15.5 14"/>',
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="0.8" fill="currentColor" stroke="none"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><line x1="12" y1="11" x2="12" y2="16"/><circle cx="12" cy="7.6" r="0.9" fill="currentColor" stroke="none"/>',
    menu: '<line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/>',
    download: '<path d="M12 4v11"/><polyline points="7 11 12 16 17 11"/><path d="M5 20h14"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14.6-3.5"/><polyline points="4 4 4 9 9 9"/><path d="M4 13a8 8 0 0 0 14.6 3.5"/><polyline points="20 20 20 15 15 15"/>',
    alert: '<path d="M12 4l9 15.5H3z"/><line x1="12" y1="9.5" x2="12" y2="14"/><circle cx="12" cy="17" r="0.8" fill="currentColor" stroke="none"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
    flag: '<path d="M6 21V4"/><path d="M6 4h11l-2.5 4L17 12H6"/>',
  };

  function icon(name, size = 16) {
    const body = ICONS[name] || '';
    return `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  }

  function logoMark(cls = 'brand-mark') {
    return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v16H4z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M15 4l-5 6.5 4.4 3.4-3.4 6.1" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
  }

  // ───────────────────────────── API ─────────────────────────────

  async function api(url, options = {}) {
    const opts = { ...options, headers: { 'Content-Type': 'application/json', ...(options.headers || {}) } };
    const res = await fetch(url, opts);
    let data = null;
    try {
      data = await res.json();
    } catch (error) {
      data = { error: '响应解析失败' };
    }
    if (!res.ok) {
      const err = new Error((data && data.error) || `请求失败（${res.status}）`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function applyState(state) {
    if (state) S.data.state = state;
  }

  let toastTimer = null;
  function toast(message) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => el.classList.remove('show'), 2600);
  }

  async function copyToClipboard(text) {
    const value = String(text || '');
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(value);
      } else {
        const ta = document.createElement('textarea');
        ta.value = value;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      toast('已复制到剪贴板');
    } catch (error) {
      toast('复制失败，请手动选择文本');
    }
  }

  // ───────────────────────────── 路由与壳层 ─────────────────────────────

  function parseRoute() {
    const raw = (location.hash || '').replace(/^#\/?/, '');
    const parts = raw.split('/').filter(Boolean).map((part) => {
      try {
        return decodeURIComponent(part);
      } catch (error) {
        return part;
      }
    });
    const head = parts[0] || 'overview';
    if (head === 'labs') return parts[1] ? { name: 'lab', id: parts[1] } : { name: 'labs', id: null };
    if (head === 'knowledge') return parts[1] ? { name: 'guide', id: parts[1] } : { name: 'knowledge', id: null };
    if (head === 'python') {
      if (parts[1] === 'workspace') return { name: 'pythonWorkspace', id: null };
      return parts[1] ? { name: 'pythonLesson', id: parts[1] } : { name: 'python', id: null };
    }
    if (head === 'projects') return parts[1] ? { name: 'project', id: parts[1] } : { name: 'projects', id: null };
    if (['overview', 'path', 'tools', 'report', 'settings'].includes(head)) return { name: head, id: null };
    return { name: 'overview', id: null };
  }

  function navKey(route) {
    if (route.name === 'lab') return 'labs';
    if (route.name === 'guide') return 'knowledge';
    if (route.name === 'pythonLesson' || route.name === 'pythonWorkspace') return 'python';
    if (route.name === 'project') return 'projects';
    return route.name;
  }

  function prepareRoute() {
    const route = S.route;
    S.ui.sidebarOpen = false;
    if (route.name === 'lab') {
      if (S.ui.currentLab !== route.id) {
        S.ui.currentLab = route.id;
        S.ui.labHints = {};
        S.ui.labError = '';
        S.ui.labNoteDraft = null;
        S.ui.labNoteMsg = '';
        const lab = getLab(route.id);
        S.ui.labSolutionOpen = Boolean(lab && isSolved(lab.id));
      }
    }
    if (route.name === 'guide') {
      S.ui.guideError = '';
      if (S.ui.loadingGuide && S.ui.loadingGuide !== route.id) S.ui.loadingGuide = null;
    }
    if (route.name === 'pythonLesson') {
      S.ui.pythonError = '';
      if (S.ui.loadingPython && S.ui.loadingPython !== route.id) S.ui.loadingPython = null;
    }
    if (route.name === 'report') {
      if (!S.data.state.report.date) S.data.state.report.date = todayStr();
    }
  }

  function sidebarHtml() {
    const nav = [
      ['overview', '#/overview', '总览', 'overview', '学习'],
      ['path', '#/path', '学习路径', 'path', '学习'],
      ['labs', '#/labs', '靶场', 'terminal', '学习'],
      ['projects', '#/projects', '实战项目', 'folder', '学习'],
      ['python', '#/python', 'Python 脚本', 'code', '学习'],
      ['knowledge', '#/knowledge', '知识库', 'book', '资源'],
      ['tools', '#/tools', '工具速查', 'tool', '资源'],
      ['report', '#/report', '报告工坊', 'report', '输出'],
    ];
    const active = navKey(S.route);
    const groups = ['学习', '资源', '输出'];
    const navHtml = groups
      .map((group) => {
        const items = nav
          .filter((item) => item[4] === group)
          .map(
            ([key, href, label, iconName]) =>
              `<a class="nav-link ${active === key ? 'active' : ''}" href="${href}" ${active === key ? 'aria-current="page"' : ''}>${icon(iconName)}<span class="nav-text">${label}</span></a>`
          )
          .join('');
        return `<div class="nav-label">${group}</div>${items}`;
      })
      .join('');
    const st = S.data.state;
    const initial = (st.profile.name || '学').trim().slice(0, 1).toUpperCase();
    return `
      <div class="sidebar-top">
        <button class="icon-btn sidebar-close" type="button" data-action="close-sidebar" aria-label="关闭导航">${icon('close', 16)}</button>
        <a class="brand" href="#/overview" aria-label="断界 BreachLab 首页">
          ${logoMark()}
          <span class="brand-copy"><span class="brand-name">断界</span><span class="brand-sub">渗透测试实训靶场</span></span>
        </a>
        <a class="scope" href="${S.data.product.targetBase}" target="_blank" rel="noopener" title="打开星港科技靶场门户：${esc(S.data.product.targetBase)}">
          <span class="scope-dot" aria-hidden="true"></span>
          <span class="scope-copy"><span class="scope-label">漏洞靶场</span><span class="scope-host mono">${esc(hostOf(S.data.product.targetBase))}</span></span>
          ${icon('external', 14)}
        </a>
      </div>
      <nav class="nav" aria-label="主导航">
        ${navHtml}
        <div class="nav-label nav-label-last">系统</div>
        <a class="nav-link ${active === 'settings' ? 'active' : ''}" href="#/settings" ${active === 'settings' ? 'aria-current="page"' : ''}>${icon('settings')}<span class="nav-text">设置</span></a>
      </nav>
      <div class="sidebar-foot">
        <div class="profile-row">
          <span class="avatar" aria-hidden="true">${esc(initial)}</span>
          <span class="profile-copy"><span class="profile-name">${esc(st.profile.name)}</span><span class="profile-rank">${esc(st.rank.name)}</span></span>
          <span class="profile-xp mono" title="累计经验">${fmtNum(st.xp)}</span>
        </div>
      </div>`;
  }

  function mobileTopbarHtml() {
    const st = S.data.state;
    return `
      <button class="icon-btn" type="button" data-action="toggle-sidebar" aria-label="打开导航" aria-expanded="false">${icon('menu', 18)}</button>
      <a class="brand brand-compact" href="#/overview">${logoMark('brand-mark small')}<span class="brand-name">断界</span></a>
      <span class="mobile-rank">${esc(st.rank.name)}</span>`;
  }

  function toggleSidebar(open) {
    const sidebar = document.getElementById('sidebar');
    const scrim = document.getElementById('sidebar-scrim');
    const btn = document.querySelector('[data-action="toggle-sidebar"]');
    S.ui.sidebarOpen = open;
    if (sidebar) sidebar.classList.toggle('open', open);
    if (scrim) scrim.hidden = !open;
    if (btn) btn.setAttribute('aria-expanded', String(open));
    document.body.classList.toggle('nav-open', open);
  }

  // ───────────────────────────── 总览 ─────────────────────────────

  function renderOverview() {
    const st = S.data.state;
    const nextLab = S.data.labs.slice().sort((a, b) => a.order - b.order).find((lab) => !isSolved(lab.id)) || null;
    const nextGuide = S.data.guides.find((guide) => !isLessonRead(guide.slug)) || null;
    const nextProject = S.data.projects.find((project) => {
      const prog = st.projectProgress[project.id];
      return !prog || prog.done < prog.total;
    }) || null;
    const currentLevelId = nextLab ? nextLab.level : 4;
    const recent = st.recent.slice(0, 3);

    const levelCells = st.levelStats
      .map(
        (ls) => `
      <button class="level-cell ${ls.id === currentLevelId ? 'current' : ''}" type="button" data-action="filter-level" data-level="${ls.id}">
        <span class="level-cell-head"><span class="level-code mono">${ls.code}</span><span class="level-name">${ls.name}</span></span>
        <span class="level-cell-count mono">${ls.solved}<span>/${ls.total}</span></span>
        <span class="bar"><i style="width:${pct(ls.pct)}"></i></span>
        <span class="level-cell-foot">${ls.title}</span>
      </button>`
      )
      .join('');

    let nextPanel;
    if (nextLab) {
      const level = getLevel(nextLab.level);
      nextPanel = `
        <div class="next-tags"><span class="pill pill-outline">${level.code} · ${level.name}</span><span class="mono muted">+${nextLab.points} XP</span></div>
        <h3 class="next-title"><a href="#/labs/${nextLab.id}">${esc(nextLab.title)}</a></h3>
        <p class="next-summary">${esc(nextLab.summary)}</p>
        <div class="next-meta">${icon('clock', 14)}<span>约 ${nextLab.minutes} 分钟</span><span class="dot-sep">·</span><span>${esc(nextLab.category)}</span></div>
        <a class="btn btn-primary" href="#/labs/${nextLab.id}">进入关卡 ${icon('arrowRight', 14)}</a>
        ${nextGuide ? `<p class="next-secondary">或先读 <a class="text-link" href="#/knowledge/${nextGuide.slug}">${esc(nextGuide.title)}</a></p>` : '<p class="next-secondary">全部指南已读完</p>'}`;
    } else {
      nextPanel = `
        <div class="next-tags"><span class="pill pill-positive">${icon('check', 12)}全部通关</span></div>
        <h3 class="next-title">${S.data.labs.length} 个关卡已全部完成</h3>
        <p class="next-summary">接下来把零散的发现串成攻击链，在报告工坊里完成最终交付，或者挑战专业项目中的扩展环境。</p>
        <a class="btn btn-primary" href="#/report">打开报告工坊 ${icon('arrowRight', 14)}</a>
        <p class="next-secondary"><a class="text-link" href="#/projects">浏览实战项目</a></p>`;
    }

    const categoryRows = st.categoryStats
      .map(
        (cat) => `
      <div class="bar-row">
        <div class="bar-row-head"><span>${esc(cat.category)}</span><span class="mono"><b>${cat.solved}</b><span class="muted">/${cat.total}</span></span></div>
        <div class="bar"><i style="width:${pct(cat.pct)}"></i></div>
      </div>`
      )
      .join('');

    const nextLabs = S.data.labs
      .slice()
      .sort((a, b) => a.order - b.order)
      .filter((lab) => !isSolved(lab.id))
      .slice(0, Math.max(0, 3 - recent.length));
    const nextRows = nextLabs
      .map(
        (lab) => `
        <a class="recent-row is-next" href="#/labs/${lab.id}">
          <span class="recent-main"><span class="recent-title">${esc(lab.title)}</span><span class="recent-meta">${levelLabel(lab.level)} · ${esc(lab.category)}</span></span>
          <span class="recent-points mono">+${lab.points}</span>
          <span class="recent-date">推荐</span>
        </a>`
      )
      .join('');
    const recentHtml = recent.length
      ? recent
          .map(
            (item) => `
        <a class="recent-row" href="#/labs/${item.id}">
          <span class="recent-main"><span class="recent-title">${esc(item.title)}</span><span class="recent-meta">${levelLabel(item.level)} · ${esc(item.category)}</span></span>
          <span class="recent-points mono">+${item.points}</span>
          <span class="recent-date">${fmtRelative(item.at)}</span>
        </a>`
          )
          .join('') + nextRows
      : `<div class="empty"><p>还没有通关记录。下面这条起步路线会带你完成第一次信息收集、弱口令与越权验证。</p></div>${nextRows}`;

    const continueGuide = nextGuide
      ? `<a class="continue-item" href="#/knowledge/${nextGuide.slug}"><span class="continue-kind">指南</span><h3>${esc(nextGuide.title)}</h3><p>${esc(nextGuide.summary)}</p><span class="continue-link">开始阅读 ${icon('arrowRight', 13)}</span></a>`
      : `<div class="continue-item"><span class="continue-kind">指南</span><h3>${S.data.guides.length} 篇指南已读完</h3><p>回到知识库复习任意章节，或者把它们作为项目中的参考手册。</p><a class="continue-link" href="#/knowledge">打开知识库 ${icon('arrowRight', 13)}</a></div>`;

    const continueProject = nextProject
      ? `<a class="continue-item" href="#/projects/${nextProject.id}"><span class="continue-kind">项目</span><h3>${esc(nextProject.title)}</h3><p>${esc(nextProject.summary)}</p><span class="continue-link">查看项目 ${icon('arrowRight', 13)}</span></a>`
      : `<div class="continue-item"><span class="continue-kind">项目</span><h3>${S.data.projects.length} 个实战项目已全部完成</h3><p>可以回到项目列表复盘评分表，或者重新挑战最不熟悉的关卡。</p><a class="continue-link" href="#/projects">打开项目列表 ${icon('arrowRight', 13)}</a></div>`;

    const continueReport = `<a class="continue-item" href="#/report"><span class="continue-kind">输出</span><h3>把进度整理成报告</h3><p>已通关的关卡会自动变成报告中的发现。补充测试人员、范围与摘要，即可导出 Markdown。</p><span class="continue-link">打开报告工坊 ${icon('arrowRight', 13)}</span></a>`;

    return `
      <div class="page-head">
        <div>
          <h1>总览</h1>
          <p class="sub">${esc(st.rank.name)} · ${fmtNum(st.xp)} XP · 已通关 ${st.stats.labsSolved} / ${st.stats.labsTotal} 个关卡</p>
        </div>
        <div class="page-actions">
          ${nextLab ? `<a class="btn btn-primary" href="#/labs/${nextLab.id}">继续下一关 ${icon('arrowRight', 14)}</a>` : `<a class="btn btn-primary" href="#/report">生成结业报告 ${icon('arrowRight', 14)}</a>`}
        </div>
      </div>

      <section class="overview-lead">
        <div class="panel rank-panel">
          <div class="panel-head"><h2 class="panel-title">训练进度</h2><span class="panel-sub mono">${fmtNum(st.xp)} / ${fmtNum(S.data.meta.totalXp)} XP</span></div>
          <div class="rank-line">
            <div>
              <div class="rank-name">${esc(st.rank.name)}</div>
              <p class="rank-desc">${esc(st.rank.label)}</p>
            </div>
            <div class="rank-figure"><span class="big-num mono">${fmtNum(st.xp)}</span><span class="big-unit">XP</span></div>
          </div>
          <div class="rank-progress">
            <div class="bar"><i style="width:${pct(st.rankPct)}"></i></div>
            <div class="rank-progress-meta"><span>${st.nextRank ? `距离「${esc(st.nextRank.name)}」还差 ${fmtNum(st.xpToNext)} XP` : '已达到最高军衔'}</span><span class="mono">${pct(st.rankPct)}</span></div>
          </div>
          <div class="level-track" role="group" aria-label="四个等级的完成情况">${levelCells}</div>
        </div>
        <aside class="panel next-panel">
          <div class="panel-head"><h2 class="panel-title">下一步</h2><span class="panel-sub">推荐</span></div>
          ${nextPanel}
        </aside>
      </section>

      <section class="kpi-band" aria-label="学习数据">
        <div class="kpi-cell"><div class="kpi-label">通关关卡</div><div class="kpi-value">${st.stats.labsSolved}<span class="kpi-suffix">/ ${st.stats.labsTotal}</span></div></div>
        <div class="kpi-cell"><div class="kpi-label">累计经验</div><div class="kpi-value">${fmtNum(st.xp)}<span class="kpi-suffix">XP</span></div></div>
        <div class="kpi-cell"><div class="kpi-label">已读指南</div><div class="kpi-value">${st.stats.lessonsDone}<span class="kpi-suffix">/ ${st.stats.lessonsTotal}</span></div></div>
        <div class="kpi-cell"><div class="kpi-label">项目里程碑</div><div class="kpi-value">${st.stats.milestonesDone}<span class="kpi-suffix">/ ${st.stats.milestonesTotal}</span></div></div>
      </section>

      <section class="overview-grid">
        <div class="panel">
          <div class="panel-head"><h2 class="panel-title">能力覆盖</h2><span class="panel-sub">已通关 / 全部关卡</span></div>
          <div class="bar-list">${categoryRows}</div>
        </div>
        <div class="panel recent-panel">
          <div class="panel-head"><h2 class="panel-title">最近通关</h2><a class="text-link" href="#/labs">全部靶场 ${icon('arrowRight', 13)}</a></div>
          <div class="recent-list">${recentHtml}</div>
        </div>
      </section>

      <section class="panel continue-panel">
        <div class="panel-head"><h2 class="panel-title">继续学习</h2><span class="panel-sub">指南、项目与交付</span></div>
        <div class="continue-grid">${continueGuide}${continueProject}${continueReport}</div>
      </section>`;
  }

  // ───────────────────────────── 学习路径 ─────────────────────────────

  function renderPath() {
    const st = S.data.state;
    const firstUnsolved = S.data.labs.find((lab) => !isSolved(lab.id));
    const activeId = S.ui.pathLevel || (firstUnsolved ? firstUnsolved.level : 1);
    S.ui.pathLevel = activeId;
    const level = getLevel(activeId);
    const levelStat = st.levelStats.find((ls) => ls.id === level.id);
    const levelGuides = S.data.guides.filter((guide) => guide.level === level.id);
    const levelLabs = S.data.labs.filter((lab) => lab.level === level.id).sort((a, b) => a.order - b.order);
    const levelProjects = S.data.projects.filter((project) => project.level === level.id);

    const levelTabs = S.data.levels
      .map((lv) => {
        const stat = st.levelStats.find((ls) => ls.id === lv.id);
        return `
        <button class="level-tab ${lv.id === activeId ? 'active' : ''}" type="button" data-action="set-path-level" data-level="${lv.id}" aria-pressed="${lv.id === activeId}">
          <span class="level-tab-head"><span class="level-code mono">${lv.code}</span><span class="level-name">${lv.name}</span><span class="level-tab-count mono">${stat.solved}/${stat.total}</span></span>
          <span class="level-tab-title">${lv.title}</span>
          <span class="bar"><i style="width:${pct(stat.pct)}"></i></span>
        </button>`;
      })
      .join('');

    const guideRows = levelGuides
      .map((guide) => {
        const read = isLessonRead(guide.slug);
        return `
        <div class="path-row">
          <div class="path-row-main">
            <a class="row-title" href="#/knowledge/${guide.slug}">${esc(guide.title)}</a>
            <p class="row-sub">${esc(guide.summary)}</p>
            <div class="row-meta"><span class="mono">${guide.minutes} 分钟</span><span class="dot-sep">·</span><span>${guide.sections} 节</span></div>
          </div>
          <button class="btn ${read ? 'btn-secondary' : 'btn-secondary'} btn-sm status-btn ${read ? 'is-done' : ''}" type="button" data-action="toggle-lesson" data-slug="${guide.slug}" data-done="${!read}" aria-pressed="${read}">${read ? `${icon('check', 13)}已读` : '标记已读'}</button>
        </div>`;
      })
      .join('');

    const labRows = levelLabs
      .map((lab) => {
        const solved = isSolved(lab.id);
        return `
        <a class="path-lab-row" href="#/labs/${lab.id}">
          <span class="path-lab-main"><span class="row-title">${esc(lab.title)}</span><span class="row-sub">${esc(lab.summary)}</span><span class="row-meta">${esc(lab.category)} · 约 ${lab.minutes} 分钟</span></span>
          <span class="path-lab-side"><span class="mono muted">+${lab.points}</span><span class="pill ${solved ? 'pill-positive' : 'pill-neutral'}">${solved ? '已通关' : '待挑战'}</span>${icon('chevronRight', 14)}</span>
        </a>`;
      })
      .join('');

    const projectRows = levelProjects
      .map((project) => {
        const prog = st.projectProgress[project.id] || { done: 0, total: project.milestones.length, pct: 0 };
        return `
        <a class="project-mini" href="#/projects/${project.id}">
          <span class="project-mini-main"><span class="row-title">${esc(project.title)}</span><span class="row-sub">${project.type} · ${project.duration}</span></span>
          <span class="project-mini-side"><span class="mono">${prog.done}/${prog.total}</span><span class="bar"><i style="width:${pct(prog.pct)}"></i></span></span>
        </a>`;
      })
      .join('');

    return `
      <div class="page-head">
        <div>
          <h1>学习路径</h1>
          <p class="sub">四个等级、${S.data.labs.length} 个关卡、${S.data.guides.length} 篇指南与 ${S.data.projects.length} 个项目。按等级推进，或直接跳到最需要的主题。</p>
        </div>
        <div class="page-actions"><a class="btn btn-secondary" href="#/tools">打开工具速查 ${icon('external', 13)}</a></div>
      </div>

      <div class="level-tabs" role="tablist" aria-label="选择等级">${levelTabs}</div>

      <section class="panel level-intro">
        <div class="level-intro-main">
          <div class="level-intro-title"><span class="pill pill-outline">${level.code}</span><h2>${level.name} · ${level.title}</h2><span class="level-tagline">${esc(level.tagline)}</span></div>
          <p>${esc(level.description)}</p>
        </div>
        <div class="level-outcomes">
          <div class="mini-label">完成本等级后，你应当能够</div>
          <ul>${level.outcomes.map((item) => `<li>${icon('check', 13)}<span>${esc(item)}</span></li>`).join('')}</ul>
        </div>
        <div class="level-intro-stat"><div><span class="mini-label">等级进度</span><span class="mono level-intro-count">${levelStat.solved} / ${levelStat.total} 关</span></div><div class="bar"><i style="width:${pct(levelStat.pct)}"></i></div><div class="mini-note">已读 ${levelStat.guidesDone} / ${levelStat.guidesTotal} 篇指南</div></div>
      </section>

      <div class="path-grid">
        <section class="panel">
          <div class="panel-head"><h2 class="panel-title">先读指南</h2><span class="panel-sub">${levelGuides.length} 篇 · 约 ${levelGuides.reduce((sum, g) => sum + g.minutes, 0)} 分钟</span></div>
          <div class="path-list">${guideRows || '<p class="panel-note">本等级暂无指南。</p>'}</div>
        </section>
        <section class="panel">
          <div class="panel-head"><h2 class="panel-title">动手闯关</h2><span class="panel-sub">${levelStat.solved} / ${levelStat.total} 已通关</span></div>
          <div class="path-list path-lab-list">${labRows}</div>
        </section>
      </div>

      <section class="panel path-project-panel">
        <div class="panel-head"><h2 class="panel-title">用项目收口</h2><span class="panel-sub">${levelProjects.length} 个实战项目</span></div>
        <div class="project-mini-list">${projectRows || '<p class="panel-note">本等级暂无项目。</p>'}</div>
      </section>`;
  }

  // ───────────────────────────── 靶场列表 ─────────────────────────────

  function filteredLabs() {
    const query = S.ui.labQuery.trim().toLowerCase();
    return S.data.labs.filter((lab) => {
      if (S.ui.labTab === 'todo' && isSolved(lab.id)) return false;
      if (S.ui.labTab === 'done' && !isSolved(lab.id)) return false;
      if (S.ui.labLevel !== 'all' && lab.level !== Number(S.ui.labLevel)) return false;
      if (S.ui.labCategory !== 'all' && lab.category !== S.ui.labCategory) return false;
      if (query) {
        const haystack = [lab.id, lab.title, lab.summary, lab.category, lab.skills.join(' '), lab.cwe, lab.owasp, lab.difficulty].join(' ').toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }

  function renderLabsRegion() {
    const list = filteredLabs();
    const st = S.data.state;
    const rows = list
      .map((lab) => {
        const solved = isSolved(lab.id);
        return `
        <tr>
          <td class="cell-main">
            <a class="row-title" href="#/labs/${lab.id}">${esc(lab.title)}</a>
            <div class="row-sub">${esc(lab.summary)}</div>
            <div class="row-mobile-meta">${levelLabel(lab.level)} · ${esc(lab.category)} · +${lab.points} XP · ${solved ? '已通关' : '未通关'}</div>
          </td>
          <td class="col-level"><span class="level-text">${levelLabel(lab.level)}</span></td>
          <td class="col-cat">${esc(lab.category)}</td>
          <td class="col-points num">+${lab.points}</td>
          <td class="col-status"><span class="pill ${solved ? 'pill-positive' : 'pill-neutral'}">${solved ? '已通关' : '未通关'}</span></td>
          <td class="col-action"><a class="btn btn-secondary btn-sm" href="#/labs/${lab.id}">${solved ? '复习' : '进入'}</a></td>
        </tr>`;
      })
      .join('');

    return `
      <div class="list-meta"><span>显示 ${list.length} / ${S.data.labs.length} 个场景</span><span class="mono">${fmtNum(st.stats.labPoints)} / ${fmtNum(st.stats.labsPointsTotal)} XP</span></div>
      ${
        list.length
          ? `<div class="table-wrap"><table class="data labs-table">
              <thead><tr><th>场景</th><th class="col-level">等级</th><th class="col-cat">分类</th><th class="col-points num">分值</th><th class="col-status">状态</th><th class="col-action"><span class="visually-hidden">操作</span></th></tr></thead>
              <tbody>${rows}</tbody>
            </table></div>`
          : `<div class="panel empty-panel"><p>没有符合条件的关卡。尝试清空搜索词，或切换等级与分类。</p><button class="btn btn-secondary btn-sm" type="button" data-action="reset-lab-filters">重置筛选</button></div>`
      }`;
  }

  function updateLabsRegion() {
    const region = document.getElementById('lab-region');
    if (region) region.innerHTML = renderLabsRegion();
    document.querySelectorAll('[data-action="set-lab-tab"]').forEach((btn) => {
      const active = btn.dataset.tab === S.ui.labTab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
  }

  function renderLabs() {
    const st = S.data.state;
    const tabs = [
      ['all', '全部', S.data.labs.length],
      ['todo', '未通关', st.stats.labsTotal - st.stats.labsSolved],
      ['done', '已通关', st.stats.labsSolved],
    ]
      .map(
        ([key, label, count]) =>
          `<button class="tab ${S.ui.labTab === key ? 'active' : ''}" type="button" role="tab" aria-selected="${S.ui.labTab === key}" data-action="set-lab-tab" data-tab="${key}">${label}<span class="count">${count}</span></button>`
      )
      .join('');
    const categories = ['全部', ...Array.from(new Set(S.data.labs.map((lab) => lab.category)))];
    const levelOptions = ['<option value="all">全部等级</option>']
      .concat(S.data.levels.map((level) => `<option value="${level.id}" ${String(level.id) === String(S.ui.labLevel) ? 'selected' : ''}>${level.code} · ${level.name}</option>`))
      .join('');
    const catOptions = categories
      .map((cat) => {
        const value = cat === '全部' ? 'all' : cat;
        return `<option value="${esc(value)}" ${value === S.ui.labCategory ? 'selected' : ''}>${cat === '全部' ? '全部分类' : esc(cat)}</option>`;
      })
      .join('');

    return `
      <div class="page-head">
        <div>
          <h1>靶场</h1>
          <p class="sub">${S.data.labs.length} 个内置漏洞场景，覆盖 L1–L4。全部运行在本地 <span class="mono">127.0.0.1:8401</span>，提交 flag 自动计分。</p>
        </div>
        <div class="page-actions"><a class="btn btn-secondary" href="${S.data.product.targetBase}" target="_blank" rel="noopener">打开星港科技门户 ${icon('external', 13)}</a></div>
      </div>
      <div class="tabs" role="tablist" aria-label="通关状态">${tabs}</div>
      <div class="toolbar">
        <div class="search-box">${icon('search', 15)}<input class="input search-input" type="search" placeholder="搜索关卡、技能或 CWE" aria-label="搜索关卡" data-filter="lab-query" value="${esc(S.ui.labQuery)}" autocomplete="off"></div>
        <select class="select toolbar-select" data-filter="lab-level" aria-label="按等级筛选">${levelOptions}</select>
        <select class="select toolbar-select" data-filter="lab-category" aria-label="按分类筛选">${catOptions}</select>
      </div>
      <div id="lab-region">${renderLabsRegion()}</div>`;
  }

  // ───────────────────────────── 关卡详情 ─────────────────────────────

  function renderCommandBlock(lab, index) {
    const cmd = lab.solution.commands[index];
    return `
      <div class="cmd">
        <div class="cmd-head"><span class="cmd-label">${esc(cmd.label)}</span><button class="btn btn-ghost btn-sm" type="button" data-action="copy-command" data-lab="${lab.id}" data-index="${index}">${icon('copy', 13)}复制</button></div>
        <pre><code>${esc(cmd.code)}</code></pre>
      </div>`;
  }

  function renderLabDetail() {
    const lab = getLab(S.route.id);
    if (!lab) {
      return `<div class="crumbs"><a href="#/labs">靶场</a><span class="sep">/</span><span>未找到</span></div><div class="panel empty-panel"><h1>关卡不存在</h1><p>这个关卡可能已经被移除，或者链接有误。</p><a class="btn btn-secondary" href="#/labs">返回靶场列表</a></div>`;
    }
    if (S.ui.currentLab !== lab.id) {
      S.ui.currentLab = lab.id;
      S.ui.labHints = {};
      S.ui.labError = '';
      S.ui.labNoteDraft = null;
      S.ui.labNoteMsg = '';
      S.ui.labSolutionOpen = isSolved(lab.id);
    }
    const st = S.data.state;
    const solved = Boolean(st.solved[lab.id]);
    const level = getLevel(lab.level);
    const shownHints = S.ui.labHints[lab.id] || 0;
    const noteDraft = S.ui.labNoteDraft != null ? S.ui.labNoteDraft : st.notes[lab.id] || '';
    const relatedGuides = lab.guides.map(getGuideMeta).filter(Boolean);
    const relatedTools = lab.tools.map((name) => S.data.tools.find((tool) => tool.id === name || tool.name.toLowerCase() === name.toLowerCase())).filter(Boolean);
    const uniqueTools = Array.from(new Map(relatedTools.map((tool) => [tool.name, tool])).values());

    const hintsHtml = lab.hints
      .map((hint, index) => {
        if (index < shownHints) {
          return `<div class="hint revealed"><span class="hint-num mono">提示 ${index + 1}</span><p>${esc(hint)}</p></div>`;
        }
        if (index === shownHints) {
          return `<div class="hint locked"><span class="hint-num mono">提示 ${index + 1}</span><button class="btn btn-secondary btn-sm" type="button" data-action="reveal-hint" data-lab="${lab.id}">显示提示</button></div>`;
        }
        return `<div class="hint locked quiet"><span class="hint-num mono">提示 ${index + 1}</span><span class="panel-note">先揭示上一条提示</span></div>`;
      })
      .join('');

    const solutionHtml = S.ui.labSolutionOpen
      ? `
        <p class="prose">${esc(lab.solution.intro)}</p>
        <ol class="solution-steps">${lab.solution.steps.map((step) => `<li>${esc(step)}</li>`).join('')}</ol>
        <div class="cmd-stack">${lab.solution.commands.map((_, index) => renderCommandBlock(lab, index)).join('')}</div>
        <div class="verify-box"><span class="mini-label">验证标准</span><p>${esc(lab.solution.verify)}</p></div>`
      : `<div class="solution-closed"><p>先自己尝试 10–15 分钟，再看提示；卡住超过 20 分钟再展开完整步骤与可复制命令。</p><button class="btn btn-secondary btn-sm" type="button" data-action="toggle-solution">${icon('lock', 13)}展开解题思路</button></div>`;

    const flagPanel = solved
      ? `<div class="flag-done"><span class="pill pill-positive">${icon('check', 12)}已通关</span><p class="flag-note">Flag 已通过校验，+${lab.points} XP</p><p class="panel-note">通关时间：${fmtDateTime(st.solved[lab.id].at)}</p></div>`
      : `
        <form id="flag-form" data-lab-id="${lab.id}" class="flag-form" autocomplete="off">
          <label class="field-label" for="flag-input">Flag</label>
          <div class="flag-row">
            <input class="input mono" id="flag-input" name="flag" placeholder="FLAG{...}" spellcheck="false" autocomplete="off" autocapitalize="off" required>
            <button class="btn btn-primary" type="submit">提交</button>
          </div>
          <p class="form-error" id="flag-error" role="alert">${esc(S.ui.labError || '')}</p>
          <p class="panel-note">区分大小写。提交正确后自动计分，并把本关加入报告工坊的发现列表。</p>
        </form>`;

    return `
      <div class="crumbs"><a href="#/labs">靶场</a><span class="sep">/</span><span>${level.code} · ${level.name}</span><span class="sep">/</span><span>${esc(lab.title)}</span></div>
      <div class="page-head detail-head">
        <div>
          <h1>${esc(lab.title)}</h1>
          <p class="sub">${esc(lab.summary)}</p>
        </div>
        <div class="page-actions">
          <a class="btn btn-secondary" href="${esc(lab.entry)}" target="_blank" rel="noopener">${icon('external', 14)}打开靶场入口</a>
        </div>
      </div>
      <div class="meta-row">
        <span class="pill pill-outline">${level.code} · ${level.name}</span>
        <span class="meta-item">${icon('target', 14)}${esc(lab.category)}</span>
        <span class="meta-item">${icon('clock', 14)}约 ${lab.minutes} 分钟</span>
        <span class="meta-item mono">+${lab.points} XP</span>
        <span class="meta-item mono">${esc(lab.owasp)}</span>
        <span class="meta-item mono">${esc(lab.cwe)}</span>
      </div>

      <div class="detail-grid">
        <div class="detail-main">
          <section class="panel">
            <div class="panel-head"><h2 class="panel-title">任务简报</h2><span class="pill pill-warning">${esc(lab.difficulty)}</span></div>
            <p class="prose">${esc(lab.story)}</p>
            <div class="objective-box">
              <span class="mini-label">目标</span>
              <p>${esc(lab.objective)}</p>
            </div>
            <div class="kv-list">
              <div class="kv"><span class="kv-label">入口</span><span class="kv-value"><a class="mono" href="${esc(lab.entry)}" target="_blank" rel="noopener">${esc(lab.entry)}</a></span></div>
              ${lab.account ? `<div class="kv"><span class="kv-label">演示账号</span><span class="kv-value mono">${esc(lab.account)}</span></div>` : ''}
              <div class="kv"><span class="kv-label">技能点</span><span class="kv-value tag-row">${lab.skills.map((skill) => `<span class="tag">${esc(skill)}</span>`).join('')}</span></div>
            </div>
          </section>

          <section class="panel">
            <div class="panel-head"><h2 class="panel-title">提示</h2><span class="panel-sub">${shownHints} / ${lab.hints.length} 已揭示</span></div>
            <div class="hint-list">${hintsHtml}</div>
          </section>

          <section class="panel">
            <div class="panel-head"><h2 class="panel-title">解题思路</h2>${S.ui.labSolutionOpen ? `<button class="btn btn-ghost btn-sm" type="button" data-action="toggle-solution">收起</button>` : ''}</div>
            ${solutionHtml}
          </section>

          <section class="panel">
            <div class="panel-head"><h2 class="panel-title">我的笔记</h2><span class="panel-sub">将作为测试记录进入报告</span></div>
            <textarea id="lab-note" class="textarea" rows="4" placeholder="根因 / 利用关键 / 修复动作…">${esc(noteDraft)}</textarea>
            <div class="note-actions"><span class="panel-note" id="note-msg">${esc(S.ui.labNoteMsg || '')}</span><button class="btn btn-secondary btn-sm" type="button" data-action="save-note" data-lab="${lab.id}">保存笔记</button></div>
          </section>
        </div>

        <aside class="detail-aside">
          <section class="flag-panel ${solved ? 'is-solved' : ''}">
            <div class="panel-head"><h2 class="panel-title">提交 Flag</h2><span class="panel-sub mono">${lab.points} XP</span></div>
            ${flagPanel}
          </section>

          <section class="panel">
            <div class="panel-head"><h2 class="panel-title">靶场入口</h2><a class="text-link" href="${esc(lab.entry)}" target="_blank" rel="noopener">打开 ${icon('external', 12)}</a></div>
            <div class="entry-code mono">${esc(lab.entry)}</div>
            <button class="btn btn-secondary btn-sm" type="button" data-action="copy-text" data-text="${esc(lab.entry)}">${icon('copy', 13)}复制地址</button>
          </section>

          <section class="panel">
            <div class="panel-head"><h2 class="panel-title">关联内容</h2></div>
            <div class="related-list">
              ${relatedGuides.map((guide) => `<a class="related-link" href="#/knowledge/${guide.slug}">${icon('book', 14)}<span>${esc(guide.title)}</span>${icon('chevronRight', 13)}</a>`).join('')}
            </div>
            ${uniqueTools.length ? `<div class="tag-row related-tools">${uniqueTools.map((tool) => `<a class="tag tag-link" href="#/tools">${esc(tool.name)}</a>`).join('')}</div>` : ''}
          </section>
        </aside>
      </div>`;
  }

  async function submitFlag(labId, flag) {
    const form = document.getElementById('flag-form');
    const input = document.getElementById('flag-input');
    const button = form ? form.querySelector('button[type="submit"]') : null;
    const errorEl = document.getElementById('flag-error');
    if (button) {
      button.disabled = true;
      button.textContent = '校验中…';
    }
    S.ui.labError = '';
    try {
      const res = await api(`/api/labs/${encodeURIComponent(labId)}/submit`, { method: 'POST', body: JSON.stringify({ flag }) });
      applyState(res.state);
      if (res.correct) {
        S.ui.labError = '';
        S.ui.labSolutionOpen = true;
        S.ui.labNoteMsg = '';
        if (res.firstSolve) {
          S.ui.labHints = {};
          renderApp({ preserveScroll: true });
          openSolveModal(labId, res);
        } else {
          toast('该关卡已经通关，无需重复提交');
          renderApp({ preserveScroll: true });
        }
      } else {
        S.ui.labError = 'Flag 不正确，请检查大小写、花括号与完整内容。';
        renderApp({ preserveScroll: true });
        requestAnimationFrame(() => {
          const nextInput = document.getElementById('flag-input');
          if (nextInput) {
            nextInput.focus();
            nextInput.select();
            const err = document.getElementById('flag-error');
            if (err && input) err.textContent = S.ui.labError;
          }
        });
      }
    } catch (error) {
      S.ui.labError = error.message;
      if (button) {
        button.disabled = false;
        button.textContent = '提交';
      }
      if (errorEl) errorEl.textContent = error.message;
    }
  }

  function openSolveModal(labId, res) {
    const lab = getLab(labId);
    const nextLab = S.data.labs.slice().sort((a, b) => a.order - b.order).find((item) => !isSolved(item.id));
    const st = S.data.state;
    const modal = document.getElementById('modal');
    modal.innerHTML = `
      <div class="modal-body">
        <div class="modal-top"><span class="pill pill-positive">${icon('check', 12)}关卡完成</span><button class="icon-btn" type="button" data-action="close-modal" aria-label="关闭">${icon('close', 16)}</button></div>
        <h2 id="modal-title">${esc(lab.title)}</h2>
        <p class="modal-lead">Flag 校验通过，本关已加入报告工坊的发现列表。</p>
        <div class="modal-stats">
          <div><span class="mini-label">本次获得</span><span class="mono modal-points">+${res.points} XP</span></div>
          <div><span class="mini-label">当前军衔</span><span class="modal-rank">${esc(st.rank.name)}</span></div>
          <div><span class="mini-label">累计经验</span><span class="mono">${fmtNum(st.xp)}</span></div>
        </div>
        <div class="bar"><i style="width:${pct(st.rankPct)}"></i></div>
        <p class="panel-note">${st.nextRank ? `距离「${esc(st.nextRank.name)}」还需 ${fmtNum(st.xpToNext)} XP` : '已达到最高军衔'}</p>
        <div class="modal-actions">
          <button class="btn btn-secondary" type="button" data-action="close-modal">留在本页</button>
          ${nextLab ? `<a class="btn btn-primary" href="#/labs/${nextLab.id}" data-action="close-modal">下一关：${esc(nextLab.title)} ${icon('arrowRight', 14)}</a>` : `<a class="btn btn-primary" href="#/report" data-action="close-modal">去报告工坊 ${icon('arrowRight', 14)}</a>`}
        </div>
      </div>`;
    if (!modal.open) modal.showModal();
  }

  function closeModal() {
    const modal = document.getElementById('modal');
    if (modal && modal.open) modal.close();
  }

  // ───────────────────────────── 实战项目 ─────────────────────────────

  function projectRowHtml(project) {
    const prog = S.data.state.projectProgress[project.id] || { done: 0, total: project.milestones.length, pct: 0 };
    return `
      <a class="project-row" href="#/projects/${project.id}">
        <span class="project-row-main">
          <span class="project-row-title">${esc(project.title)}</span>
          <span class="project-row-summary">${esc(project.summary)}</span>
          <span class="project-row-meta"><span class="pill pill-outline">${esc(project.type)}</span><span>${esc(project.duration)}</span><span class="dot-sep">·</span><span>${project.milestones.length} 个里程碑</span></span>
        </span>
        <span class="project-row-side">
          <span class="project-row-progress"><span class="mono">${prog.done}/${prog.total}</span><span class="bar"><i style="width:${pct(prog.pct)}"></i></span></span>
          <span class="project-row-arrow">${icon('arrowRight', 15)}</span>
        </span>
      </a>`;
  }

  function renderProjects() {
    const st = S.data.state;
    const active = S.ui.projectLevel;
    const levels = active === 'all' ? S.data.levels : S.data.levels.filter((level) => String(level.id) === String(active));
    const tabs = [{ id: 'all', code: '全部', name: '' }, ...S.data.levels]
      .map((level) => {
        const key = String(level.id);
        const activeTab = key === String(active);
        const label = level.id === 'all' ? '全部' : `${level.code} ${level.name}`;
        return `<button class="tab ${activeTab ? 'active' : ''}" type="button" role="tab" aria-selected="${activeTab}" data-action="set-project-level" data-level="${key}">${label}</button>`;
      })
      .join('');

    const groups = levels
      .map((level) => {
        const projects = S.data.projects.filter((project) => project.level === level.id);
        if (!projects.length) return '';
        return `
          <div class="group-head"><h2>${level.code} · ${level.name}<span class="group-sub">${level.title}</span></h2><span class="group-meta">${projects.length} 个项目</span></div>
          <div class="panel project-panel">${projects.map(projectRowHtml).join('')}</div>`;
      })
      .join('');

    return `
      <div class="page-head">
        <div>
          <h1>实战项目</h1>
          <p class="sub">${S.data.projects.length} 个从入门到专家的完整项目：把分散的关卡串成一次可交付的评估，按里程碑推进。</p>
        </div>
      </div>
      <div class="tabs" role="tablist" aria-label="项目等级">${tabs}</div>
      <section class="kpi-band" aria-label="项目数据">
        <div class="kpi-cell"><div class="kpi-label">实战项目</div><div class="kpi-value">${S.data.projects.length}<span class="kpi-suffix">个</span></div></div>
        <div class="kpi-cell"><div class="kpi-label">里程碑</div><div class="kpi-value">${st.stats.milestonesDone}<span class="kpi-suffix">/ ${st.stats.milestonesTotal}</span></div></div>
        <div class="kpi-cell"><div class="kpi-label">已完成项目</div><div class="kpi-value">${S.data.projects.filter((p) => { const prog = st.projectProgress[p.id]; return prog && prog.done === prog.total; }).length}<span class="kpi-suffix">/ ${S.data.projects.length}</span></div></div>
        <div class="kpi-cell"><div class="kpi-label">扩展环境</div><div class="kpi-value">${S.data.projects.filter((p) => p.type !== '内置靶场').length}<span class="kpi-suffix">个</span></div></div>
      </section>
      <div class="project-groups">${groups || '<div class="panel empty-panel"><p>该等级暂无项目。</p></div>'}</div>`;
  }

  function renderProjectDetail() {
    const project = getProject(S.route.id);
    if (!project) {
      return `<div class="crumbs"><a href="#/projects">实战项目</a><span class="sep">/</span><span>未找到</span></div><div class="panel empty-panel"><h1>项目不存在</h1><p>这个项目可能已被移除，或者链接有误。</p><a class="btn btn-secondary" href="#/projects">返回项目列表</a></div>`;
    }
    const st = S.data.state;
    const prog = st.projectProgress[project.id] || { done: 0, total: project.milestones.length, pct: 0 };
    const doneMap = (st.projects[project.id] && st.projects[project.id].milestones) || {};
    const level = getLevel(project.level);
    const relatedLabs = project.labs.map(getLab).filter(Boolean);
    const relatedGuides = project.guides.map(getGuideMeta).filter(Boolean);

    const milestones = project.milestones
      .map((ms, index) => {
        const done = Boolean(doneMap[ms.id]);
        return `
        <button class="milestone ${done ? 'done' : ''}" type="button" data-action="toggle-milestone" data-project="${project.id}" data-milestone="${ms.id}" data-done="${!done}" aria-pressed="${done}">
          <span class="ms-box">${done ? icon('check', 13) : ''}</span>
          <span class="ms-num mono">${pad2(index + 1)}</span>
          <span class="ms-body"><strong>${esc(ms.title)}</strong><span>${esc(ms.detail)}</span></span>
        </button>`;
      })
      .join('');

    const rubricRows = project.rubric
      .map((item) => `<tr><td>${esc(item.name)}</td><td>${esc(item.desc)}</td><td class="num">${item.weight}%</td></tr>`)
      .join('');

    return `
      <div class="crumbs"><a href="#/projects">实战项目</a><span class="sep">/</span><span>${level.code} · ${level.name}</span><span class="sep">/</span><span>${esc(project.title)}</span></div>
      <div class="page-head detail-head">
        <div>
          <h1>${esc(project.title)}</h1>
          <p class="sub">${esc(project.summary)}</p>
        </div>
        <div class="page-actions"><a class="btn btn-secondary" href="#/report">打开报告工坊 ${icon('external', 13)}</a></div>
      </div>
      <div class="meta-row">
        <span class="pill pill-outline">${level.code} · ${level.name}</span>
        <span class="meta-item">${icon('folder', 14)}${esc(project.type)}</span>
        <span class="meta-item">${icon('clock', 14)}${esc(project.duration)}</span>
        <span class="meta-item mono">${prog.done} / ${prog.total} 里程碑</span>
      </div>
      <div class="project-progress-line"><div class="bar"><i style="width:${pct(prog.pct)}"></i></div><span class="mono">${pct(prog.pct)}</span></div>

      <div class="detail-grid">
        <div class="detail-main">
          <section class="panel">
            <div class="panel-head"><h2 class="panel-title">项目场景</h2><span class="panel-sub">${esc(project.difficulty)}</span></div>
            <p class="prose">${esc(project.scenario)}</p>
            <div class="objective-box"><span class="mini-label">项目目标</span><ul class="plain-list">${project.objectives.map((item) => `<li>${esc(item)}</li>`).join('')}</ul></div>
            <div class="two-col-lists">
              <div><span class="mini-label">范围</span><ul class="plain-list">${project.scope.map((item) => `<li>${esc(item)}</li>`).join('')}</ul></div>
              <div><span class="mini-label">前置条件</span><ul class="plain-list">${project.prerequisites.map((item) => `<li>${esc(item)}</li>`).join('')}</ul></div>
            </div>
          </section>

          <section class="panel">
            <div class="panel-head"><h2 class="panel-title">里程碑</h2><span class="panel-sub">完成一项即记录，可随时取消</span></div>
            <div class="milestone-list">${milestones}</div>
          </section>

          <section class="panel">
            <div class="panel-head"><h2 class="panel-title">交付物</h2><span class="panel-sub">${project.deliverables.length} 项</span></div>
            <ul class="deliverable-list">${project.deliverables.map((item) => `<li>${icon('check', 13)}<span>${esc(item)}</span></li>`).join('')}</ul>
          </section>
        </div>

        <aside class="detail-aside">
          <section class="panel">
            <div class="panel-head"><h2 class="panel-title">评分标准</h2><span class="panel-sub">满分 100</span></div>
            <table class="data compact"><thead><tr><th>维度</th><th>要求</th><th class="num">权重</th></tr></thead><tbody>${rubricRows}</tbody></table>
          </section>
          <section class="panel">
            <div class="panel-head"><h2 class="panel-title">关联关卡</h2><span class="panel-sub">${relatedLabs.length} 个</span></div>
            <div class="related-list">
              ${relatedLabs.map((lab) => `<a class="related-link" href="#/labs/${lab.id}">${icon(isSolved(lab.id) ? 'check' : 'terminal', 14)}<span>${esc(lab.title)}</span><span class="pill ${isSolved(lab.id) ? 'pill-positive' : 'pill-neutral'}">${isSolved(lab.id) ? '已通关' : levelLabel(lab.level)}</span></a>`).join('')}
            </div>
          </section>
          <section class="panel">
            <div class="panel-head"><h2 class="panel-title">关联指南</h2><span class="panel-sub">${relatedGuides.length} 篇</span></div>
            <div class="related-list">
              ${relatedGuides.map((guide) => `<a class="related-link" href="#/knowledge/${guide.slug}">${icon('book', 14)}<span>${esc(guide.title)}</span>${icon('chevronRight', 13)}</a>`).join('')}
            </div>
          </section>
          ${project.external ? `<section class="panel"><div class="panel-head"><h2 class="panel-title">扩展环境</h2></div><p class="prose small">${linkify(project.external)}</p><p class="panel-note">扩展环境需要自行准备并确保隔离。内置关卡仍然可以独立完成。</p></section>` : ''}
        </aside>
      </div>`;
  }

  // ───────────────────────────── 知识库 ─────────────────────────────

  function filteredGuides() {
    const query = S.ui.guideQuery.trim().toLowerCase();
    return S.data.guides.filter((guide) => {
      if (S.ui.guideLevel !== 'all' && guide.level !== Number(S.ui.guideLevel)) return false;
      if (query) {
        const haystack = [guide.title, guide.summary, guide.tags.join(' '), guide.slug].join(' ').toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }

  function guideRowHtml(guide) {
    const read = isLessonRead(guide.slug);
    const level = getLevel(guide.level);
    return `
      <a class="guide-row" href="#/knowledge/${guide.slug}">
        <span class="guide-row-main">
          <span class="guide-row-title">${esc(guide.title)}</span>
          <span class="guide-row-summary">${esc(guide.summary)}</span>
          <span class="guide-row-meta">${level.code} · ${guide.minutes} 分钟 · ${guide.tags.slice(0, 3).map(esc).join(' · ')}</span>
        </span>
        <span class="guide-row-side"><span class="pill ${read ? 'pill-positive' : 'pill-neutral'}">${read ? '已读' : '未读'}</span>${icon('chevronRight', 14)}</span>
      </a>`;
  }

  function renderKnowledgeRegion() {
    const list = filteredGuides();
    if (!list.length) {
      return `<div class="panel empty-panel"><p>没有找到匹配的指南。换一个关键词，或清除等级筛选。</p><button class="btn btn-secondary btn-sm" type="button" data-action="reset-guide-filters">重置筛选</button></div>`;
    }
    const st = S.data.state;
    const featured = list.find((guide) => !isLessonRead(guide.slug)) || list[0];
    const rest = list.filter((guide) => guide.slug !== featured.slug);
    const readCount = list.filter((guide) => isLessonRead(guide.slug)).length;
    const featureLevel = getLevel(featured.level);
    const featureRead = isLessonRead(featured.slug);

    const groups = S.data.levels
      .map((level) => {
        const items = rest.filter((guide) => guide.level === level.id);
        if (!items.length) return '';
        return `
          <div class="group-head"><h2>${level.code} · ${level.name}<span class="group-sub">${level.title}</span></h2><span class="group-meta">${items.length} 篇指南</span></div>
          <div class="panel guide-list">${items.map(guideRowHtml).join('')}</div>`;
      })
      .join('');

    return `
      <section class="panel featured-guide">
        <div class="featured-main">
          <div class="featured-meta"><span class="pill pill-outline">${featureLevel.code} · ${featureLevel.name}</span><span class="mono muted">${featured.minutes} 分钟</span><span class="dot-sep">·</span><span class="muted">${featured.sections} 个小节</span>${featureRead ? `<span class="pill pill-positive">已读</span>` : ''}</div>
          <h2>${esc(featured.title)}</h2>
          <p>${esc(featured.summary)}</p>
          <div class="featured-foot">
            <a class="btn btn-primary" href="#/knowledge/${featured.slug}">${featureRead ? '重新阅读' : '开始阅读'} ${icon('arrowRight', 14)}</a>
            <div class="tag-row">${featured.tags.map((tag) => `<span class="tag">${esc(tag)}</span>`).join('')}</div>
          </div>
        </div>
        <div class="featured-side">
          <span class="mini-label">当前筛选已读</span>
          <div class="featured-progress"><span class="big-num mono">${readCount}</span><span class="big-unit">/ ${list.length}</span></div>
          <div class="bar"><i style="width:${list.length ? pct(readCount / list.length) : '0%'}"></i></div>
          <p class="panel-note">先读当前筛选下第一篇未读指南，再去对应关卡验证。</p>
        </div>
      </section>
      <div class="guide-groups">${groups || '<div class="panel empty-panel"><p>当前筛选下只剩这一篇指南。</p></div>'}</div>`;
  }

  function updateKnowledgeRegion() {
    const region = document.getElementById('knowledge-region');
    if (region) region.innerHTML = renderKnowledgeRegion();
    document.querySelectorAll('[data-action="set-guide-level"]').forEach((btn) => {
      const active = btn.dataset.level === String(S.ui.guideLevel);
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
  }

  function renderKnowledge() {
    const st = S.data.state;
    if (S.ui.guideLevel == null) {
      const firstUnsolved = S.data.labs.find((lab) => !isSolved(lab.id));
      S.ui.guideLevel = String(firstUnsolved ? firstUnsolved.level : 1);
    }
    const counts = { all: S.data.guides.length };
    S.data.levels.forEach((level) => {
      counts[level.id] = S.data.guides.filter((guide) => guide.level === level.id).length;
    });
    const tabs = [{ id: 'all', label: '全部' }, ...S.data.levels.map((level) => ({ id: String(level.id), label: `${level.code} ${level.name}` }))]
      .map((tab) => {
        const active = String(tab.id) === String(S.ui.guideLevel);
        return `<button class="tab ${active ? 'active' : ''}" type="button" role="tab" aria-selected="${active}" data-action="set-guide-level" data-level="${tab.id}">${tab.label}<span class="count">${counts[tab.id]}</span></button>`;
      })
      .join('');

    return `
      <div class="page-head">
        <div>
          <h1>知识库</h1>
          <p class="sub">${S.data.guides.length} 篇内置指南，从 HTTP 基础到内网、云原生、移动端与报告写作；已读 ${st.stats.lessonsDone} 篇。</p>
        </div>
      </div>
      <div class="tabs" role="tablist" aria-label="指南等级">${tabs}</div>
      <div class="toolbar">
        <div class="search-box">${icon('search', 15)}<input class="input search-input" type="search" placeholder="搜索标题、摘要或标签" aria-label="搜索指南" data-filter="guide-query" value="${esc(S.ui.guideQuery)}" autocomplete="off"></div>
      </div>
      <div id="knowledge-region">${renderKnowledgeRegion()}</div>`;
  }

  async function loadGuide(slug) {
    return api(`/api/guides/${encodeURIComponent(slug)}`);
  }

  function renderGuideToc(toc) {
    return toc
      .map((item) => `<button class="toc-link level-${item.level}" type="button" data-action="scroll-toc" data-target="${item.id}">${esc(item.text)}</button>`)
      .join('');
  }

  function renderGuidePage() {
    const slug = S.route.id;
    const meta = getGuideMeta(slug);
    if (!meta) {
      return `<div class="crumbs"><a href="#/knowledge">知识库</a><span class="sep">/</span><span>未找到</span></div><div class="panel empty-panel"><h1>指南不存在</h1><p>这篇指南可能已经被移除，或者链接有误。</p><a class="btn btn-secondary" href="#/knowledge">返回知识库</a></div>`;
    }
    const full = S.guideCache.get(slug);
    if (!full) {
      if (S.ui.guideError) {
        return `
          <div class="crumbs"><a href="#/knowledge">知识库</a><span class="sep">/</span><span>${esc(meta.title)}</span></div>
          <div class="panel empty-panel"><h1>${esc(meta.title)}</h1><p>加载指南失败：${esc(S.ui.guideError)}</p><button class="btn btn-secondary" type="button" data-action="retry-guide" data-slug="${slug}">重试</button></div>`;
      }
      if (S.ui.loadingGuide !== slug) {
        S.ui.loadingGuide = slug;
        S.ui.guideError = '';
        loadGuide(slug)
          .then((data) => {
            S.guideCache.set(slug, data);
            if (S.ui.loadingGuide === slug) S.ui.loadingGuide = null;
            const current = parseRoute();
            if (current.name === 'guide' && current.id === slug) renderApp({ preserveScroll: false });
          })
          .catch((error) => {
            if (S.ui.loadingGuide === slug) S.ui.loadingGuide = null;
            S.ui.guideError = error.message;
            const current = parseRoute();
            if (current.name === 'guide' && current.id === slug) renderApp({ preserveScroll: true });
          });
      }
      return `
        <div class="crumbs"><a href="#/knowledge">知识库</a><span class="sep">/</span><span>${esc(meta.title)}</span></div>
        <div class="panel guide-loading"><span class="mini-label">正在加载</span><h1>${esc(meta.title)}</h1><p>${esc(meta.summary)}</p><div class="skeleton-line" style="width:82%"></div><div class="skeleton-line" style="width:96%"></div><div class="skeleton-line" style="width:73%"></div></div>`;
    }

    const st = S.data.state;
    const read = isLessonRead(slug);
    const level = getLevel(full.level);
    const ordered = S.data.guides;
    const index = ordered.findIndex((guide) => guide.slug === slug);
    const prev = index > 0 ? ordered[index - 1] : null;
    const next = index >= 0 && index < ordered.length - 1 ? ordered[index + 1] : null;
    const relatedLabs = S.data.labs.filter((lab) => lab.guides.includes(slug));
    const tocHtml = renderGuideToc(full.toc);

    return `
      <div class="crumbs"><a href="#/knowledge">知识库</a><span class="sep">/</span><span>${level.code} · ${level.name}</span><span class="sep">/</span><span>${esc(full.title)}</span></div>
      <div class="guide-layout">
        <aside class="guide-toc">
          <div class="toc-panel">
            <div class="panel-head"><h2 class="panel-title">本文章节</h2><span class="panel-sub mono">${full.toc.length}</span></div>
            <nav class="toc-list" aria-label="文章目录">${tocHtml}</nav>
            <div class="toc-foot">
              <button class="btn ${read ? 'btn-secondary' : 'btn-primary'} btn-sm block status-btn ${read ? 'is-done' : ''}" type="button" data-action="toggle-lesson" data-slug="${slug}" data-done="${!read}" aria-pressed="${read}">${read ? `${icon('check', 13)}已读 · 点击取消` : '标记为已读'}</button>
            </div>
          </div>
        </aside>
        <div class="guide-main">
          <details class="toc-mobile panel">
            <summary>本文章节（${full.toc.length}）</summary>
            <nav class="toc-list" aria-label="文章目录（移动端）">${tocHtml}</nav>
          </details>
          <article class="panel guide-article">
            <header class="guide-head">
              <h1>${esc(full.title)}</h1>
              <p class="guide-summary">${esc(full.summary)}</p>
              <div class="guide-head-meta"><span class="pill pill-outline">${level.code} · ${level.name}</span><span>${full.minutes} 分钟</span><span class="dot-sep">·</span><span>${full.charCount} 字</span><span class="dot-sep">·</span><span>${full.toc.length} 个小节</span></div>
              <div class="tag-row">${full.tags.map((tag) => `<span class="tag">${esc(tag)}</span>`).join('')}</div>
            </header>
            <div class="guide-body">${full.html}</div>
            <footer class="guide-foot">
              <button class="btn ${read ? 'btn-secondary' : 'btn-primary'} status-btn ${read ? 'is-done' : ''}" type="button" data-action="toggle-lesson" data-slug="${slug}" data-done="${!read}" aria-pressed="${read}">${read ? `${icon('check', 13)}已读` : '标记为已读'}</button>
              <div class="guide-pager">
                ${prev ? `<a class="pager-link" href="#/knowledge/${prev.slug}"><span class="mini-label">上一篇</span><span>${esc(prev.title)}</span></a>` : '<span></span>'}
                ${next ? `<a class="pager-link pager-next" href="#/knowledge/${next.slug}"><span class="mini-label">下一篇</span><span>${esc(next.title)}</span></a>` : '<span></span>'}
              </div>
            </footer>
          </article>

          ${relatedLabs.length ? `<div class="guide-related"><div class="group-head"><h2>关联靶场</h2><span class="group-meta">${relatedLabs.length} 个关卡</span></div><div class="panel">${relatedLabs.map((lab) => `<a class="path-lab-row" href="#/labs/${lab.id}"><span class="path-lab-main"><span class="row-title">${esc(lab.title)}</span><span class="row-sub">${esc(lab.category)} · 约 ${lab.minutes} 分钟</span></span><span class="path-lab-side"><span class="mono muted">+${lab.points}</span><span class="pill ${isSolved(lab.id) ? 'pill-positive' : 'pill-neutral'}">${isSolved(lab.id) ? '已通关' : '待挑战'}</span>${icon('chevronRight', 14)}</span></a>`).join('')}</div></div>` : ''}
        </div>
      </div>`;
  }

  function setupGuideToc() {
    if (S.ui.tocObserver) {
      S.ui.tocObserver.disconnect();
      S.ui.tocObserver = null;
    }
    const headings = Array.from(document.querySelectorAll('.guide-body h2[id], .guide-body h3[id]'));
    if (!headings.length || typeof IntersectionObserver === 'undefined') return;
    const links = Array.from(document.querySelectorAll('.guide-toc .toc-link'));
    const setActive = (id) => {
      links.forEach((link) => link.classList.toggle('active', link.dataset.target === id));
    };
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length) setActive(visible[0].target.id);
      },
      { rootMargin: '-90px 0px -68% 0px', threshold: 0 }
    );
    headings.forEach((heading) => observer.observe(heading));
    S.ui.tocObserver = observer;
    if (headings[0]) setActive(headings[0].id);
  }

  // ───────────────────────────── Python 脚本模块 ─────────────────────────────

  async function loadPythonLesson(slug) {
    return api(`/api/python/${encodeURIComponent(slug)}`);
  }

  function pythonEnvPanelHtml() {
    const mod = S.data.pythonModule;
    const env = mod.env || {};
    const ready = Boolean(env.ok);
    const statusText = ready
      ? `Python ${env.version} · requests ${env.requestsVersion}`
      : env.pythonAvailable
        ? `Python ${env.version} · requests 未就绪`
        : '未检测到 Python';
    const hints = (env.hints || []).map((hint) => `<li>${esc(hint)}</li>`).join('');
    const executable = env.executable ? `<p class="panel-note mono python-env-exec">${esc(env.executable)}</p>` : '';
    return `
      <section class="panel python-env ${ready ? 'is-ok' : 'is-warn'}">
        <div class="panel-head">
          <div><h2 class="panel-title">运行环境</h2><span class="panel-sub">启动靶场时自动检查</span></div>
          <div class="python-env-actions">
            <span class="pill ${ready ? 'pill-positive' : 'pill-neutral'}">${ready ? '已就绪' : '需要配置'}</span>
            <button class="btn btn-secondary btn-sm" type="button" data-action="refresh-python-env" ${S.ui.pythonEnvBusy ? 'disabled' : ''}>${icon('refresh', 13)}${S.ui.pythonEnvBusy ? '检查中…' : '重新检查'}</button>
          </div>
        </div>
        <div class="python-env-grid">
          <div><span class="mini-label">检查结果</span><p class="python-env-status">${esc(statusText)}</p>${executable}</div>
          <div><span class="mini-label">版本要求</span><p class="panel-note">Python ${esc(env.requiredVersion || '>=3.9')} · requests</p></div>
          <div><span class="mini-label">验证命令</span><p class="panel-note mono">${esc(mod.verifyCommand)}</p></div>
        </div>
        ${!ready ? `<div class="python-env-hints"><ul>${hints}</ul>${env.installCommand ? `<p class="panel-note">安装依赖：<code>${esc(env.installCommand)}</code></p>` : ''}</div>` : ''}
        <details class="python-setup"${ready ? '' : ' open'}><summary>环境准备命令</summary><pre><code>${esc((mod.setup || []).join('\n'))}</code></pre></details>
      </section>`;
  }

  function pythonLessonRowHtml(lesson) {
    const done = isPythonDone(lesson.slug);
    return `
      <a class="guide-row python-lesson-row" href="#/python/${lesson.slug}">
        <span class="python-lesson-index mono">${pad2(lesson.order)}</span>
        <span class="guide-row-main">
          <span class="guide-row-title">${esc(lesson.title)}</span>
          <span class="guide-row-summary">${esc(lesson.summary)}</span>
          <span class="guide-row-meta mono">${esc(lesson.script)} · ${lesson.minutes} 分钟 · +${20} XP</span>
        </span>
        <span class="guide-row-side"><span class="pill ${done ? 'pill-positive' : 'pill-neutral'}">${done ? '已完成' : '待学习'}</span>${icon('chevronRight', 14)}</span>
      </a>`;
  }

  function renderPython() {
    const mod = S.data.pythonModule;
    const lessons = mod.lessons || [];
    const done = lessons.filter((lesson) => isPythonDone(lesson.slug)).length;
    const uniqueLabs = new Set(lessons.flatMap((lesson) => lesson.labs)).size;
    const envReady = Boolean(mod.env && mod.env.ok);
    return `
      <div class="page-head">
        <div>
          <span class="eyebrow">${esc(mod.kicker)}</span>
          <h1>${esc(mod.title)}</h1>
          <p class="sub">${esc(mod.summary)} ${esc(mod.description)}</p>
        </div>
        <div class="page-actions">
          <a class="btn btn-primary" href="#/python/workspace">${icon('code', 14)}脚本工坊</a>
          <a class="btn btn-secondary" href="#/labs">${icon('terminal', 14)}去靶场验证</a>
        </div>
      </div>
      <div class="kpi-band">
        <div class="kpi-cell"><div class="kpi-label">模块进度</div><div class="kpi-value">${done}<span class="kpi-suffix">/ ${lessons.length}</span></div></div>
        <div class="kpi-cell"><div class="kpi-label">已获经验</div><div class="kpi-value">${fmtNum(done * 20)}<span class="kpi-suffix">XP</span></div></div>
        <div class="kpi-cell"><div class="kpi-label">关联靶场关卡</div><div class="kpi-value">${uniqueLabs}<span class="kpi-suffix">个</span></div></div>
        <div class="kpi-cell"><div class="kpi-label">环境状态</div><div class="kpi-value python-kpi-status ${envReady ? 'is-ok' : 'is-warn'}">${envReady ? '就绪' : '待配置'}</div></div>
      </div>
      <div class="rank-progress python-progress">
        <div class="bar"><i style="width:${pct(lessons.length ? done / lessons.length : 0)}"></i></div>
        <div class="rank-progress-meta"><span>独立模块进度：已完成 ${done} / ${lessons.length} 个课时</span><span>${done * 20} / ${lessons.length * 20} XP</span></div>
      </div>
      ${pythonEnvPanelHtml()}
      <div class="group-head"><h2>课时目录</h2><span class="group-meta">${lessons.length} 个脚本课时 · 独立进度跟踪</span></div>
      <div class="panel python-lesson-list">${lessons.map(pythonLessonRowHtml).join('')}</div>`;
  }

  function pythonLessonNavHtml(currentSlug) {
    return S.data.pythonModule.lessons
      .map((lesson) => {
        const done = isPythonDone(lesson.slug);
        return `<a class="python-nav-item ${lesson.slug === currentSlug ? 'active' : ''}" href="#/python/${lesson.slug}">
          <span class="mono">${pad2(lesson.order)}</span>
          <span class="python-nav-title">${esc(lesson.title)}</span>
          <span class="python-nav-mark ${done ? 'is-done' : ''}">${done ? icon('check', 12) : ''}</span>
        </a>`;
      })
      .join('');
  }

  function renderPythonLessonPage() {
    const slug = S.route.id;
    const meta = getPythonLessonMeta(slug);
    if (!meta) {
      return `<div class="crumbs"><a href="#/python">Python 脚本</a><span class="sep">/</span><span>未找到</span></div><div class="panel empty-panel"><h1>课时不存在</h1><p>这个 Python 课时可能已经被移除，或者链接有误。</p><a class="btn btn-secondary" href="#/python">返回模块目录</a></div>`;
    }
    const full = S.pythonCache.get(slug);
    if (!full) {
      if (S.ui.pythonError) {
        return `
          <div class="crumbs"><a href="#/python">Python 脚本</a><span class="sep">/</span><span>${esc(meta.title)}</span></div>
          <div class="panel empty-panel"><h1>${esc(meta.title)}</h1><p>加载课时失败：${esc(S.ui.pythonError)}</p><button class="btn btn-secondary" type="button" data-action="retry-python" data-slug="${slug}">重试</button></div>`;
      }
      if (S.ui.loadingPython !== slug) {
        S.ui.loadingPython = slug;
        S.ui.pythonError = '';
        loadPythonLesson(slug)
          .then((data) => {
            S.pythonCache.set(slug, data);
            if (S.ui.loadingPython === slug) S.ui.loadingPython = null;
            const current = parseRoute();
            if (current.name === 'pythonLesson' && current.id === slug) renderApp({ preserveScroll: false });
          })
          .catch((error) => {
            if (S.ui.loadingPython === slug) S.ui.loadingPython = null;
            S.ui.pythonError = error.message;
            const current = parseRoute();
            if (current.name === 'pythonLesson' && current.id === slug) renderApp({ preserveScroll: true });
          });
      }
      return `
        <div class="crumbs"><a href="#/python">Python 脚本</a><span class="sep">/</span><span>${esc(meta.title)}</span></div>
        <div class="panel guide-loading"><span class="mini-label">正在加载</span><h1>${esc(meta.title)}</h1><p>${esc(meta.summary)}</p><div class="skeleton-line" style="width:82%"></div><div class="skeleton-line" style="width:96%"></div><div class="skeleton-line" style="width:73%"></div></div>`;
    }

    const lessons = S.data.pythonModule.lessons;
    const index = lessons.findIndex((lesson) => lesson.slug === slug);
    const prev = index > 0 ? lessons[index - 1] : null;
    const next = index >= 0 && index < lessons.length - 1 ? lessons[index + 1] : null;
    const done = isPythonDone(slug);
    const relatedLabs = full.labs.map((id) => getLab(id)).filter(Boolean);
    const navHtml = pythonLessonNavHtml(slug);
    return `
      <div class="crumbs"><a href="#/python">Python 脚本</a><span class="sep">/</span><span class="mono">${esc(full.script)}</span><span class="sep">/</span><span>${esc(full.title)}</span></div>
      <div class="guide-layout">
        <aside class="guide-toc">
          <div class="toc-panel">
            <div class="panel-head"><h2 class="panel-title">课时目录</h2><span class="panel-sub mono">${lessons.length}</span></div>
            <nav class="python-nav-list" aria-label="Python 课时目录">${navHtml}</nav>
            <div class="toc-foot">
              <button class="btn ${done ? 'btn-secondary' : 'btn-primary'} btn-sm block status-btn ${done ? 'is-done' : ''}" type="button" data-action="toggle-python" data-slug="${slug}" data-done="${!done}" aria-pressed="${done}">${done ? `${icon('check', 13)}已完成 · 点击取消` : '标记为已完成'}</button>
            </div>
          </div>
        </aside>
        <div class="guide-main">
          <details class="toc-mobile panel">
            <summary>课时目录（${lessons.length}）</summary>
            <nav class="python-nav-list" aria-label="Python 课时目录（移动端）">${navHtml}</nav>
          </details>
          <article class="panel guide-article">
            <header class="guide-head">
              <span class="eyebrow">Python 脚本 · 第 ${full.order} 课</span>
              <h1>${esc(full.title)}</h1>
              <p class="guide-summary">${esc(full.summary)}</p>
              <div class="guide-head-meta"><span class="pill pill-outline">独立模块</span><span>${full.minutes} 分钟</span><span class="dot-sep">·</span><span>+20 XP</span><span class="dot-sep">·</span><span class="mono">${esc(full.script)}</span></div>
              <div class="tag-row">${full.tags.map((tag) => `<span class="tag">${esc(tag)}</span>`).join('')}</div>
            </header>
            <div class="guide-body">${full.html}</div>
            <footer class="guide-foot">
              <button class="btn ${done ? 'btn-secondary' : 'btn-primary'} status-btn ${done ? 'is-done' : ''}" type="button" data-action="toggle-python" data-slug="${slug}" data-done="${!done}" aria-pressed="${done}">${done ? `${icon('check', 13)}已完成` : '标记为已完成'}</button>
              <div class="guide-pager">
                ${prev ? `<a class="pager-link" href="#/python/${prev.slug}"><span class="mini-label">上一课</span><span>${esc(prev.title)}</span></a>` : '<span></span>'}
                ${next ? `<a class="pager-link pager-next" href="#/python/${next.slug}"><span class="mini-label">下一课</span><span>${esc(next.title)}</span></a>` : '<span></span>'}
              </div>
            </footer>
          </article>
          ${relatedLabs.length ? `<div class="guide-related"><div class="group-head"><h2>关联靶场</h2><span class="group-meta">${relatedLabs.length} 个关卡</span></div><div class="panel">${relatedLabs.map((lab) => `<a class="path-lab-row" href="#/labs/${lab.id}"><span class="path-lab-main"><span class="row-title">${esc(lab.title)}</span><span class="row-sub">${esc(lab.category)} · 约 ${lab.minutes} 分钟</span></span><span class="path-lab-side"><span class="mono muted">+${lab.points}</span><span class="pill ${isSolved(lab.id) ? 'pill-positive' : 'pill-neutral'}">${isSolved(lab.id) ? '已通关' : '待挑战'}</span>${icon('chevronRight', 14)}</span></a>`).join('')}</div></div>` : ''}
        </div>
      </div>`;
  }

  // ───────────────────────────── Python 脚本工坊 ─────────────────────────────

  function ensurePythonWorkspaceData() {
    if (S.ui.pythonScripts && S.ui.pythonRuns) return;
    if (S.ui.pythonScriptsLoading) return;
    S.ui.pythonScriptsLoading = true;
    S.ui.pythonScriptsError = '';
    Promise.all([api('/api/python/scripts'), api('/api/python/runs')])
      .then(([scriptsRes, runsRes]) => {
        S.ui.pythonScripts = scriptsRes.scripts || [];
        S.ui.pythonRuns = runsRes.runs || [];
        if (!S.ui.pythonScriptId || !getPythonScriptById(S.ui.pythonScriptId)) {
          S.ui.pythonScriptId = S.ui.pythonScripts[0] ? S.ui.pythonScripts[0].id : null;
        }
        S.ui.pythonScriptsLoading = false;
        if (S.route.name === 'pythonWorkspace') renderApp({ preserveScroll: true });
      })
      .catch((error) => {
        S.ui.pythonScriptsLoading = false;
        S.ui.pythonScriptsError = error.message;
        if (S.route.name === 'pythonWorkspace') renderApp({ preserveScroll: true });
      });
  }

  function currentPythonScript() {
    if (!S.ui.pythonScripts) return null;
    const id = S.ui.pythonScriptId || (S.ui.pythonScripts[0] && S.ui.pythonScripts[0].id);
    return getPythonScriptById(id);
  }

  function pythonScriptItemHtml(script) {
    const active = script.id === S.ui.pythonScriptId;
    return `
      <div class="python-script-item ${active ? 'active' : ''}">
        <button class="python-script-select" type="button" data-action="select-python-script" data-id="${script.id}">
          <span class="python-script-name-text">${esc(script.name)}</span>
          <span class="python-script-meta mono">${fmtRelative(script.updatedAt)}</span>
        </button>
        <button class="icon-btn python-script-delete" type="button" data-action="delete-python-script" data-id="${script.id}" aria-label="删除脚本 ${esc(script.name)}" title="删除脚本">${icon('close', 14)}</button>
      </div>`;
  }

  function pythonRunDetailHtml(run) {
    const hasOutput = Boolean(run.stdout || run.stderr);
    const outputHtml = hasOutput
      ? `${esc(run.stdout || '')}${run.stderr ? `<span class="python-stderr">${esc(run.stderr)}</span>` : ''}`
      : '<span class="python-output-placeholder">没有输出。</span>';
    return `
      <div class="python-history-detail">
        <div class="panel-head"><h3 class="panel-title">运行输出</h3><span class="panel-sub mono">${esc(run.python || '')}</span></div>
        <pre class="python-output">${outputHtml}</pre>
        ${run.error ? `<p class="python-run-error">${esc(run.error)}</p>` : ''}
        <details class="python-history-code"><summary>查看本次运行的代码</summary><pre>${esc(run.scriptCode || '')}</pre></details>
      </div>`;
  }

  function pythonRunRowHtml(run) {
    const expanded = Boolean(S.ui.pythonRunDetail && S.ui.pythonRunDetail.id === run.id);
    const statusLabel = run.timedOut ? '超时' : (run.cancelled ? '已取消' : (run.exitCode === 0 ? '成功' : '失败'));
    const statusClass = run.exitCode === 0 ? 'pill-positive' : 'pill-severe';
    return `
      <div class="python-history-item">
        <div class="python-history-row">
          <div class="python-history-main">
            <div class="python-history-head">
              <span class="row-title">${esc(run.scriptName || '未知脚本')}</span>
              <span class="pill ${statusClass}">${statusLabel}</span>
            </div>
            <div class="python-history-meta mono">${fmtDateTime(run.startedAt)} · ${run.durationMs} ms · 退出码 ${run.exitCode === null || run.exitCode === undefined ? '—' : run.exitCode}</div>
            ${(run.flags || []).length ? `<div class="python-history-flags">${run.flags.map((flag) => `<span class="pill pill-positive mono">${esc(flag)}</span>`).join('')}</div>` : ''}
          </div>
          <button class="btn btn-secondary btn-sm" type="button" data-action="view-python-run" data-id="${run.id}">${expanded ? '收起输出' : '查看输出'}</button>
        </div>
        ${expanded ? pythonRunDetailHtml(S.ui.pythonRunDetail) : ''}
      </div>`;
  }

  function renderPythonWorkspace() {
    ensurePythonWorkspaceData();
    const envReady = Boolean(S.data.pythonModule.env && S.data.pythonModule.env.ok);
    const head = `
      <div class="page-head">
        <div>
          <span class="eyebrow">Python 脚本模块</span>
          <h1>脚本工坊</h1>
          <p class="sub">在浏览器里编写、保存和运行多条 Python 脚本。Node 会选择可用的 Python 解释器启动子进程，stdout / stderr 实时回显，脚本与运行历史保存在进度目录。</p>
        </div>
        <div class="page-actions">
          <a class="btn btn-secondary" href="#/python">${icon('book', 14)}课时目录</a>
          <button class="btn btn-primary" type="button" data-action="new-python-script">${icon('code', 14)}新建脚本</button>
        </div>
      </div>`;

    if (S.ui.pythonScriptsError) {
      return `${head}<div class="panel empty-panel"><h2>脚本列表加载失败</h2><p>${esc(S.ui.pythonScriptsError)}</p><button class="btn btn-secondary" type="button" data-action="reload-python-workspace">重试</button></div>`;
    }
    if (!S.ui.pythonScripts || !S.ui.pythonRuns) {
      return `${head}<div class="panel guide-loading"><span class="mini-label">正在加载</span><h2>脚本工坊</h2><p>读取用户脚本与运行历史…</p><div class="skeleton-line" style="width:82%"></div><div class="skeleton-line" style="width:96%"></div><div class="skeleton-line" style="width:73%"></div></div>`;
    }

    const scripts = S.ui.pythonScripts;
    const active = currentPythonScript();
    const outputParts = S.ui.pythonOutputParts || [];
    const outputHtml = outputParts.length
      ? outputParts.map((part) => part.type === 'stderr' ? `<span class="python-stderr">${esc(part.data)}</span>` : esc(part.data)).join('')
      : '<span class="python-output-placeholder">点击“保存并运行”后，输出与错误信息会实时显示在这里。</span>';
    const statusLabel = S.ui.pythonRunStatus || (envReady ? '环境已就绪' : '运行环境未就绪，请先配置 Python 与 requests');
    const statusError = /失败|错误|超时|取消|未就绪/.test(statusLabel);
    const runs = S.ui.pythonRuns;

    const workspace = active
      ? `
        <div class="python-workspace">
          <aside class="panel python-script-panel">
            <div class="panel-head"><h2 class="panel-title">我的脚本</h2><span class="panel-sub mono">${scripts.length}</span></div>
            <div class="python-script-list" id="python-script-list">${scripts.map(pythonScriptItemHtml).join('')}</div>
          </aside>
          <section class="panel python-editor-panel">
            <div class="python-editor-head">
              <input class="input python-script-name" id="python-script-name" value="${esc(active.name)}" maxlength="80" placeholder="脚本名称" aria-label="脚本名称" ${S.ui.pythonRunning ? 'disabled' : ''}>
              <div class="page-actions">
                <button class="btn btn-secondary btn-sm" type="button" data-action="save-python-script" ${S.ui.pythonRunning ? 'disabled' : ''}>${icon('check', 13)}保存</button>
                <button class="btn btn-primary btn-sm" type="button" data-action="run-python-script" ${S.ui.pythonRunning ? 'disabled' : ''}>${icon('terminal', 13)}${S.ui.pythonRunning ? '运行中…' : '保存并运行'}</button>
              </div>
            </div>
            <textarea id="python-script-code" class="python-code-editor mono" spellcheck="false" aria-label="Python 代码" ${S.ui.pythonRunning ? 'readonly' : ''}>${esc(active.code)}</textarea>
            <div class="python-editor-foot">
              <span class="mini-label">保存位置：进度目录/python-scripts/${esc(active.id)}.py</span>
              <span class="python-run-status ${S.ui.pythonRunning ? 'is-running' : statusError ? 'is-error' : ''}" id="python-run-status">${esc(statusLabel)}</span>
            </div>
          </section>
        </div>
        <div class="panel python-console">
          <div class="panel-head"><div><h2 class="panel-title">实时输出</h2><span class="panel-sub" id="python-console-meta">${S.ui.pythonRunning ? '运行中 · 流式输出' : 'stdout / stderr'}</span></div></div>
          <pre class="python-output" id="python-output">${outputHtml}</pre>
        </div>`
      : `<div class="panel empty-panel python-empty"><span class="mini-label">还没有脚本</span><h2>开始编写第一个 Python 脚本</h2><p>点击“新建脚本”会创建一个带有 requests 示例的模板，保存后可在进度目录中找到对应的 .py 文件。</p><button class="btn btn-primary" type="button" data-action="new-python-script">${icon('code', 14)}新建脚本</button></div>`;

    return `${head}
      ${!envReady ? pythonEnvPanelHtml() : ''}
      ${workspace}
      <div class="group-head"><h2>运行历史</h2><span class="group-meta">${runs.length} 条记录 · flag 自动保存</span></div>
      <div class="panel python-history">${runs.length ? runs.map(pythonRunRowHtml).join('') : '<div class="empty-panel"><p>还没有运行记录。保存并运行一个脚本后，输出、退出码和返回的 flag 会出现在这里。</p></div>'}</div>`;
  }

  async function savePythonDraft(silent = false) {
    const active = currentPythonScript();
    if (!active) return null;
    const nameEl = document.getElementById('python-script-name');
    const codeEl = document.getElementById('python-script-code');
    const name = nameEl ? nameEl.value.trim() : active.name;
    const code = codeEl ? codeEl.value : active.code;
    if (name === active.name && code === active.code) {
      if (!silent) toast('脚本没有修改');
      return active;
    }
    try {
      const res = await api(`/api/python/scripts/${encodeURIComponent(active.id)}`, {
        method: 'PUT',
        body: JSON.stringify({ name, code }),
      });
      const updated = res.script;
      S.ui.pythonScripts = S.ui.pythonScripts.map((script) => (script.id === updated.id ? updated : script));
      if (!silent) {
        toast('脚本已保存');
        renderApp({ preserveScroll: true });
      }
      return updated;
    } catch (error) {
      toast(error.message || '保存失败');
      return null;
    }
  }

  function openDeleteScriptModal(id) {
    const script = getPythonScriptById(id);
    if (!script) return;
    const modal = document.getElementById('modal');
    modal.innerHTML = `
      <div class="modal-body">
        <div class="modal-top"><span class="pill pill-severe">删除脚本</span><button class="icon-btn" type="button" data-action="close-modal" aria-label="关闭">${icon('close', 16)}</button></div>
        <h2 id="modal-title">删除脚本？</h2>
        <p class="modal-lead">将删除脚本“${esc(script.name)}”及其保存的 .py 文件。运行历史会保留。操作无法撤销。</p>
        <div class="modal-actions">
          <button class="btn btn-secondary" type="button" data-action="close-modal">取消</button>
          <button class="btn btn-danger" type="button" data-action="confirm-delete-python-script" data-id="${script.id}">确认删除</button>
        </div>
      </div>`;
    if (!modal.open) modal.showModal();
  }

  async function viewPythonRun(id) {
    if (S.ui.pythonRunDetail && S.ui.pythonRunDetail.id === id) {
      S.ui.pythonRunDetail = null;
      renderApp({ preserveScroll: true });
      return;
    }
    try {
      const res = await api(`/api/python/runs/${encodeURIComponent(id)}`);
      S.ui.pythonRunDetail = res.run;
      renderApp({ preserveScroll: true });
    } catch (error) {
      toast(error.message || '加载运行记录失败');
    }
  }

  async function runCurrentPythonScript() {
    if (S.ui.pythonRunning) return;
    const active = currentPythonScript();
    if (!active) {
      toast('请先新建脚本');
      return;
    }
    const saved = await savePythonDraft(true);
    if (!saved) return;

    S.ui.pythonRunning = true;
    S.ui.pythonOutputParts = [];
    S.ui.pythonRunStatus = '正在启动 Python…';
    S.ui.pythonRunDetail = null;
    renderApp({ preserveScroll: true });

    const outputEl = document.getElementById('python-output');
    const statusEl = document.getElementById('python-run-status');
    const metaEl = document.getElementById('python-console-meta');
    let firstChunk = true;
    const appendOutput = (type, text) => {
      if (!text) return;
      S.ui.pythonOutputParts.push({ type, data: text });
      if (!outputEl) return;
      if (firstChunk) {
        outputEl.textContent = '';
        firstChunk = false;
      }
      const span = document.createElement('span');
      if (type === 'stderr') span.className = 'python-stderr';
      span.textContent = text;
      outputEl.appendChild(span);
      outputEl.scrollTop = outputEl.scrollHeight;
    };

    let exitEvent = null;
    try {
      const response = await fetch(`/api/python/scripts/${encodeURIComponent(active.id)}/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      if (!response.ok) {
        let message = `运行请求失败（${response.status}）`;
        try {
          const data = await response.json();
          if (data.error) message = data.error;
        } catch {
          /* ignore */
        }
        throw new Error(message);
      }
      if (!response.body) throw new Error('浏览器不支持流式响应');

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let newline;
        while ((newline = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, newline).trim();
          buffer = buffer.slice(newline + 1);
          if (!line) continue;
          let event;
          try {
            event = JSON.parse(line);
          } catch {
            continue;
          }
          if (event.type === 'start') {
            S.ui.pythonRunStatus = `运行中 · Python ${event.python}`;
            if (statusEl) statusEl.textContent = S.ui.pythonRunStatus;
            if (metaEl) metaEl.textContent = `运行中 · ${event.python}`;
          } else if (event.type === 'stdout' || event.type === 'stderr') {
            appendOutput(event.type, event.data);
          } else if (event.type === 'notice' || event.type === 'error') {
            appendOutput('stderr', `\n[${event.type}] ${event.message}\n`);
            if (event.type === 'error') {
              S.ui.pythonRunStatus = event.message;
              if (statusEl) statusEl.textContent = S.ui.pythonRunStatus;
            }
          } else if (event.type === 'exit') {
            exitEvent = event;
            const flagCount = (event.flags || []).length;
            if (event.exitCode === 0) {
              S.ui.pythonRunStatus = `运行完成（退出码 0，${event.durationMs} ms${flagCount ? `，发现 ${flagCount} 个 flag` : ''}）`;
            } else {
              S.ui.pythonRunStatus = `运行失败（退出码 ${event.exitCode === null ? '—' : event.exitCode}${event.error ? `：${event.error}` : ''}）`;
            }
            if (statusEl) {
              statusEl.textContent = S.ui.pythonRunStatus;
              statusEl.classList.toggle('is-error', event.exitCode !== 0);
              statusEl.classList.toggle('is-running', false);
            }
            if (metaEl) metaEl.textContent = event.exitCode === 0 ? '运行结束' : '运行出错';
            if (flagCount) toast(`运行完成，发现 ${flagCount} 个 flag`);
          }
        }
      }
      if (!exitEvent) {
        S.ui.pythonRunStatus = '运行结束（未收到结束事件）';
      }
      try {
        const runsRes = await api('/api/python/runs');
        S.ui.pythonRuns = runsRes.runs || [];
      } catch {
        /* 历史刷新失败不阻断结果展示 */
      }
    } catch (error) {
      S.ui.pythonRunStatus = `运行失败：${error.message || '未知错误'}`;
      appendOutput('stderr', `\n[error] ${error.message || '未知错误'}\n`);
      toast(error.message || '运行失败');
    } finally {
      S.ui.pythonRunning = false;
      renderApp({ preserveScroll: true });
    }
  }

  // ───────────────────────────── 工具速查 ─────────────────────────────

  function filteredTools() {
    const query = S.ui.toolQuery.trim().toLowerCase();
    return S.data.tools.filter((tool) => {
      if (S.ui.toolCategory !== '全部' && tool.category !== S.ui.toolCategory) return false;
      if (query) {
        const haystack = [tool.name, tool.category, tool.summary, tool.note, tool.command].join(' ').toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }

  function renderToolsRegion() {
    const list = filteredTools();
    if (!list.length) {
      return `<div class="panel empty-panel"><p>没有找到匹配的工具或 Payload。换一个关键词，或切换分类。</p><button class="btn btn-secondary btn-sm" type="button" data-action="reset-tool-filters">重置筛选</button></div>`;
    }
    const categories = S.data.toolCategories.filter((cat) => cat !== '全部').filter((cat) => list.some((tool) => tool.category === cat));
    const groups = categories
      .map((cat) => {
        const tools = list.filter((tool) => tool.category === cat);
        const rows = tools
          .map(
            (tool) => `
          <article class="tool-row">
            <div class="tool-info">
              <h3>${esc(tool.name)}</h3>
              <p>${esc(tool.summary)}</p>
              <p class="tool-note">${esc(tool.note)}</p>
            </div>
            <div class="tool-code">
              <div class="cmd-head"><span class="cmd-lang">命令模板</span><button class="btn btn-ghost btn-sm" type="button" data-action="copy-tool" data-id="${tool.id}">${icon('copy', 13)}复制</button></div>
              <pre><code>${esc(tool.command)}</code></pre>
            </div>
          </article>`
          )
          .join('');
        return `<div class="group-head"><h2>${esc(cat)}</h2><span class="group-meta">${tools.length} 条</span></div><div class="panel tool-list">${rows}</div>`;
      })
      .join('');
    return `<div class="list-meta"><span>显示 ${list.length} / ${S.data.tools.length} 条命令与速查</span></div>${groups}`;
  }

  function updateToolsRegion() {
    const region = document.getElementById('tools-region');
    if (region) region.innerHTML = renderToolsRegion();
    document.querySelectorAll('[data-action="set-tool-cat"]').forEach((btn) => {
      const active = btn.dataset.category === S.ui.toolCategory;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
  }

  function renderTools() {
    const counts = {};
    S.data.tools.forEach((tool) => {
      counts[tool.category] = (counts[tool.category] || 0) + 1;
    });
    const tabs = S.data.toolCategories
      .map((cat) => {
        const active = cat === S.ui.toolCategory;
        const count = cat === '全部' ? S.data.tools.length : counts[cat] || 0;
        return `<button class="tab ${active ? 'active' : ''}" type="button" role="tab" aria-selected="${active}" data-action="set-tool-cat" data-category="${esc(cat)}">${esc(cat)}<span class="count">${count}</span></button>`;
      })
      .join('');
    return `
      <div class="page-head">
        <div>
          <h1>工具速查</h1>
          <p class="sub">${S.data.tools.length} 条高频命令、参数模板与 Payload 速查。按阶段整理，支持搜索与一键复制。</p>
        </div>
      </div>
      <div class="tabs tabs-scroll" role="tablist" aria-label="工具分类">${tabs}</div>
      <div class="toolbar">
        <div class="search-box">${icon('search', 15)}<input class="input search-input" type="search" placeholder="搜索工具、命令或参数" aria-label="搜索工具" data-filter="tool-query" value="${esc(S.ui.toolQuery)}" autocomplete="off"></div>
      </div>
      <div id="tools-region">${renderToolsRegion()}</div>`;
  }

  // ───────────────────────────── 报告工坊 ─────────────────────────────

  function getReportFindings() {
    const st = S.data.state;
    const excluded = new Set((st.report.excluded || []).slice());
    return S.data.labs
      .filter((lab) => isSolved(lab.id) && !excluded.has(lab.id))
      .map((lab) => ({ lab, note: st.notes[lab.id] || '' }))
      .sort((a, b) => (SEV_ORDER[a.lab.severity] ?? 9) - (SEV_ORDER[b.lab.severity] ?? 9) || a.lab.order - b.lab.order);
  }

  function countSeverities(findings) {
    const counts = { 严重: 0, 高危: 0, 中危: 0, 低危: 0 };
    findings.forEach(({ lab }) => {
      if (counts[lab.severity] !== undefined) counts[lab.severity] += 1;
    });
    return counts;
  }

  function autoSummary(findings) {
    if (!findings.length) {
      return '本次评估尚未纳入已确认的发现。请先在靶场中完成关卡并提交 flag，报告工坊会自动把已通关关卡整理为发现；也可以继续完成更多测试后重新生成。';
    }
    const counts = countSeverities(findings);
    const categories = {};
    findings.forEach(({ lab }) => {
      categories[lab.category] = (categories[lab.category] || 0) + 1;
    });
    const top = Object.entries(categories)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([name, count]) => `${name}（${count} 项）`)
      .join('、');
    const priorityItems = findings.filter(({ lab }) => lab.severity === '严重' || lab.severity === '高危').slice(0, 3);
    const priority = priorityItems.length ? `建议优先处理：${priorityItems.map(({ lab }) => lab.title).join('、')}。` : '建议优先处理严重级别较高、可利用性最强的发现，并在修复后进行复测。';
    return `本次评估共确认并验证 ${findings.length} 个安全问题，其中严重 ${counts.严重} 个、高危 ${counts.高危} 个、中危 ${counts.中危} 个、低危 ${counts.低危} 个。问题主要集中在${top}。${priority}`;
  }

  function effectiveSummary(findings) {
    const custom = (S.data.state.report.summary || '').trim();
    return custom || autoSummary(findings);
  }

  function renderReportPreview() {
    const report = S.data.state.report;
    const findings = getReportFindings();
    const counts = countSeverities(findings);
    const summary = effectiveSummary(findings);
    const date = report.date || todayStr();
    const findingHtml = findings.length
      ? `<ol class="paper-findings">${findings
          .map(
            ({ lab, note }, index) => `
          <li>
            <div class="paper-finding-head"><span class="paper-finding-no mono">F-${pad2(index + 1)}</span><span class="paper-finding-title">${esc(lab.title)}</span><span class="pill pill-sev-${SEV_CLASS[lab.severity]}">${lab.severity}</span></div>
            <div class="paper-finding-meta">${levelLabel(lab.level)} · ${esc(lab.category)} · ${esc(lab.cwe)}</div>
            <p>${esc(lab.impact)}</p>
            ${note.trim() ? `<div class="paper-note"><b>测试记录</b><span>${esc(note.trim())}</span></div>` : ''}
            <div class="paper-remedy"><b>修复建议</b><span>${esc(lab.remediation)}</span></div>
          </li>`
          )
          .join('')}</ol>`
      : `<div class="paper-empty">暂无纳入报告的发现。通关任意关卡后，它会自动出现在这里。</div>`;
    return `
      <div class="paper-title">${esc(report.projectName || '渗透测试报告')}</div>
      <div class="paper-meta">
        <div><span>客户</span><span>${esc(report.client || '未填写')}</span></div>
        <div><span>测试人员</span><span>${esc(report.tester || S.data.state.profile.name || '未填写')}</span></div>
        <div><span>测试日期</span><span class="mono">${esc(date)}</span></div>
        <div><span>评估范围</span><span>${esc(report.scope || '未填写')}</span></div>
      </div>
      <h3>管理层摘要</h3>
      <p class="paper-summary">${esc(summary)}</p>
      <div class="paper-counts">
        <div><span>严重</span><b class="mono">${counts.严重}</b></div>
        <div><span>高危</span><b class="mono">${counts.高危}</b></div>
        <div><span>中危</span><b class="mono">${counts.中危}</b></div>
        <div><span>低危</span><b class="mono">${counts.低危}</b></div>
        <div><span>合计</span><b class="mono">${findings.length}</b></div>
      </div>
      <h3>发现概览</h3>
      ${findingHtml}`;
  }

  function reportStatsHtml() {
    const allSolved = S.data.labs.filter((lab) => isSolved(lab.id));
    const findings = getReportFindings();
    const counts = countSeverities(findings);
    return `
      <div class="kpi-cell"><div class="kpi-label">已通关关卡</div><div class="kpi-value">${allSolved.length}<span class="kpi-suffix">/ ${S.data.labs.length}</span></div></div>
      <div class="kpi-cell"><div class="kpi-label">纳入报告</div><div class="kpi-value">${findings.length}<span class="kpi-suffix">条发现</span></div></div>
      <div class="kpi-cell"><div class="kpi-label">严重 / 高危</div><div class="kpi-value">${counts.严重}<span class="kpi-suffix">严重</span> ${counts.高危}<span class="kpi-suffix">高危</span></div></div>
      <div class="kpi-cell"><div class="kpi-label">中危 / 低危</div><div class="kpi-value">${counts.中危}<span class="kpi-suffix">中危</span> ${counts.低危}<span class="kpi-suffix">低危</span></div></div>`;
  }

  function updateReportPreview() {
    const preview = document.getElementById('report-preview');
    if (preview) preview.innerHTML = renderReportPreview();
    const stats = document.getElementById('report-stats');
    if (stats) stats.innerHTML = reportStatsHtml();
    updateSaveLabel();
  }

  function updateSaveLabel() {
    const el = document.getElementById('report-save-state');
    if (!el) return;
    if (S.ui.reportDirty) {
      el.textContent = '有未保存更改';
      el.className = 'save-state is-dirty';
    } else if (S.ui.reportSavedAt) {
      const d = S.ui.reportSavedAt;
      el.textContent = `已保存 ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
      el.className = 'save-state';
    } else {
      el.textContent = '草稿已同步';
      el.className = 'save-state';
    }
  }

  function renderReport() {
    const st = S.data.state;
    const report = st.report;
    const findings = getReportFindings();
    const solvedLabs = S.data.labs.filter((lab) => isSolved(lab.id)).sort((a, b) => (SEV_ORDER[a.severity] ?? 9) - (SEV_ORDER[b.severity] ?? 9) || a.order - b.order);
    const excluded = new Set(report.excluded || []);

    const findingRows = solvedLabs.length
      ? solvedLabs
          .map((lab) => {
            const included = !excluded.has(lab.id);
            const level = getLevel(lab.level);
            return `
            <label class="finding-row ${included ? '' : 'is-excluded'}">
              <input type="checkbox" data-report-exclude="${lab.id}" ${included ? 'checked' : ''}>
              <span class="finding-main"><span class="finding-title">${esc(lab.title)}</span><span class="finding-meta">${level.code} · ${esc(lab.category)} · ${esc(lab.cwe)}${st.notes[lab.id] ? ' · 已有测试记录' : ''}</span></span>
              <span class="pill pill-sev-${SEV_CLASS[lab.severity]}">${lab.severity}</span>
            </label>`;
          })
          .join('')
      : `<div class="empty"><p>还没有已通关的关卡。先完成任意关卡，它会自动出现在这里，并进入报告预览。</p><a class="btn btn-secondary btn-sm" href="#/labs">去靶场 ${icon('arrowRight', 13)}</a></div>`;

    const savedAt = S.ui.reportSavedAt ? `已保存 ${pad2(S.ui.reportSavedAt.getHours())}:${pad2(S.ui.reportSavedAt.getMinutes())}` : '草稿已同步';
    const saveClass = S.ui.reportDirty ? 'save-state is-dirty' : 'save-state';
    const saveText = S.ui.reportDirty ? '有未保存更改' : savedAt;

    return `
      <div class="page-head">
        <div>
          <h1>报告工坊</h1>
          <p class="sub">已通关关卡会自动变成发现列表。补充范围、人员与摘要，导出可直接交付的 Markdown 报告。</p>
        </div>
        <div class="page-actions">
          <span class="${saveClass}" id="report-save-state">${saveText}</span>
          <button class="btn btn-secondary" type="button" data-action="save-report">保存草稿</button>
          <button class="btn btn-primary" type="button" data-action="export-report">${icon('download', 14)}导出 Markdown</button>
        </div>
      </div>
      <section class="kpi-band" id="report-stats" aria-label="报告统计">${reportStatsHtml()}</section>
      <div class="report-grid">
        <div class="report-editor">
          <section class="panel">
            <div class="panel-head"><h2 class="panel-title">报告信息</h2><span class="panel-sub">将写入封面与摘要</span></div>
            <div class="form-grid">
              <div class="field"><label for="report-projectName">报告标题</label><input class="input" id="report-projectName" data-report-field="projectName" value="${esc(report.projectName)}" placeholder="例如：星港科技 Web 应用渗透测试报告"></div>
              <div class="field"><label for="report-client">客户</label><input class="input" id="report-client" data-report-field="client" value="${esc(report.client)}" placeholder="客户名称"></div>
              <div class="field"><label for="report-tester">测试人员</label><input class="input" id="report-tester" data-report-field="tester" value="${esc(report.tester)}" placeholder="${esc(st.profile.name)}"></div>
              <div class="field"><label for="report-date">测试日期</label><input class="input" id="report-date" type="date" data-report-field="date" value="${esc(report.date)}"></div>
              <div class="field field-full"><label for="report-scope">评估范围</label><textarea class="textarea" id="report-scope" rows="3" data-report-field="scope">${esc(report.scope)}</textarea></div>
              <div class="field field-full"><label for="report-summary">管理层摘要</label><textarea class="textarea" id="report-summary" rows="5" data-report-field="summary" placeholder="留空将由系统根据已纳入发现自动生成。">${esc(report.summary)}</textarea><p class="panel-note">留空时自动生成；填写后将覆盖自动摘要，并实时反映在右侧预览中。</p></div>
            </div>
          </section>

          <section class="panel">
            <div class="panel-head"><h2 class="panel-title">纳入报告的发现</h2><span class="panel-sub">${findings.length} / ${solvedLabs.length} 已纳入</span></div>
            <div class="finding-list">${findingRows}</div>
            <p class="panel-note finding-foot">取消勾选可把某条发现排除在报告之外（仍在靶场中保留通关记录）。</p>
          </section>
        </div>
        <aside class="report-preview">
          <div class="panel-head"><h2 class="panel-title">实时预览</h2><span class="panel-sub">Markdown 渲染摘要</span></div>
          <div class="report-paper" id="report-preview">${renderReportPreview()}</div>
        </aside>
      </div>`;
  }

  async function saveReport(silent) {
    try {
      const res = await api('/api/report', { method: 'POST', body: JSON.stringify({ patch: S.data.state.report }) });
      applyState(res.state);
      S.ui.reportDirty = false;
      S.ui.reportSavedAt = new Date();
      updateSaveLabel();
      if (!silent) toast('报告草稿已保存');
      return true;
    } catch (error) {
      toast(error.message || '保存失败');
      return false;
    }
  }

  async function exportReport() {
    if (S.ui.reportDirty) {
      const ok = await saveReport(true);
      if (!ok) return;
    }
    window.location.href = '/api/report/export';
    toast('正在生成 Markdown 报告，请查看浏览器下载');
  }

  // ───────────────────────────── 设置 ─────────────────────────────

  function renderSettings() {
    const st = S.data.state;
    const product = S.data.product;
    return `
      <div class="page-head">
        <div>
          <h1>设置</h1>
          <p class="sub">个人资料、本地靶场服务与学习数据管理。</p>
        </div>
      </div>
      <div class="settings-grid">
        <div class="settings-label"><h2>个人资料</h2><p>显示在侧边栏、报告与军衔卡片中。</p></div>
        <section class="panel settings-panel">
          <form id="profile-form" class="form-inline">
            <div class="field grow"><label for="profile-name">显示名称</label><input class="input" id="profile-name" name="name" value="${esc(st.profile.name)}" maxlength="40" required></div>
            <button class="btn btn-primary" type="submit">保存资料</button>
          </form>
          <p class="panel-note">当前军衔：${esc(st.rank.name)} · 累计 ${fmtNum(st.xp)} XP</p>
        </section>

        <div class="settings-label"><h2>靶场服务</h2><p>控制台与漏洞靶场均只监听本机回环地址。</p></div>
        <section class="panel settings-panel">
          <div class="kv-list">
            <div class="kv"><span class="kv-label">学习控制台</span><span class="kv-value mono">${esc(product.controlBase)}</span></div>
            <div class="kv"><span class="kv-label">漏洞靶场</span><span class="kv-value mono">${esc(product.targetBase)}</span></div>
            <div class="kv"><span class="kv-label">版本</span><span class="kv-value mono">BreachLab v${esc(product.version)}</span></div>
            <div class="kv"><span class="kv-label">运行状态</span><span class="kv-value"><span class="pill pill-positive"><span class="status-dot small" aria-hidden="true"></span>服务运行中</span></span></div>
          </div>
          <div class="settings-actions"><a class="btn btn-secondary btn-sm" href="${esc(product.targetBase)}" target="_blank" rel="noopener">打开星港科技门户 ${icon('external', 13)}</a><a class="btn btn-secondary btn-sm" href="${esc(product.targetBase)}/robots.txt" target="_blank" rel="noopener">查看 robots.txt</a></div>
          <p class="panel-note">提示：靶场有意包含命令执行、文件上传与反序列化等漏洞，只应在本地学习环境中运行，不要将端口暴露到公网。</p>
        </section>

        <div class="settings-label"><h2>学习数据</h2><p>进度、笔记与报告草稿保存在本地 <span class="mono">data/progress.json</span>。</p></div>
        <section class="panel settings-panel">
          <div class="kv-list">
            <div class="kv"><span class="kv-label">已通关关卡</span><span class="kv-value mono">${st.stats.labsSolved} / ${st.stats.labsTotal}</span></div>
            <div class="kv"><span class="kv-label">已读指南</span><span class="kv-value mono">${st.stats.lessonsDone} / ${st.stats.lessonsTotal}</span></div>
            <div class="kv"><span class="kv-label">Python 课时</span><span class="kv-value mono">${st.stats.pythonDone} / ${st.stats.pythonTotal}</span></div>
            <div class="kv"><span class="kv-label">项目里程碑</span><span class="kv-value mono">${st.stats.milestonesDone} / ${st.stats.milestonesTotal}</span></div>
            <div class="kv"><span class="kv-label">累计经验</span><span class="kv-value mono">${fmtNum(st.xp)} XP</span></div>
          </div>
          <div class="settings-danger">
            <div><strong>重置全部学习数据</strong><p class="panel-note">清空通关记录、已读状态、Python 课时、项目进度、笔记与报告草稿，且无法恢复。</p></div>
            <button class="btn btn-danger" type="button" data-action="reset-progress">重置学习数据</button>
          </div>
        </section>

        <div class="settings-label"><h2>关于断界</h2><p>为本地渗透测试学习而构建的离线实训环境。</p></div>
        <section class="panel settings-panel">
          <p class="prose small">断界 BreachLab 把课程、靶场、指南、工具与报告串成一个闭环：读一篇指南、打对应关卡、写下三行笔记、在项目中整理成交付物。内置 ${S.data.labs.length} 个关卡、${S.data.guides.length} 篇指南、${S.data.projects.length} 个实战项目与 ${S.data.tools.length} 条工具速查。</p>
          <p class="panel-note">所有目标系统均为模拟环境，flag 仅用于学习验证。</p>
        </section>
      </div>`;
  }

  function openResetModal() {
    const modal = document.getElementById('modal');
    modal.innerHTML = `
      <div class="modal-body">
        <div class="modal-top"><span class="pill pill-severe">不可撤销</span><button class="icon-btn" type="button" data-action="close-modal" aria-label="关闭">${icon('close', 16)}</button></div>
        <h2 id="modal-title">重置全部学习数据？</h2>
        <p class="modal-lead">这会清空全部通关记录、已读指南、Python 课时、项目里程碑、笔记与报告草稿，所有经验值归零。操作无法撤销。</p>
        <div class="modal-actions">
          <button class="btn btn-secondary" type="button" data-action="close-modal">取消</button>
          <button class="btn btn-danger" type="button" data-action="confirm-reset">确认重置</button>
        </div>
      </div>`;
    if (!modal.open) modal.showModal();
  }

  async function confirmReset() {
    try {
      const res = await api('/api/progress/reset', { method: 'POST', body: JSON.stringify({ confirm: true }) });
      applyState(res.state);
      S.ui.currentLab = null;
      S.ui.reportDirty = false;
      S.ui.reportSavedAt = null;
      S.ui.labHints = {};
      closeModal();
      if (location.hash !== '#/overview') location.hash = '#/overview';
      else renderApp();
      toast('学习数据已重置');
    } catch (error) {
      toast(error.message || '重置失败');
    }
  }

  // ───────────────────────────── 渲染入口 ─────────────────────────────

  function renderApp(options = {}) {
    if (!S.data) return;
    const preserve = Boolean(options.preserveScroll);
    const savedY = window.scrollY || 0;
    const route = S.route;

    const sidebar = document.getElementById('sidebar');
    const topbar = document.getElementById('mobile-topbar');
    if (sidebar) sidebar.innerHTML = sidebarHtml();
    if (topbar) topbar.innerHTML = mobileTopbarHtml();

    let html = '';
    if (route.name === 'overview') html = renderOverview();
    else if (route.name === 'path') html = renderPath();
    else if (route.name === 'labs') html = renderLabs();
    else if (route.name === 'lab') html = renderLabDetail();
    else if (route.name === 'projects') html = renderProjects();
    else if (route.name === 'project') html = renderProjectDetail();
    else if (route.name === 'knowledge') html = renderKnowledge();
    else if (route.name === 'guide') html = renderGuidePage();
    else if (route.name === 'python') html = renderPython();
    else if (route.name === 'pythonLesson') html = renderPythonLessonPage();
    else if (route.name === 'pythonWorkspace') html = renderPythonWorkspace();
    else if (route.name === 'tools') html = renderTools();
    else if (route.name === 'report') html = renderReport();
    else if (route.name === 'settings') html = renderSettings();
    else html = renderOverview();

    const view = document.getElementById('view');
    view.innerHTML = html;

    if (S.ui.sidebarOpen) toggleSidebar(true);
    else toggleSidebar(false);

    if (route.name === 'guide' && S.guideCache.has(route.id)) setupGuideToc();
    else if (S.ui.tocObserver) {
      S.ui.tocObserver.disconnect();
      S.ui.tocObserver = null;
    }

    if (preserve) requestAnimationFrame(() => window.scrollTo(0, savedY));
    else window.scrollTo(0, 0);
  }

  function onRouteChange() {
    S.route = parseRoute();
    prepareRoute();
    renderApp();
  }

  // ───────────────────────────── 事件处理 ─────────────────────────────

  document.addEventListener('click', async (event) => {
    const actionEl = event.target.closest('[data-action]');
    const modal = document.getElementById('modal');
    if (event.target === modal) {
      closeModal();
      return;
    }
    const hashLink = event.target.closest('a[href^="#/"]');
    if (hashLink && S.ui.sidebarOpen) toggleSidebar(false);
    if (!actionEl) return;
    const action = actionEl.dataset.action;

    if (action === 'boot-retry') {
      event.preventDefault();
      boot();
      return;
    }
    if (!S.data) return;

    const prevent = () => event.preventDefault();

    switch (action) {
      case 'toggle-sidebar': {
        prevent();
        toggleSidebar(!S.ui.sidebarOpen);
        break;
      }
      case 'close-sidebar': {
        prevent();
        toggleSidebar(false);
        break;
      }
      case 'close-modal': {
        closeModal();
        break;
      }
      case 'filter-level': {
        prevent();
        S.ui.labLevel = String(actionEl.dataset.level);
        S.ui.labCategory = 'all';
        S.ui.labTab = 'all';
        S.ui.labQuery = '';
        if (S.route.name === 'labs') renderApp();
        else {
          if (location.hash === '#/labs') onRouteChange();
          else location.hash = '#/labs';
        }
        break;
      }
      case 'set-path-level': {
        prevent();
        S.ui.pathLevel = Number(actionEl.dataset.level);
        renderApp({ preserveScroll: true });
        break;
      }
      case 'set-lab-tab': {
        prevent();
        S.ui.labTab = actionEl.dataset.tab;
        updateLabsRegion();
        break;
      }
      case 'set-project-level': {
        prevent();
        S.ui.projectLevel = actionEl.dataset.level;
        renderApp({ preserveScroll: true });
        break;
      }
      case 'set-guide-level': {
        prevent();
        S.ui.guideLevel = actionEl.dataset.level;
        updateKnowledgeRegion();
        break;
      }
      case 'set-tool-cat': {
        prevent();
        S.ui.toolCategory = actionEl.dataset.category;
        updateToolsRegion();
        break;
      }
      case 'reset-lab-filters': {
        prevent();
        S.ui.labQuery = '';
        S.ui.labLevel = 'all';
        S.ui.labCategory = 'all';
        S.ui.labTab = 'all';
        renderApp({ preserveScroll: true });
        break;
      }
      case 'reset-guide-filters': {
        prevent();
        S.ui.guideQuery = '';
        S.ui.guideLevel = 'all';
        renderApp({ preserveScroll: true });
        break;
      }
      case 'reset-tool-filters': {
        prevent();
        S.ui.toolQuery = '';
        S.ui.toolCategory = '全部';
        renderApp({ preserveScroll: true });
        break;
      }
      case 'reveal-hint': {
        prevent();
        const labId = actionEl.dataset.lab;
        S.ui.labHints[labId] = (S.ui.labHints[labId] || 0) + 1;
        renderApp({ preserveScroll: true });
        break;
      }
      case 'toggle-solution': {
        prevent();
        S.ui.labSolutionOpen = !S.ui.labSolutionOpen;
        renderApp({ preserveScroll: true });
        break;
      }
      case 'copy-command': {
        prevent();
        const lab = getLab(actionEl.dataset.lab);
        const index = Number(actionEl.dataset.index);
        if (lab && lab.solution.commands[index]) copyToClipboard(lab.solution.commands[index].code);
        break;
      }
      case 'copy-tool': {
        prevent();
        const tool = getTool(actionEl.dataset.id);
        if (tool) copyToClipboard(tool.command);
        break;
      }
      case 'copy-text': {
        prevent();
        copyToClipboard(actionEl.dataset.text || '');
        break;
      }
      case 'toggle-lesson': {
        prevent();
        const slug = actionEl.dataset.slug;
        const done = actionEl.dataset.done === 'true';
        try {
          const res = await api('/api/progress/lesson', { method: 'POST', body: JSON.stringify({ slug, done }) });
          applyState(res.state);
          toast(done ? '已标记为已读，+20 XP' : '已取消已读状态');
          renderApp({ preserveScroll: true });
        } catch (error) {
          toast(error.message || '操作失败');
        }
        break;
      }
      case 'toggle-python': {
        prevent();
        const slug = actionEl.dataset.slug;
        const done = actionEl.dataset.done === 'true';
        try {
          const res = await api('/api/progress/python', { method: 'POST', body: JSON.stringify({ slug, done }) });
          applyState(res.state);
          toast(done ? 'Python 课时已完成，+20 XP' : '已取消完成状态');
          renderApp({ preserveScroll: true });
        } catch (error) {
          toast(error.message || '操作失败');
        }
        break;
      }
      case 'refresh-python-env': {
        prevent();
        if (S.ui.pythonEnvBusy) break;
        S.ui.pythonEnvBusy = true;
        renderApp({ preserveScroll: true });
        try {
          const res = await api('/api/python/status');
          S.data.pythonModule.env = res.pythonEnv;
          toast(res.pythonEnv.ok ? 'Python 环境检查通过' : 'Python 环境仍需配置');
        } catch (error) {
          toast(error.message || '检查失败');
        } finally {
          S.ui.pythonEnvBusy = false;
          renderApp({ preserveScroll: true });
        }
        break;
      }
      case 'retry-python': {
        prevent();
        S.pythonCache.delete(actionEl.dataset.slug);
        S.ui.pythonError = '';
        S.ui.loadingPython = null;
        renderApp({ preserveScroll: true });
        break;
      }
      case 'new-python-script': {
        prevent();
        if (S.ui.pythonRunning) break;
        let saved = null;
        if (currentPythonScript()) {
          saved = await savePythonDraft(true);
          if (!saved) break;
        }
        try {
          const name = `新脚本 ${(S.ui.pythonScripts || []).length + 1}`;
          const res = await api('/api/python/scripts', { method: 'POST', body: JSON.stringify({ name }) });
          S.ui.pythonScripts = [res.script, ...(S.ui.pythonScripts || [])];
          S.ui.pythonScriptId = res.script.id;
          S.ui.pythonRunDetail = null;
          S.ui.pythonOutputParts = [];
          S.ui.pythonRunStatus = '';
          renderApp({ preserveScroll: true });
          toast('已新建脚本');
        } catch (error) {
          toast(error.message || '新建脚本失败');
        }
        break;
      }
      case 'select-python-script': {
        prevent();
        if (S.ui.pythonRunning) {
          toast('脚本正在运行，请等待结束');
          break;
        }
        const targetId = actionEl.dataset.id;
        const current = currentPythonScript();
        if (current && current.id !== targetId) {
          const saved = await savePythonDraft(true);
          if (!saved) break;
        }
        S.ui.pythonScriptId = targetId;
        S.ui.pythonRunDetail = null;
        S.ui.pythonOutputParts = [];
        S.ui.pythonRunStatus = '';
        renderApp({ preserveScroll: true });
        break;
      }
      case 'save-python-script': {
        prevent();
        await savePythonDraft(false);
        break;
      }
      case 'run-python-script': {
        prevent();
        await runCurrentPythonScript();
        break;
      }
      case 'delete-python-script': {
        prevent();
        if (S.ui.pythonRunning) {
          toast('脚本正在运行，请等待结束');
          break;
        }
        openDeleteScriptModal(actionEl.dataset.id);
        break;
      }
      case 'confirm-delete-python-script': {
        prevent();
        const deleteId = actionEl.dataset.id;
        closeModal();
        try {
          if (S.ui.pythonScriptId !== deleteId && currentPythonScript()) {
            await savePythonDraft(true);
          }
          await api(`/api/python/scripts/${encodeURIComponent(deleteId)}`, { method: 'DELETE' });
          S.ui.pythonScripts = (S.ui.pythonScripts || []).filter((script) => script.id !== deleteId);
          if (S.ui.pythonScriptId === deleteId) {
            S.ui.pythonScriptId = S.ui.pythonScripts[0] ? S.ui.pythonScripts[0].id : null;
            S.ui.pythonRunDetail = null;
            S.ui.pythonOutputParts = [];
            S.ui.pythonRunStatus = '';
          }
          renderApp({ preserveScroll: true });
          toast('脚本已删除');
        } catch (error) {
          toast(error.message || '删除脚本失败');
        }
        break;
      }
      case 'view-python-run': {
        prevent();
        await viewPythonRun(actionEl.dataset.id);
        break;
      }
      case 'reload-python-workspace': {
        prevent();
        S.ui.pythonScripts = null;
        S.ui.pythonRuns = null;
        S.ui.pythonScriptsError = '';
        S.ui.pythonScriptsLoading = false;
        renderApp({ preserveScroll: true });
        break;
      }
      case 'toggle-milestone': {
        prevent();
        const projectId = actionEl.dataset.project;
        const milestoneId = actionEl.dataset.milestone;
        const done = actionEl.dataset.done === 'true';
        try {
          const res = await api('/api/progress/project', { method: 'POST', body: JSON.stringify({ projectId, milestoneId, done }) });
          applyState(res.state);
          toast(done ? '里程碑已完成，+25 XP' : '已取消里程碑');
          renderApp({ preserveScroll: true });
        } catch (error) {
          toast(error.message || '操作失败');
        }
        break;
      }
      case 'save-note': {
        prevent();
        const labId = actionEl.dataset.lab;
        const textarea = document.getElementById('lab-note');
        const text = textarea ? textarea.value : '';
        try {
          const res = await api(`/api/labs/${encodeURIComponent(labId)}/note`, { method: 'POST', body: JSON.stringify({ text }) });
          applyState(res.state);
          S.ui.labNoteDraft = null;
          S.ui.labNoteMsg = '笔记已保存，可在报告中查看';
          const msg = document.getElementById('note-msg');
          if (msg) msg.textContent = S.ui.labNoteMsg;
          toast('笔记已保存');
        } catch (error) {
          toast(error.message || '保存失败');
        }
        break;
      }
      case 'scroll-toc': {
        prevent();
        const target = document.getElementById(actionEl.dataset.target || '');
        if (target) {
          const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
          document.querySelectorAll('.guide-toc .toc-link').forEach((link) => link.classList.toggle('active', link === actionEl));
        }
        break;
      }
      case 'retry-guide': {
        prevent();
        S.guideCache.delete(actionEl.dataset.slug);
        S.ui.guideError = '';
        S.ui.loadingGuide = null;
        renderApp({ preserveScroll: true });
        break;
      }
      case 'save-report': {
        prevent();
        await saveReport(false);
        break;
      }
      case 'export-report': {
        prevent();
        await exportReport();
        break;
      }
      case 'reset-progress': {
        prevent();
        openResetModal();
        break;
      }
      case 'confirm-reset': {
        prevent();
        await confirmReset();
        break;
      }
      default:
        break;
    }
  });

  document.addEventListener('submit', async (event) => {
    if (event.target.id === 'flag-form') {
      event.preventDefault();
      const labId = event.target.dataset.labId;
      const input = event.target.querySelector('input[name="flag"]');
      const flag = input ? input.value.trim() : '';
      if (!flag) {
        const err = document.getElementById('flag-error');
        if (err) err.textContent = '请输入 flag。';
        return;
      }
      await submitFlag(labId, flag);
      return;
    }
    if (event.target.id === 'profile-form') {
      event.preventDefault();
      const input = event.target.querySelector('input[name="name"]');
      try {
        const res = await api('/api/profile', { method: 'POST', body: JSON.stringify({ name: input ? input.value : '' }) });
        applyState(res.state);
        toast('个人资料已保存');
        renderApp({ preserveScroll: true });
      } catch (error) {
        toast(error.message || '保存失败');
      }
    }
  });

  document.addEventListener('input', (event) => {
    const target = event.target;
    if (!target) return;
    const filter = target.dataset ? target.dataset.filter : null;
    if (filter === 'lab-query') {
      S.ui.labQuery = target.value;
      updateLabsRegion();
      return;
    }
    if (filter === 'guide-query') {
      S.ui.guideQuery = target.value;
      updateKnowledgeRegion();
      return;
    }
    if (filter === 'tool-query') {
      S.ui.toolQuery = target.value;
      updateToolsRegion();
      return;
    }
    if (target.id === 'lab-note') {
      S.ui.labNoteDraft = target.value;
      return;
    }
    const field = target.dataset ? target.dataset.reportField : null;
    if (field) {
      S.data.state.report[field] = target.value;
      S.ui.reportDirty = true;
      updateReportPreview();
    }
  });

  document.addEventListener('change', (event) => {
    const target = event.target;
    if (!target) return;
    const filter = target.dataset ? target.dataset.filter : null;
    if (filter === 'lab-level') {
      S.ui.labLevel = target.value;
      updateLabsRegion();
      return;
    }
    if (filter === 'lab-category') {
      S.ui.labCategory = target.value;
      updateLabsRegion();
      return;
    }
    const excludeId = target.dataset ? target.dataset.reportExclude : null;
    if (excludeId) {
      const excluded = new Set(S.data.state.report.excluded || []);
      if (target.checked) excluded.delete(excludeId);
      else excluded.add(excludeId);
      S.data.state.report.excluded = Array.from(excluded);
      S.ui.reportDirty = true;
      renderApp({ preserveScroll: true });
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && S.ui.sidebarOpen) {
      toggleSidebar(false);
    }
  });

  // ───────────────────────────── 启动 ─────────────────────────────

  async function boot() {
    const view = document.getElementById('view');
    try {
      const data = await api('/api/bootstrap');
      S.data = data;
      S.route = parseRoute();
      prepareRoute();
      renderApp();
    } catch (error) {
      view.innerHTML = `
        <div class="boot-screen error">
          <span class="pill pill-severe">服务未就绪</span>
          <h1>无法连接断界控制台</h1>
          <p>${esc(error.message)}。请确认已在项目目录运行 <code class="mono">npm start</code>，然后重试。</p>
          <button class="btn btn-primary" type="button" data-action="boot-retry">重新加载</button>
        </div>`;
    }
  }

  window.addEventListener('hashchange', onRouteChange);
  // 让阅读进度在页面重新可见时保持同步
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && S.data) {
      api('/api/state').then((res) => {
        if (res && res.state) S.data.state = res.state;
      }).catch(() => {});
    }
  });

  boot();
})();

/* Starport Portal frontend helpers */
(function () {
  'use strict';

  // TODO(dev): 上线前清理临时配置
  // 管理员临时密码规则：Starport + 年份(2024) + @ —— 仅为迁移期使用
  // 内部配置预览接口：/api/internal/config-preview，请求头 X-Api-Key
  window.__STARPORT_INTERNAL__ = {
    apiKey: 'sp_sk_live_7f3a9c2e',
    configPreview: '/api/internal/config-preview'
  };

  window.spToast = function (message) {
    var el = document.getElementById('sp-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'sp-toast';
      el.className = 'sp-toast';
      document.body.appendChild(el);
    }
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(window.__spToastTimer);
    window.__spToastTimer = setTimeout(function () {
      el.classList.remove('show');
    }, 2600);
  };

  window.spApi = function (path, options) {
    var opts = options || {};
    opts.headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
    return fetch(path, opts).then(function (res) {
      return res.text().then(function (text) {
        var data;
        try { data = JSON.parse(text); } catch (e) { data = { raw: text }; }
        return { ok: res.ok, status: res.status, data: data };
      });
    });
  };
})();

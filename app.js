/* 移动端 H5 公共层：状态、请求、格式化、路由、弹层。 */
(function () {
  'use strict';

  var MP = window.MP = window.MP || {};

  /* ---------------- 接口地址 ----------------
     Railway 同源部署时留空；GitHub Pages 静态托管时指向 Railway 域名。 */
  var API_BASE = String(window.__API_BASE__ || '').replace(/\/+$/, '');
  MP.API_BASE = API_BASE;
  MP.isStaticHosted = !!API_BASE;

  function apiUrl(path) {
    if (/^https?:\/\//i.test(path)) return path;
    return API_BASE + path;
  }
  MP.apiUrl = apiUrl;

  /* ---------------- 常量 ---------------- */
  var ROLE_LABEL = { ADMIN: '管理员', QUALITY: '质量负责人', INSPECTOR: '检定员', VIEWER: '只读用户' };
  var WRITE_ROLES = ['ADMIN', 'QUALITY', 'INSPECTOR'];
  var MANAGE_ROLES = ['ADMIN', 'QUALITY'];
  var STOCK_STATUS = {
    valid: { text: '有效', tone: 'ok' },
    expiring: { text: '临期', tone: 'warn' },
    no_stock: { text: '无库存', tone: 'gray' },
    all_expired: { text: '全部过期', tone: 'danger' }
  };
  var VALIDITY = {
    valid: { text: '有效', tone: 'ok' },
    expiring: { text: '临期', tone: 'warn' },
    expired: { text: '已过期', tone: 'danger' },
    scrapped: { text: '已报废', tone: 'gray' },
    disabled: { text: '已停用', tone: 'gray' },
    unknown: { text: '未知', tone: 'gray' }
  };
  var SPACE = {
    unopened: { text: '未开封', tone: 'blue' },
    opened: { text: '已开封', tone: 'purple' },
    mixed: { text: '混合', tone: 'purple' },
    empty: { text: '无库存', tone: 'gray' }
  };
  var ALERT_TYPE = {
    EXPIRED: '已过期', EXPIRING: '临期', LOW_STOCK: '低库存',
    EQUIPMENT_EXPIRED: '设备过期', EQUIPMENT_EXPIRING: '设备临期'
  };
  var EQUIP_STATUS = {
    valid: { text: '有效', tone: 'ok' },
    expiring: { text: '临期', tone: 'warn' },
    expired: { text: '已过期', tone: 'danger' },
    no_cert: { text: '无证书', tone: 'gray' }
  };

  MP.ROLE_LABEL = ROLE_LABEL;
  MP.STOCK_STATUS = STOCK_STATUS;
  MP.VALIDITY = VALIDITY;
  MP.SPACE = SPACE;
  MP.ALERT_TYPE = ALERT_TYPE;
  MP.EQUIP_STATUS = EQUIP_STATUS;

  MP.routes = {};
  MP.actions = {};
  MP.pages = {};

  /* ---------------- 状态 ---------------- */
  function readJSON(key) {
    try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; }
  }

  MP.state = {
    user: readJSON('mp_user'),
    token: localStorage.getItem('mp_token') || '',
    route: null
  };
  MP.filters = {
    stdQ: '',
    stdStatus: 'ALL',
    stdSpace: 'ALL',
    alertTab: 'ALL'
  };
  MP.data = {};

  MP.role = function () { return (MP.state.user && MP.state.user.role) || ''; };
  MP.canWrite = function () { return WRITE_ROLES.indexOf(MP.role()) >= 0; };
  MP.canManage = function () { return MANAGE_ROLES.indexOf(MP.role()) >= 0; };
  MP.roleLabel = function (r) { return ROLE_LABEL[r] || r || '用户'; };

  MP.setUser = function (u) {
    MP.state.user = u || null;
    MP.state.token = (u && u.token) || '';
    if (u) {
      localStorage.setItem('mp_user', JSON.stringify(u));
      if (u.token) localStorage.setItem('mp_token', u.token);
    }
  };
  MP.clearUser = function () {
    MP.state.user = null;
    MP.state.token = '';
    localStorage.removeItem('mp_user');
    localStorage.removeItem('mp_token');
  };

  /* ---------------- 格式化 ---------------- */
  MP.esc = function (v) {
    return String(v === null || v === undefined ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  MP.fmtQty = function (v) {
    if (v === null || v === undefined || v === '') return '0';
    var n = Number(v);
    if (isNaN(n)) return String(v);
    if (Math.abs(n - Math.round(n)) < 1e-9) return String(Math.round(n));
    return String(Math.round(n * 1000) / 1000);
  };

  MP.fmtTime = function (s) {
    if (!s) return '—';
    var m = /(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(String(s));
    return m ? m[2] + '-' + m[3] + ' ' + m[4] + ':' + m[5] : String(s);
  };

  MP.fmtDate = function (s) { return s ? String(s).slice(0, 10) : '—'; };

  MP.daysText = function (days) {
    if (days === null || days === undefined || days === '') return '';
    if (days < 0) return '已过期 ' + Math.abs(days) + ' 天';
    if (days === 0) return '今天到期';
    return '剩余 ' + days + ' 天';
  };

  MP.today = function () {
    var d = new Date();
    var m = ('0' + (d.getMonth() + 1)).slice(-2);
    var day = ('0' + d.getDate()).slice(-2);
    return d.getFullYear() + '-' + m + '-' + day;
  };

  MP.badge = function (text, tone) {
    return '<span class="badge ' + (tone || 'gray') + '">' + MP.esc(text) + '</span>';
  };
  MP.stockBadge = function (status) {
    var s = STOCK_STATUS[status] || { text: status || '—', tone: 'gray' };
    return MP.badge(s.text, s.tone);
  };
  MP.validityBadge = function (v) {
    var s = VALIDITY[v] || { text: v || '—', tone: 'gray' };
    return MP.badge(s.text, s.tone);
  };
  MP.spaceBadge = function (v) {
    var s = SPACE[v] || { text: v || '—', tone: 'gray' };
    return MP.badge(s.text, s.tone);
  };
  MP.alertType = function (t) { return ALERT_TYPE[t] || t || '预警'; };
  MP.pct = function (v, max) {
    var n = Number(v) || 0, m = Number(max) || 0;
    if (m <= 0) return 0;
    return Math.max(0, Math.min(100, Math.round(n / m * 1000) / 10));
  };

  /* ---------------- 提示与弹层 ---------------- */
  var toastTimer = null;
  MP.toast = function (msg) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.style.display = 'block';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.style.display = 'none'; }, 2200);
  };

  function overlay() { return document.getElementById('overlay'); }

  MP.modal = function (opts) {
    return new Promise(function (resolve) {
      var el = overlay();
      if (!el) { resolve(null); return; }
      var body = opts.body ? '<div class="modal-body">' + MP.esc(opts.body) + '</div>' : '';
      var input = opts.input === false ? '' :
        '<input class="input" id="modal-input" placeholder="' + MP.esc(opts.placeholder || '') +
        '" value="' + MP.esc(opts.value || '') + '">';
      el.innerHTML = '<div class="modal" role="dialog">' +
        '<div class="modal-title">' + MP.esc(opts.title || '提示') + '</div>' + body + input +
        '<div class="modal-actions">' +
        '<button class="btn ghost" type="button" data-modal="cancel">取消</button>' +
        '<button class="btn ' + (opts.danger ? 'danger' : 'primary') + '" type="button" data-modal="ok">' +
        MP.esc(opts.confirmText || '确认') + '</button></div></div>';
      el.style.display = 'flex';
      var field = el.querySelector('#modal-input');
      function close(val) {
        el.style.display = 'none';
        el.innerHTML = '';
        el.onclick = null;
        resolve(val);
      }
      el.querySelector('[data-modal="cancel"]').onclick = function () { close(null); };
      el.querySelector('[data-modal="ok"]').onclick = function () {
        close(opts.input === false ? true : (field ? field.value : ''));
      };
      el.onclick = function (e) { if (e.target === el) close(null); };
      if (field) setTimeout(function () { field.focus(); }, 40);
    });
  };

  MP.askText = function (opts) {
    opts = opts || {};
    opts.input = true;
    return MP.modal(opts);
  };
  MP.confirmBox = function (opts) {
    opts = opts || {};
    opts.input = false;
    return MP.modal(opts).then(function (v) { return !!v; });
  };

  /* ---------------- 请求 ---------------- */
  MP.api = async function (path, opts) {
    opts = opts || {};
    var headers = { 'Content-Type': 'application/json' };
    if (opts.headers) {
      Object.keys(opts.headers).forEach(function (k) { headers[k] = opts.headers[k]; });
    }
    if (opts.auth !== false && MP.state.token) headers['X-Auth-Token'] = MP.state.token;
    var init = {
      method: opts.method || 'GET',
      headers: headers,
      credentials: API_BASE ? 'omit' : 'same-origin'
    };
    if (opts.body !== undefined) init.body = JSON.stringify(opts.body);
    var res;
    try {
      res = await fetch(apiUrl(path), init);
    } catch (e) {
      throw new Error('网络连接失败，请确认服务已启动');
    }
    var data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    if (res.status === 401 && opts.auth !== false) {
      MP.clearUser();
      location.hash = '#/login';
      throw new Error('登录已过期，请重新登录');
    }
    if (!res.ok || !data || data.ok !== true) {
      var err = new Error((data && (data.error || data.message)) || ('请求失败（' + res.status + '）'));
      err.code = data && data.code;
      err.status = res.status;
      err.payload = data;
      throw err;
    }
    return data.data;
  };

  MP.login = async function (username, password) {
    var u = await MP.api('/api/login', { method: 'POST', auth: false, body: { username: username, password: password } });
    MP.setUser(u);
    return u;
  };

  MP.logout = async function () {
    try { await MP.api('/api/logout', { method: 'POST' }); } catch (e) { /* ignore */ }
    MP.clearUser();
    location.hash = '#/login';
  };

  MP.readFileBase64 = function (file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () {
        var result = String(reader.result || '');
        var idx = result.indexOf(',');
        resolve(idx >= 0 ? result.slice(idx + 1) : result);
      };
      reader.onerror = function () { reject(new Error('读取文件失败')); };
      reader.readAsDataURL(file);
    });
  };

  MP.openFile = function (path) {
    if (!path) { MP.toast('暂无文件'); return; }
    if (!API_BASE) {
      window.open(path, '_blank');
      return;
    }
    fetch(apiUrl(path), { headers: MP.state.token ? { 'X-Auth-Token': MP.state.token } : {} })
      .then(function (res) {
        if (!res.ok) throw new Error('open failed');
        return res.blob();
      })
      .then(function (blob) { window.open(URL.createObjectURL(blob), '_blank'); })
      .catch(function () { MP.toast('文件打开失败，请重新登录后再试'); });
  };

  /* ---------------- 页面骨架 ---------------- */
  MP.loadingBlock = function (text) {
    return '<div class="loading"><span class="spinner"></span>' + MP.esc(text || '加载中…') + '</div>';
  };
  MP.errorBlock = function (msg) {
    return '<div class="card"><div class="empty"><span class="empty-icon">⚠</span>' + MP.esc(msg || '加载失败') +
      '</div><button class="btn ghost block" data-act="reload">重新加载</button></div>';
  };
  MP.emptyBlock = function (text, icon) {
    return '<div class="empty"><span class="empty-icon">' + (icon || '∅') + '</span>' + MP.esc(text) + '</div>';
  };

  function tabbar(active) {
    var tabs = [
      { k: 'dashboard', icon: '⌂', text: '工作台' },
      { k: 'inbound', icon: '⇪', text: '入库' },
      { k: 'issue', icon: '⇥', text: '出库' },
      { k: 'alerts', icon: '⚠', text: '预警' },
      { k: 'profile', icon: '☰', text: '我的' }
    ];
    return '<nav class="tabbar">' + tabs.map(function (t) {
      return '<div class="tab ' + (active === t.k ? 'active' : '') + '" data-nav="#/' + t.k + '">' +
        '<span class="tab-icon">' + t.icon + '</span><span class="tab-text">' + t.text + '</span>' +
        '<span class="tab-dot"></span></div>';
    }).join('') + '</nav>';
  }

  MP.shellTab = function (active, content) {
    return '<div class="page has-tab">' + content + '</div>' + tabbar(active);
  };

  MP.shellBack = function (title, content, extra) {
    return '<div class="topbar"><div class="back" data-act="back">‹</div>' +
      '<div class="bar-title">' + MP.esc(title) + '</div>' +
      '<div class="bar-extra">' + (extra || '') + '</div></div>' +
      '<div class="page">' + content + '</div>';
  };

  /* ---------------- 分页 ---------------- */
  MP.ui = MP.ui || {};
  MP.pagers = MP.pagers || {};
  MP.pageSlice = function (items, page, per) {
    per = per || 10;
    items = items || [];
    var pages = Math.max(1, Math.ceil(items.length / per));
    var p = Math.min(Math.max(1, Number(page) || 1), pages);
    return {
      items: items.slice((p - 1) * per, p * per),
      page: p, pages: pages, total: items.length, per: per
    };
  };
  MP.pager = function (key, page, total, per) {
    per = per || 10;
    if (total <= per) return '';
    var pages = Math.max(1, Math.ceil(total / per));
    var p = Math.min(Math.max(1, Number(page) || 1), pages);
    return '<div class="pager">' +
      '<span class="pager-btn' + (p <= 1 ? ' disabled' : '') +
      '" data-act="pager" data-key="' + key + '" data-page="' + (p - 1) + '">上一页</span>' +
      '<span class="pager-info">' + p + ' / ' + pages + ' 页 · 共 ' + total + ' 条</span>' +
      '<span class="pager-btn' + (p >= pages ? ' disabled' : '') +
      '" data-act="pager" data-key="' + key + '" data-page="' + (p + 1) + '">下一页</span>' +
      '</div>';
  };
  MP.actions.pager = function (el) {
    var key = el.getAttribute('data-key');
    var page = Number(el.getAttribute('data-page')) || 1;
    if (MP.ui[key] === page) return;
    MP.ui[key] = page;
    var fn = MP.pagers[key];
    if (fn) fn();
  };

  MP.mapWebPath = function (url) {
    if (!url) return '';
    var parts = String(url).split('?');
    var path = parts[0];
    var qs = parts[1] ? '?' + parts[1] : '';
    if (path === '/' || path === '') return '#/dashboard';
    var seg = path.split('/').filter(Boolean);
    if (!seg.length) return '#/dashboard';
    var first = seg[0];
    if (first === 'standards' && seg[1]) return '#/standard/' + seg[1] + qs;
    if (first === 'standards') return '#/standards' + qs;
    if (first === 'tasks' && seg[1]) return '#/task/' + seg[1] + qs;
    if (['tasks', 'issue', 'alerts', 'stats', 'system', 'inbound', 'returns', 'search'].indexOf(first) >= 0) {
      return '#/' + first + qs;
    }
    return '';
  };

  /* ---------------- 路由 ---------------- */
  function parseRoute() {
    var raw = location.hash.replace(/^#/, '');
    if (!raw) raw = MP.state.user ? '/dashboard' : '/login';
    var split = raw.split('?');
    var segments = split[0].split('/').filter(Boolean);
    var query = {};
    if (split[1]) {
      split[1].split('&').forEach(function (pair) {
        if (!pair) return;
        var kv = pair.split('=');
        query[decodeURIComponent(kv[0])] = decodeURIComponent(kv[1] || '');
      });
    }
    return {
      name: segments[0] || 'dashboard',
      params: segments.slice(1),
      query: query,
      path: split[0]
    };
  }

  MP.render = function () {
    var route = parseRoute();
    if (!MP.state.user && route.name !== 'login') {
      location.replace('#/login');
      return;
    }
    if (MP.state.user && route.name === 'login') {
      location.replace('#/dashboard');
      return;
    }
    var def = MP.routes[route.name] || MP.routes.dashboard;
    if (!def) return;
    MP.state.route = route;
    var appEl = document.getElementById('app');
    appEl.innerHTML = def.render(route);
    if (def.mount) def.mount(route);
    window.scrollTo(0, 0);
  };

  function onClick(e) {
    var actEl = e.target.closest('[data-act]');
    if (actEl) {
      var act = actEl.getAttribute('data-act');
      var fn = MP.actions[act];
      if (fn) { fn(actEl, e); return; }
      if (act === 'back') {
        if (history.length > 1) history.back();
        else location.hash = '#/dashboard';
        return;
      }
      if (act === 'reload') { MP.render(); return; }
    }
    var navEl = e.target.closest('[data-nav]');
    if (navEl) {
      e.preventDefault();
      location.hash = navEl.getAttribute('data-nav');
    }
  }

  MP.boot = function () {
    window.addEventListener('hashchange', MP.render);
    document.getElementById('app').addEventListener('click', onClick);
    MP.render();
  };
})();

/* 移动端 H5 页面：登录、工作台、档案、档案详情、预警、我的。 */
(function () {
  'use strict';
  var MP = window.MP;

  /* ---------------- 登录 ---------------- */
  MP.routes.login = {
    render: function () {
      var entry = window.__MOBILE_ENTRY__ || '';
      return '<div class="login">' +
        '<div class="orb o1"></div><div class="orb o2"></div>' +
        '<div class="login-head">' +
        '<div class="eyebrow">STANDARD MATERIAL · CONSOLE</div>' +
        '<div class="login-title">标准物质<span class="accent">智慧</span>管理平台</div>' +
        '<div class="login-sub">证书 · 批次 · 效期 · 领用 · 预警 一站式闭环</div>' +
        '</div>' +
        '<form class="card login-card" id="login-form">' +
        '<div class="field"><label class="label">账号</label>' +
        '<input class="input" name="username" autocomplete="username" placeholder="请输入账号，如 wang"></div>' +
        '<div class="field"><label class="label">密码</label>' +
        '<input class="input" name="password" type="password" autocomplete="current-password" placeholder="请输入密码"></div>' +
        '<div class="form-error" id="login-error"></div>' +
        '<button class="btn primary block login-btn" type="submit" id="login-btn">进入系统</button>' +
        '<div class="login-status" id="login-status">后端 检测中…</div>' +
        '<div class="demo-title">演示账号 · 密码均为 123456</div>' +
        '<div class="demo-chips">' +
        '<div class="chip" data-act="fill" data-u="admin">admin · 管理员</div>' +
        '<div class="chip" data-act="fill" data-u="wang">wang · 检定员</div>' +
        '<div class="chip" data-act="fill" data-u="quality">quality · 质量负责人</div>' +
        '<div class="chip" data-act="fill" data-u="viewer">viewer · 只读</div>' +
        '</div></form>' +
        '<div class="login-foot">移动端演示版 · 与 Web 端共用同一后端<br>' + MP.esc(entry) + '</div>' +
        '</div>';
    },
    mount: function () {
      var form = document.getElementById('login-form');
      var statusEl = document.getElementById('login-status');
      var errEl = document.getElementById('login-error');
      var btn = document.getElementById('login-btn');
      MP.api('/api/ping', { auth: false }).then(function () {
        statusEl.textContent = '后端 已连接 · 演示环境';
        statusEl.className = 'login-status good';
      }).catch(function () {
        statusEl.textContent = '后端 未连接，请检查服务状态';
        statusEl.className = 'login-status bad';
      });
      form.addEventListener('submit', async function (e) {
        e.preventDefault();
        var username = form.username.value.trim();
        var password = form.password.value;
        errEl.textContent = '';
        if (!username || !password) { errEl.textContent = '请输入账号和密码'; return; }
        btn.disabled = true;
        btn.textContent = '登录中…';
        try {
          await MP.login(username, password);
          location.hash = '#/dashboard';
        } catch (err) {
          errEl.textContent = err.message || '登录失败';
          btn.disabled = false;
          btn.textContent = '进入系统';
        }
      });
    }
  };

  MP.actions.fill = function (el) {
    var form = document.getElementById('login-form');
    if (!form) return;
    form.username.value = el.getAttribute('data-u') || '';
    form.password.value = '123456';
    document.getElementById('login-error').textContent = '';
  };

  /* ---------------- 工作台 ---------------- */
  function kpi(label, value, unit, nav) {
    return '<div class="kpi" data-nav="' + nav + '">' +
      '<div class="kpi-label">' + label + '</div>' +
      '<div class="kpi-val">' + MP.esc(value === undefined ? 0 : value) +
      '<span class="unit">' + unit + '</span></div></div>';
  }

  MP.routes.dashboard = {
    render: function () {
      var u = MP.state.user || {};
      var h = new Date().getHours();
      var greeting = h < 12 ? '上午好' : h < 18 ? '下午好' : '晚上好';
      var d = new Date();
      var today = d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日';
      return MP.shellTab('dashboard',
        '<div class="hero">' +
        '<div class="eyebrow">WORKBENCH · 实时概览</div>' +
        '<div class="hero-title">' + greeting + '，' + MP.esc(u.display_name || u.username) + '</div>' +
        '<div class="hero-sub">' + today + ' · 证书—批次—领用闭环管理</div>' +
        '<div class="search-entry" data-nav="#/search"><span>⌕</span><span>搜索标准物质 / 批次 / 任务 / 设备</span></div>' +
        '</div>' +
        '<div id="dash-body">' + MP.loadingBlock('数据加载中…') + '</div>');
    },
    mount: function () {
      var body = document.getElementById('dash-body');
      MP.api('/api/dashboard').then(function (d) {
        body.innerHTML = dashBody(d);
      }).catch(function (err) {
        body.innerHTML = MP.errorBlock(err.message);
      });
    }
  };

  function dashBody(d) {
    var c = d.counts || {};
    var quick = [];
    if (MP.canWrite()) {
      quick.push({ nav: '#/inbound', ic: '⇪', tone: 'blue', tx: '证书入库' });
      quick.push({ nav: '#/issue', ic: '⛃', tone: 'purple', tx: '任务出库' });
      quick.push({ nav: '#/returns', ic: '↩', tone: 'cyan', tx: '已开封回库' });
    }
    if (!MP.isStaticHosted) {
      quick.push({ nav: '#/assistant', ic: '✦', tone: 'pink', tx: 'AI 助手' });
    }
    quick.push({ nav: '#/stats', ic: '◫', tone: 'blue', tx: '统计分析' });
    quick.push({ nav: '#/tasks', ic: '≡', tone: 'purple', tx: '任务记录' });
    quick.push({ nav: '#/standards', ic: '⬡', tone: 'cyan', tx: '档案管理' });
    quick.push({ nav: '#/alerts', ic: '⚠', tone: 'pink', tx: '预警中心' });

    return '<div class="card mt"><div class="section-title">快捷操作</div><div class="quick-grid">' +
      quick.map(function (q) {
        return '<div class="quick" data-nav="' + q.nav + '">' +
          '<div class="quick-ic ' + q.tone + '">' + q.ic + '</div>' +
          '<div class="quick-tx">' + q.tx + '</div></div>';
      }).join('') + '</div></div>' +
      '<div class="kpi-grid mt">' +
      kpi('已过期批次', c.expired, '条', '#/alerts?type=EXPIRED') +
      kpi('临期批次', c.expiring, '条', '#/alerts?type=EXPIRING') +
      kpi('低库存标准物质', c.low_stock, '条', '#/alerts?type=LOW_STOCK') +
      kpi('设备证书预警', c.equipment, '条', '#/alerts?type=EQUIPMENT') +
      '</div>' +
      '<div class="card mt"><div class="summary-row">' +
      '<div class="summary-item"><div class="summary-num num">' + MP.esc(d.standards_total || 0) + '</div><div class="sub">标准物质种数</div></div>' +
      '<div class="summary-divider"></div>' +
      '<div class="summary-item"><div class="summary-num num">' + MP.fmtQty(d.available_total) + '</div><div class="sub">可用库存合计</div></div>' +
      '<div class="summary-divider"></div>' +
      '<div class="summary-item"><div class="summary-num num">' + MP.esc(c.total || 0) + '</div><div class="sub">待处理预警</div></div>' +
      '</div></div>' +
      (MP.canManage() && Number(d.urge_notice_total || 0) > 0
        ? '<div class="card mt" data-nav="#/restock"><div class="row between"><div class="grow">' +
          '<div class="section-title">催补货通知</div>' +
          '<div class="sub">' + (d.urge_notices || []).slice(0, 3).map(function (g) {
            return MP.esc(g.code) + ' ×' + g.count + '人';
          }).join(' · ') + '</div></div>' +
          '<span class="badge danger">×' + d.urge_notice_total + '</span></div>' +
          '<div class="sub" style="margin-top:8px">点击查看并按物质标记处理</div></div>'
        : '');
  }

  /* ---------------- 标准物质档案 ---------------- */
  MP.routes.standards = {
    render: function () {
      var f = MP.filters;
      function chip(group, k, text) {
        var on = (group === 'status' ? f.stdStatus : f.stdSpace) === k;
        return '<div class="chip ' + (on ? 'on' : '') + '" data-act="std-chip" data-group="' + group +
          '" data-k="' + k + '">' + text + '</div>';
      }
      return MP.shellBack('档案管理',
        '<div class="hero">' +
        '<div class="eyebrow">ARCHIVE · 标准物质档案</div>' +
        '<div class="hero-title">标准物质<span class="accent">档案</span></div>' +
        '<div class="hero-sub">按标准物质查看批次、有效期、库存与证书</div>' +
        '</div>' +
        '<div class="search-box"><span class="search-ic">⌕</span>' +
        '<input id="std-q" placeholder="搜索编号 / 名称 / 类别" value="' + MP.esc(f.stdQ) + '"></div>' +
        '<div class="chips">' +
        chip('status', 'ALL', '全部') + chip('status', 'valid', '有效') +
        chip('status', 'expiring', '临期') + chip('status', 'low_stock', '低库存') +
        chip('status', 'no_stock', '无库存') + chip('status', 'all_expired', '全部过期') +
        '<span style="width:1px;background:rgba(255,255,255,.12);flex:0 0 auto;margin:3px 2px"></span>' +
        chip('space', 'ALL', '全部空间') + chip('space', 'UNOPENED', '未开封') + chip('space', 'OPENED', '已开封') +
        '</div>' +
        '<div id="std-list">' + MP.loadingBlock() + '</div>');
    },
    mount: function () {
      MP.ui.std = 1;
      MP.pagers.std = renderStdList;
      var input = document.getElementById('std-q');
      input.addEventListener('input', function () {
        MP.filters.stdQ = this.value;
        MP.ui.std = 1;
        renderStdList();
      });
      var list = document.getElementById('std-list');
      MP.api('/api/standards').then(function (d) {
        MP.data.standards = d.items || [];
        renderStdList();
      }).catch(function (err) {
        list.innerHTML = MP.errorBlock(err.message);
      });
    }
  };

  function stdFiltered() {
    var f = MP.filters;
    var q = (f.stdQ || '').trim().toLowerCase();
    return (MP.data.standards || []).filter(function (x) {
      if (q && (x.code + ' ' + x.name + ' ' + (x.category || '')).toLowerCase().indexOf(q) < 0) return false;
      if (f.stdStatus === 'low_stock') {
        if (!x.low_stock) return false;
      } else if (f.stdStatus !== 'ALL' && x.stock_status !== f.stdStatus) {
        return false;
      }
      if (f.stdSpace === 'UNOPENED' && !(Number(x.unopened_qty) > 0)) return false;
      if (f.stdSpace === 'OPENED' && !(Number(x.opened_qty) > 0)) return false;
      return true;
    });
  }

  function renderStdList() {
    var list = document.getElementById('std-list');
    if (!list) return;
    var items = stdFiltered();
    if (!items.length) {
      list.innerHTML = '<div class="card">' + MP.emptyBlock('没有匹配的标准物质') + '</div>';
      return;
    }
    var pg = MP.pageSlice(items, MP.ui.std, 10);
    list.innerHTML = '<div class="count-tip">共 ' + items.length + ' 种 · 第 ' + pg.page + ' / ' +
      pg.pages + ' 页</div>' + pg.items.map(function (x) {
      var sb = MP.STOCK_STATUS[x.stock_status] || { text: x.stock_status || '—', tone: 'gray' };
      var nearest = x.nearest_expiry
        ? '<div class="foot-line"><span class="sub">最近到期 ' + MP.esc(x.nearest_expiry) +
          ' · 批次 ' + MP.esc(x.nearest_batch_no || '') + '</span>' +
          '<span class="foot-days">' + MP.daysText(x.nearest_days_left) + '</span></div>'
        : '<div class="sub">暂无可用批次</div>';
      return '<div class="std-card" data-nav="#/standard/' + x.id + '">' +
        '<div class="row between"><div class="grow">' +
        '<div class="std-code num">' + MP.esc(x.code) + '</div>' +
        '<div class="std-name ellipsis">' + MP.esc(x.name) + '</div></div>' +
        '<div class="col" style="align-items:flex-end">' + MP.badge(sb.text, sb.tone) +
        (x.low_stock ? '<span class="badge warn" style="margin-top:6px">低库存</span>' : '') +
        '</div></div>' +
        '<div class="std-metrics">' +
        '<div class="metric"><div class="metric-val num">' + MP.fmtQty(x.available_qty) +
        '<span class="metric-unit">' + MP.esc(x.unit) + '</span></div><div class="metric-label">可用库存</div></div>' +
        '<div class="metric"><div class="metric-val num">' + MP.fmtQty(x.min_stock) + '</div><div class="metric-label">安全库存</div></div>' +
        '<div class="metric"><div class="metric-val num">' + MP.esc(x.batch_count || 0) + '</div><div class="metric-label">批次数</div></div>' +
        '</div>' +
        '<div class="std-foot">' + nearest + '<div class="space-row">' +
        (Number(x.unopened_qty) > 0 ? MP.badge('未开封 ' + MP.fmtQty(x.unopened_qty) + x.unit, 'blue') : '') +
        (Number(x.opened_qty) > 0 ? MP.badge('已开封 ' + MP.fmtQty(x.opened_qty) + x.unit, 'purple') : '') +
        (Number(x.expired_stock_qty) > 0 ? MP.badge('过期 ' + MP.fmtQty(x.expired_stock_qty) + x.unit, 'danger') : '') +
        (!(Number(x.unopened_qty) > 0) && !(Number(x.opened_qty) > 0) ? MP.badge('无库存', 'gray') : '') +
        '</div></div></div>';
    }).join('') + MP.pager('std', pg.page, items.length, 10);
  }

  MP.actions['std-chip'] = function (el) {
    var group = el.getAttribute('data-group');
    var k = el.getAttribute('data-k');
    if (group === 'status') MP.filters.stdStatus = k; else MP.filters.stdSpace = k;
    MP.render();
  };

  /* ---------------- 档案详情 ---------------- */
  MP.routes.standard = {
    render: function (route) {
      return MP.shellBack('标准物质详情', '<div id="detail-body">' + MP.loadingBlock() + '</div>');
    },
    mount: function (route) {
      var id = route.params[0];
      var body = document.getElementById('detail-body');
      MP.api('/api/standards/' + encodeURIComponent(id)).then(function (d) {
        var s = d.standard || {};
        var titleEl = document.querySelector('.bar-title');
        if (titleEl) titleEl.textContent = s.name || '标准物质详情';
        body.innerHTML = standardBody(d);
      }).catch(function (err) {
        body.innerHTML = MP.errorBlock(err.message);
      });
    }
  };

  function standardBody(d) {
    var s = d.standard || {};
    var sb = MP.STOCK_STATUS[s.stock_status] || { text: s.stock_status || '—', tone: 'gray' };
    var batches = (d.batches || []).map(function (b) {
      var vb = MP.VALIDITY[b.validity] || { text: b.validity || '—', tone: 'gray' };
      var canScrap = MP.canManage() && (b.validity === 'expired' || b.validity === 'expiring') && Number(b.current_qty) > 0;
      return '<div class="task-line" style="align-items:flex-start"><div class="grow">' +
        '<div class="row between"><span class="mono" style="font-size:13px">' + MP.esc(b.batch_no) + '</span>' +
        MP.badge(vb.text, vb.tone) + '</div>' +
        '<div class="sub">有效期 ' + MP.esc(b.valid_until || '—') + ' · ' + MP.daysText(b.days_left) + '</div>' +
        '<div class="sub">当前 ' + MP.fmtQty(b.current_qty) + MP.esc(b.unit) +
        ' · 未开封 ' + MP.fmtQty(b.unopened_qty) + ' · 已开封 ' + MP.fmtQty(b.opened_qty) + '</div>' +
        '<div class="sub">位置 ' + MP.esc(b.location || '—') + ' · 入库 ' + MP.esc(b.inbound_date || '—') + '</div>' +
        '<div class="row gap-sm" style="margin-top:7px">' +
        (Number(b.return_capacity) > 0
          ? '<span class="btn sm ghost" data-nav="#/returns?batchId=' + b.id + '">回库</span>' : '') +
        (canScrap
          ? '<span class="btn sm danger" data-act="scrap" data-id="' + b.id + '" data-no="' + MP.esc(b.batch_no) + '">报废</span>' : '') +
        '</div></div></div>';
    }).join('');

    var issues = (d.issues || []).map(function (x) {
      return '<div class="task-line"><div class="grow">' +
        '<div class="row between"><span class="strong">' + MP.fmtQty(x.qty) + ' ' + MP.esc(x.unit) + '</span>' +
        '<span class="sub num">' + MP.fmtTime(x.issue_date) + '</span></div>' +
        '<div class="sub">批次 ' + MP.esc(x.batch_no) + ' · ' + MP.esc(x.project_name || '') + '</div>' +
        '<div class="sub">任务 ' + MP.esc(x.task_no) + ' · ' + MP.esc(x.operator_name || '—') + '</div>' +
        '</div></div>';
    }).join('');

    var certs = (d.certificates || []).map(function (c) {
      var url = c.file_url || (c.file_path ? '/uploads/' + String(c.file_path).replace(/\\/g, '/') : '');
      return '<div class="task-line"><div class="grow">' +
        '<div class="row between"><span class="strong">' + MP.esc(c.batch_no || '—') + '</span>' +
        '<span class="sub">' + MP.esc(c.version || '') + '</span></div>' +
        '<div class="sub">定值 ' + MP.esc(c.certify_date || '—') + ' · 有效期 ' + MP.esc(c.valid_until || '—') + '</div>' +
        '<div class="sub">生产单位 ' + MP.esc(c.producer || '—') + '</div>' +
        '</div>' + (url ? '<span class="btn sm ghost" data-act="open-file" data-url="' + MP.esc(url) + '">查看</span>' : '') + '</div>';
    }).join('');

    var alerts = (d.alerts || []).map(function (a) {
      return '<div class="alert-item"><div class="alert-dot ' + (a.level === 'RED' ? 'danger' : 'warn') + '"></div>' +
        '<div class="grow"><div class="alert-msg">' + MP.esc(a.message) + '</div>' +
        '<div class="sub">' + MP.esc(a.type_label || MP.alertType(a.type)) + ' · ' + MP.fmtTime(a.created_at) + '</div>' +
        '</div></div>';
    }).join('');

    return '<div class="card">' +
      '<div class="row between"><div class="grow">' +
      '<div class="std-code num">' + MP.esc(s.code) + '</div>' +
      '<div class="hero-title" style="font-size:21px">' + MP.esc(s.name) + '</div>' +
      '<div class="sub">' + MP.esc(s.spec || '—') + ' · ' + MP.esc(s.category || '—') +
      ' · 储存 ' + MP.esc(s.storage_condition || '—') + '</div></div>' +
      '<div class="col" style="align-items:flex-end">' + MP.badge(sb.text, sb.tone) +
      (s.low_stock ? '<span class="badge warn" style="margin-top:6px">低库存</span>' : '') + '</div></div>' +
      '<div class="std-metrics">' +
      '<div class="metric"><div class="metric-val num">' + MP.fmtQty(s.available_qty) +
      '<span class="metric-unit">' + MP.esc(s.unit) + '</span></div><div class="metric-label">可用库存</div></div>' +
      '<div class="metric"><div class="metric-val num">' + MP.fmtQty(s.expired_stock_qty) + '</div><div class="metric-label">过期库存</div></div>' +
      '<div class="metric"><div class="metric-val num">' + MP.fmtQty(s.min_stock) + '</div><div class="metric-label">安全库存</div></div>' +
      '</div>' +
      (s.nearest_expiry ? '<div class="foot-line"><span class="sub">最近到期 ' + MP.esc(s.nearest_expiry) +
        ' · 批次 ' + MP.esc(s.nearest_batch_no || '') + '</span><span class="foot-days">' +
        MP.daysText(s.nearest_days_left) + '</span></div>' : '') +
      ((d.can_urge && Number(s.available_qty) <= 0)
        ? (d.urged
          ? '<div class="row" style="margin-top:10px"><span class="badge warn">已上报催补货</span></div>'
          : '<div class="row" style="margin-top:10px"><span class="btn sm primary" data-act="urge" data-id="' +
            s.id + '">上报催补货</span></div>')
        : '') +
      '</div>' +
      '<div class="card mt"><div class="section-title">批次与效期</div>' +
      (batches || MP.emptyBlock('暂无批次', '⬡')) + '</div>' +
      (alerts ? '<div class="card mt"><div class="section-title">相关预警</div>' + alerts + '</div>' : '') +
      '<div class="card mt"><div class="section-title">领用记录</div>' +
      (issues || MP.emptyBlock('暂无领用记录', '≡')) + '</div>' +
      '<div class="card mt"><div class="section-title">证书档案</div>' +
      (certs || MP.emptyBlock('暂无证书', '▤')) + '</div>';
  }

  MP.actions['open-file'] = function (el) {
    MP.openFile(el.getAttribute('data-url'));
  };

  MP.actions.scrap = async function (el) {
    var id = el.getAttribute('data-id');
    var no = el.getAttribute('data-no') || '';
    var reason = await MP.askText({
      title: '报废批次',
      body: '批次 ' + no + '，报废后不可恢复。请填写报废原因：',
      value: '已过期',
      placeholder: '如：已过期、异常处置',
      confirmText: '确认报废',
      danger: true
    });
    if (reason === null) return;
    try {
      await MP.api('/api/batches/' + id + '/scrap', { method: 'POST', body: { reason: reason || '过期报废' } });
      MP.toast('已报废');
      MP.render();
    } catch (err) {
      MP.toast(err.message || '报废失败');
    }
  };

  /* ---------------- 预警中心 ---------------- */
  MP.routes.alerts = {
    render: function (route) {
      var tab = route.query.type || 'ALL';
      return MP.shellTab('alerts',
        '<div class="hero"><div class="row between"><div>' +
        '<div class="eyebrow">ALERT · 预警中心</div>' +
        '<div class="hero-title">预警<span class="accent">中心</span></div></div>' +
        (MP.canManage() ? '<div class="scan-btn" data-act="alert-scan">⟳ 扫描</div>' : '') +
        '</div><div class="hero-sub">过期 · 临期 · 低库存 · 设备证书预警</div></div>' +
        '<div id="alerts-body">' + MP.loadingBlock() + '</div>');
    },
    mount: function (route) {
      MP.ui.alerts = 1;
      var body = document.getElementById('alerts-body');
      var tab = route.query.type || 'ALL';
      MP.api('/api/alerts?type=' + encodeURIComponent(tab) + '&status=ACTIVE').then(function (d) {
        MP.data.alerts = { d: d, tab: tab };
        renderAlerts();
      }).catch(function (err) {
        body.innerHTML = MP.errorBlock(err.message);
      });
    }
  };

  function renderAlerts() {
    var body = document.getElementById('alerts-body');
    if (!body || !MP.data.alerts) return;
    body.innerHTML = alertsBody(MP.data.alerts.d, MP.data.alerts.tab);
  }
  MP.pagers.alerts = renderAlerts;

  function alertsBody(d, tab) {
    var c = d.counts || {};
    var tabs = [
      { k: 'ALL', t: '全部' }, { k: 'EXPIRED', t: '已过期' }, { k: 'EXPIRING', t: '临期' },
      { k: 'LOW_STOCK', t: '低库存' }, { k: 'EQUIPMENT', t: '设备' }
    ];
    var all = d.items || [];
    var pg = MP.pageSlice(all, MP.ui.alerts, 10);
    var items = pg.items.map(function (a) {
      var t = a.target || {};
      var line = '';
      if (a.target_type === 'BATCH') {
        line = '批次 ' + (t.batch_no || '') + ' · 有效期 ' + (t.valid_until || '') +
          ' · 库存 ' + MP.fmtQty(t.current_qty) + ' ' + (t.unit || '');
      } else if (a.target_type === 'STANDARD') {
        line = '可用 ' + MP.fmtQty(t.available_qty) + ' / 安全 ' + MP.fmtQty(t.min_stock) + ' ' + (t.unit || '');
      } else if (a.target_type === 'EQUIPMENT') {
        line = '证书号 ' + (t.cert_no || '—') + ' · 有效期 ' + (t.cert_valid_until || '—');
      }
      var canScrap = MP.canManage() && a.type === 'EXPIRED' && t.batch_id && Number(t.current_qty) > 0;
      var nav = t.standard_id ? ' data-nav="#/standard/' + t.standard_id + '"' : '';
      return '<div class="alert-card"' + nav + '>' +
        '<div class="alert-top">' + MP.badge(a.type_label || MP.alertType(a.type), a.level === 'RED' ? 'danger' : 'warn') +
        '<span class="sub num">' + MP.fmtTime(a.created_at) + '</span></div>' +
        '<div class="alert-msg">' + MP.esc(a.message) + '</div>' +
        (line ? '<div class="alert-target">' + MP.esc(line) + '</div>' : '') +
        (canScrap ? '<div class="alert-actions"><span class="btn sm danger" data-act="scrap" data-id="' +
          t.batch_id + '" data-no="' + MP.esc(t.batch_no || '') + '">报废该批次</span></div>' : '') +
        '</div>';
    }).join('');
    return '<div class="count-grid">' +
      '<div class="cnt" data-act="alert-tab" data-k="EXPIRED"><div class="cnt-n danger">' + (c.expired || 0) + '</div><div class="cnt-l">已过期</div></div>' +
      '<div class="cnt" data-act="alert-tab" data-k="EXPIRING"><div class="cnt-n warn">' + (c.expiring || 0) + '</div><div class="cnt-l">临期</div></div>' +
      '<div class="cnt" data-act="alert-tab" data-k="LOW_STOCK"><div class="cnt-n">' + (c.low_stock || 0) + '</div><div class="cnt-l">低库存</div></div>' +
      '<div class="cnt" data-act="alert-tab" data-k="EQUIPMENT"><div class="cnt-n">' + (c.equipment || 0) + '</div><div class="cnt-l">设备</div></div>' +
      '</div>' +
      '<div class="chips">' + tabs.map(function (t) {
        return '<div class="chip ' + (tab === t.k ? 'on' : '') + '" data-act="alert-tab" data-k="' + t.k + '">' + t.t + '</div>';
      }).join('') + '</div>' +
      (items.length
        ? items + MP.pager('alerts', pg.page, all.length, 10)
        : '<div class="card">' + MP.emptyBlock('当前没有该类型的有效预警', '✓') + '</div>');
  }

  MP.actions['alert-tab'] = function (el) {
    var k = el.getAttribute('data-k') || 'ALL';
    location.hash = '#/alerts?type=' + encodeURIComponent(k);
  };

  MP.actions['alert-scan'] = async function (el) {
    if (!MP.canManage()) { MP.toast('仅管理员/质量负责人可扫描'); return; }
    el.textContent = '扫描中…';
    try {
      var r = await MP.api('/api/alerts/scan', { method: 'POST', body: {} });
      MP.toast('已扫描 ' + (r.computed || 0) + ' 条');
      MP.render();
    } catch (err) {
      MP.toast(err.message || '扫描失败');
      el.textContent = '⟳ 扫描';
    }
  };

  /* ---------------- 我的 ---------------- */
  MP.routes.profile = {
    render: function () {
      var u = MP.state.user || {};
      var initial = String(u.display_name || u.username || '?').trim().charAt(0);
      var menus = [
        { nav: '#/search', ic: '⌕', tone: 'cyan', t: '全局搜索', s: '标准物质 / 批次 / 任务 / 项目 / 设备' },
        { nav: '#/stats', ic: '◫', tone: 'blue', t: '统计分析', s: '库存 / 用量 / 采购建议' },
        { nav: '#/tasks', ic: '≡', tone: 'purple', t: '任务记录', s: '历次领用与明细' },
        { nav: '#/returns', ic: '↩', tone: 'cyan', t: '已开封回库', s: '剩余物登记回库' },
        { nav: '#/issue', ic: '⛃', tone: 'blue', t: '任务出库', s: '按项目领用扣减' }
      ];
      if (!MP.isStaticHosted) {
        menus.push({ nav: '#/assistant', ic: '✦', tone: 'pink', t: 'AI 智能助手', s: '问库存 · 查用量 · 办理' });
      }
      if (MP.canManage()) {
        menus.push({ nav: '#/restock', ic: '⚑', tone: 'pink', t: '催补货通知', s: '缺货上报 · 按物质聚合' });
        menus.push({ nav: '#/system', ic: '⚙', tone: 'purple', t: '系统设置', s: '预警参数 · 设备 · 用户 · 留痕' });
      }
      return MP.shellTab('profile',
        '<div class="hero"><div class="eyebrow">PROFILE · 我的</div>' +
        '<div class="hero-title">我的<span class="accent">账户</span></div></div>' +
        '<div class="user-card"><div class="avatar">' + MP.esc(initial) + '</div>' +
        '<div class="grow"><div class="user-name">' + MP.esc(u.display_name || u.username) + '</div>' +
        '<div class="user-meta">' + MP.badge(MP.roleLabel(u.role), 'purple') +
        '<span class="sub">@' + MP.esc(u.username) + '</span></div></div></div>' +
        '<div class="card mt">' + menus.map(function (m) {
          return '<div class="menu-row" data-nav="' + m.nav + '">' +
            '<div class="menu-ic ' + m.tone + '">' + m.ic + '</div>' +
            '<div class="grow"><div class="menu-t">' + m.t + '</div><div class="sub">' + m.s + '</div></div>' +
            '<span class="chevron">›</span></div>';
        }).join('') + '</div>' +
        '<div class="card mt">' +
        '<div class="row between"><span class="sub">移动端入口</span><span class="sub mono">' +
        MP.esc(window.__MOBILE_ENTRY__ || '') + '</span></div>' +
        '<div class="row between" style="margin-top:10px"><span class="sub">角色权限</span><span class="sub">' +
        MP.esc(MP.roleLabel(u.role)) + '</span></div>' +
        '<div class="row between" style="margin-top:10px"><span class="sub">演示说明</span><span class="sub">与 Web 端共用数据</span></div>' +
        '</div>' +
        '<button class="btn danger block mt" data-act="logout">退出登录</button>');
    },
    mount: function () {}
  };

  /* ---------------- 催补货通知 ---------------- */
  MP.routes.restock = {
    render: function () {
      return MP.shellBack('催补货通知', '<div id="restock-body">' + MP.loadingBlock() + '</div>');
    },
    mount: function () {
      var body = document.getElementById('restock-body');
      MP.api('/api/restock-notices').then(function (d) {
        body.innerHTML = restockBody(d);
      }).catch(function (err) {
        body.innerHTML = MP.errorBlock(err.message);
      });
    }
  };

  function restockBody(d) {
    var items = d.items || [];
    if (!items.length) {
      return '<div class="card">' + MP.emptyBlock('当前没有催补货通知', '✓') + '</div>';
    }
    return '<div class="count-tip">共 ' + items.length + ' 种待处理</div>' + items.map(function (g) {
      return '<div class="card">' +
        '<div class="row between"><div class="grow">' +
        '<div class="std-code num">' + MP.esc(g.code) + '</div>' +
        '<div class="std-name">' + MP.esc(g.name) + '</div></div>' +
        MP.badge('×' + g.count + '人', 'danger') + '</div>' +
        '<div class="sub" style="margin-top:6px">可用 ' + MP.fmtQty(g.available_qty) + ' ' +
        MP.esc(g.unit) + ' · ' + (g.is_out ? '缺货' : '已补货') + '</div>' +
        '<div class="sub">催办：' + MP.esc((g.user_names || []).join('、')) + '</div>' +
        '<div class="sub num">最近 ' + MP.fmtTime(g.latest_at) + '</div>' +
        '<div class="row gap-sm" style="margin-top:10px">' +
        '<span class="btn sm ghost" data-nav="#/standard/' + g.standard_id + '">查看档案</span>' +
        '<span class="btn sm primary" data-act="restock-resolve" data-id="' + g.standard_id +
        '" data-name="' + MP.esc(g.name) + '">标记已处理</span></div></div>';
    }).join('');
  }

  MP.actions['restock-resolve'] = async function (el) {
    var name = el.getAttribute('data-name') || '';
    var ok = await MP.confirmBox({
      title: '标记已处理',
      body: '确认将「' + name + '」的催补货通知标记为已处理？',
      confirmText: '确认处理'
    });
    if (!ok) return;
    try {
      await MP.api('/api/restock-notices/' + el.getAttribute('data-id') + '/resolve',
        { method: 'POST', body: {} });
      MP.toast('已标记处理');
      MP.render();
    } catch (err) {
      MP.toast(err.message || '操作失败');
    }
  };

  MP.actions.urge = async function (el) {
    try {
      await MP.api('/api/standards/' + el.getAttribute('data-id') + '/urge',
        { method: 'POST', body: {} });
      MP.toast('已上报催补货');
      MP.render();
    } catch (err) {
      MP.toast(err.message || '上报失败');
    }
  };

  MP.actions.logout = async function () {
    var ok = await MP.confirmBox({ title: '退出登录', body: '确定退出当前账号吗？', confirmText: '退出', danger: true });
    if (ok) MP.logout();
  };
})();

/* 移动端 H5 页面：证书入库、任务领用、已开封回库、任务记录与详情。 */
(function () {
  'use strict';
  var MP = window.MP;

  /* ================= 证书入库 ================= */
  var FIELDS = [
    { k: 'code', label: '标准物质编号', req: true },
    { k: 'name', label: '名称', req: true },
    { k: 'batch_no', label: '批次号', req: true },
    { k: 'valid_until', label: '有效期', req: true, type: 'date' },
    { k: 'certify_date', label: '定值日期', type: 'date' },
    { k: 'spec', label: '规格' },
    { k: 'unit', label: '单位' },
    { k: 'producer', label: '生产单位' },
    { k: 'standard_value', label: '标准值' },
    { k: 'uncertainty', label: '不确定度' },
    { k: 'storage_condition', label: '储存条件' }
  ];

  function inboundState() {
    if (!MP.data.inbound) MP.data.inbound = { step: 'pick', review: null, done: null };
    return MP.data.inbound;
  }

  MP.routes.inbound = {
    render: function () {
      var hero = '<div class="hero"><div class="eyebrow">INBOUND · 证书入库</div>' +
        '<div class="hero-title">证书<span class="accent">入库</span></div>' +
        '<div class="hero-sub">扫码或上传证书，核对字段后确认入库</div></div>';
      if (!MP.canWrite()) {
        return MP.shellTab('inbound', hero + '<div class="card">' +
          MP.emptyBlock('当前账号为只读用户，没有证书入库权限', '⚠') + '</div>');
      }
      return MP.shellTab('inbound', hero + '<div id="inbound-body">' + inboundBody(inboundState()) + '</div>');
    },
    mount: function () {
      if (MP.canWrite()) bindInbound();
    }
  };

  function inboundBody(st) {
    var stepIndex = st.step === 'pick' ? 0 : st.step === 'review' ? 1 : 2;
    var steps = '<div class="steps">' +
      '<div class="step-dot ' + (stepIndex >= 0 ? 'on' : '') + '"></div>' +
      '<div class="step-dot ' + (stepIndex >= 1 ? 'on' : '') + '"></div>' +
      '<div class="step-dot ' + (stepIndex >= 2 ? 'on' : '') + '"></div></div>';

    if (st.step === 'review') return steps + inboundReview(st.review || {});
    if (st.step === 'done') return steps + inboundDone(st.done || {});

    return steps +
      '<div class="card">' +
      '<div class="card-head"><div class="section-title">识别证书</div><span class="sub">扫码 / 拍照 / 文件</span></div>' +
      '<div class="upload-grid">' +
      '<label class="upload-btn"><span class="ic">▣</span>拍照识别二维码<small>对准证书二维码拍照</small>' +
      '<input class="hidden-file" id="scan-photo" type="file" accept="image/*" capture="environment"></label>' +
      '<label class="upload-btn"><span class="ic">⇪</span>上传证书文件<small>PDF / JPG / PNG 自动识别</small>' +
      '<input class="hidden-file" id="cert-file" type="file" accept=".pdf,image/jpeg,image/png"></label>' +
      '</div>' +
      '<div class="divider"></div>' +
      '<div class="field"><label class="label">电子证书编码</label>' +
      '<input class="input" id="manual-code" inputmode="numeric" placeholder="二维码下方 12 位编码"></div>' +
      '<button class="btn block" type="button" data-act="scan-code">查询并识别</button>' +
      '</div>' +
      '<div class="card mt"><div class="section-title">入库说明</div>' +
      '<ul class="msg-list" style="margin-top:8px">' +
      '<li>扫码识别会优先读取证书二维码中的标准物质信息。</li>' +
      '<li>上传 PDF / 图片时由服务端自动解析证书字段。</li>' +
      '<li>核对编号、批次、有效期、数量与存放位置后再确认入库。</li>' +
      '<li>证书文件保存在服务端；演示环境重启后可能清理。</li>' +
      '</ul></div>';
  }

  function inboundReview(r) {
    var f = r.fields || {};
    var existing = r.existing || {};
    var msgs = (r.messages || []).map(function (m) { return '<li>' + MP.esc(m) + '</li>'; }).join('');
    var existingHtml = '';
    if (existing.standard) {
      existingHtml += '<div class="sub" style="margin-top:4px">已有档案：' +
        MP.esc(existing.standard.code + ' · ' + existing.standard.name) + '</div>';
    }
    if (existing.batch) {
      existingHtml += '<div class="sub warn-text" style="margin-top:4px">已有批次：' +
        MP.esc(existing.batch.batch_no) + '（当前库存 ' + MP.fmtQty(existing.batch.current_qty) +
        ' ' + MP.esc(existing.batch.unit) + '），确认时将追加库存</div>';
    }

    var fields = FIELDS.map(function (item) {
      var value = f[item.k];
      if (value === undefined || value === null) value = item.k === 'unit' ? '瓶' : '';
      return '<div class="field' + (item.k === 'name' || item.k === 'storage_condition' || item.k === 'producer' ? ' full' : '') + '">' +
        '<label class="label">' + item.label + (item.req ? '<span class="req">*</span>' : '') + '</label>' +
        '<input class="input" name="f_' + item.k + '" type="' + (item.type || 'text') + '" value="' +
        MP.esc(value) + '"></div>';
    }).join('');

    var cat = f.category || '其他';
    var cats = ['气相', '液相', '其他'];
    if (cats.indexOf(cat) < 0) cats.push(cat);
    var catOpts = cats.map(function (c) {
      return '<option value="' + MP.esc(c) + '"' + (c === cat ? ' selected' : '') + '>' + MP.esc(c) + '</option>';
    }).join('');

    var today = MP.today();
    var inboundBy = MP.data.inboundBy || ((MP.state.user && (MP.state.user.display_name || MP.state.user.username)) || '');

    return '<div class="card">' +
      '<div class="card-head"><div class="section-title">核对识别结果</div>' +
      '<span class="sub">' + MP.esc(r.recognized_by || '自动识别') + '</span></div>' +
      (msgs ? '<ul class="msg-list">' + msgs + '</ul>' : '') +
      (r.filename ? '<div class="sub mono ellipsis">文件：' + MP.esc(r.filename) + '</div>' : '') +
      existingHtml +
      '<form id="inbound-form" style="margin-top:12px">' +
      '<div class="form-grid">' + fields +
      '<div class="field"><label class="label">类别</label><select class="input" name="f_category">' + catOpts + '</select></div>' +
      '<input type="hidden" name="f_version" value="' + MP.esc(f.version || '') + '">' +
      '<input type="hidden" name="f_note" value="' + MP.esc(f.note || '') + '">' +
      '</div>' +
      '<div class="divider"></div>' +
      '<div class="section-title" style="margin-bottom:10px">入库信息</div>' +
      '<div class="form-grid">' +
      '<div class="field"><label class="label">采购数量<span class="req">*</span></label>' +
      '<input class="input" name="qty" type="number" inputmode="decimal" min="0" step="any" placeholder="如 2"></div>' +
      '<div class="field"><label class="label">存放位置<span class="req">*</span></label>' +
      '<input class="input" name="location" placeholder="如 A-01 冷藏柜"></div>' +
      '<div class="field"><label class="label">入库日期</label>' +
      '<input class="input" name="inbound_date" type="date" value="' + today + '"></div>' +
      '<div class="field"><label class="label">供应商</label>' +
      '<input class="input" name="supplier" placeholder="选填"></div>' +
      '<div class="field full"><label class="label">入库人员<span class="req">*</span></label>' +
      '<input class="input" name="inbound_by" value="' + MP.esc(inboundBy) + '" placeholder="填写实际入库人"></div>' +
      '</div>' +
      '<div class="form-error" id="inbound-error"></div>' +
      '<div class="row gap">' +
      '<button class="btn ghost" type="button" data-act="inb-reset">重新识别</button>' +
      '<button class="btn primary grow" type="submit">确认入库</button></div>' +
      '</form></div>';
  }

  function inboundDone(d) {
    var std = d.standard || {};
    var batch = d.batch || {};
    return '<div class="card done-card">' +
      '<div class="done-ic">✓</div>' +
      '<div class="hero-title" style="font-size:20px">入库成功</div>' +
      '<div class="sub" style="margin-top:6px">' + MP.esc(std.code || '') + ' · ' + MP.esc(std.name || '') + '</div>' +
      '<div class="std-metrics" style="margin-top:16px">' +
      '<div class="metric"><div class="metric-val num">' + MP.esc(batch.batch_no || '—') + '</div><div class="metric-label">批次号</div></div>' +
      '<div class="metric"><div class="metric-val num">' + MP.fmtQty(batch.current_qty) +
      '<span class="metric-unit">' + MP.esc(batch.unit || '') + '</span></div><div class="metric-label">当前库存</div></div>' +
      '</div>' +
      '<div class="sub">有效期 ' + MP.esc(batch.valid_until || '—') + ' · 位置 ' + MP.esc(batch.location || '—') + '</div>' +
      '<div class="row gap mt">' +
      (std.id ? '<span class="btn ghost grow" data-nav="#/standard/' + std.id + '">查看档案</span>' : '') +
      '<button class="btn primary grow" type="button" data-act="inb-reset">继续入库</button></div>' +
      '</div>';
  }

  function refreshInbound() {
    var body = document.getElementById('inbound-body');
    if (!body) return;
    body.innerHTML = inboundBody(inboundState());
    bindInbound();
  }

  function bindInbound() {
    var st = inboundState();
    var photo = document.getElementById('scan-photo');
    if (photo) {
      photo.addEventListener('change', function () {
        var file = this.files && this.files[0];
        if (!file) return;
        MP.readFileBase64(file).then(function (b64) {
          return inboundScan({ filename: file.name || '扫码证书照片.jpg', content_base64: b64 });
        }).catch(function (err) { MP.toast(err.message || '读取照片失败'); });
      });
    }
    var certFile = document.getElementById('cert-file');
    if (certFile) {
      certFile.addEventListener('change', function () {
        var file = this.files && this.files[0];
        if (!file) return;
        if (file.size > 25 * 1024 * 1024) { MP.toast('文件超过 25MB，请压缩后重试'); return; }
        MP.readFileBase64(file).then(function (b64) {
          return inboundParse(file.name || 'certificate.pdf', b64);
        }).catch(function (err) { MP.toast(err.message || '读取文件失败'); });
      });
    }
    var form = document.getElementById('inbound-form');
    if (form) form.addEventListener('submit', submitInbound);
  }

  MP.actions['scan-code'] = function () {
    var input = document.getElementById('manual-code');
    var code = input ? input.value.trim() : '';
    if (!code) { MP.toast('请输入二维码下方的 12 位编码'); return; }
    inboundScan({ code: code });
  };

  MP.actions['inb-reset'] = function () {
    MP.data.inbound = { step: 'pick', review: null, done: null };
    refreshInbound();
  };

  async function inboundScan(payload) {
    MP.toast('识别中…');
    try {
      var res = await MP.api('/api/inbound/scan', { method: 'POST', body: payload });
      MP.data.inbound = { step: 'review', review: res, done: null };
      refreshInbound();
    } catch (err) {
      MP.toast(err.message || '扫码识别失败');
    }
  }

  async function inboundParse(filename, b64) {
    MP.toast('解析中…');
    try {
      var res = await MP.api('/api/certificates/parse', { method: 'POST', body: { filename: filename, content_base64: b64 } });
      if (res.kind === 'instrument_certificate') {
        MP.toast('该文件为计量标准考核证书（设备类），不能按标准物质证书入库');
        return;
      }
      MP.data.inbound = {
        step: 'review',
        review: {
          upload_id: res.upload_id,
          filename: res.filename || filename,
          fields: res.fields || {},
          existing: res.existing || {},
          messages: res.messages || [],
          recognized_by: res.recognized_by || '自动识别'
        },
        done: null
      };
      refreshInbound();
    } catch (err) {
      MP.toast(err.message || '证书解析失败');
    }
  }

  async function submitInbound(e) {
    e.preventDefault();
    var form = e.currentTarget;
    var st = inboundState();
    var review = st.review || {};
    var fd = new FormData(form);
    var fields = {};
    ['code', 'name', 'batch_no', 'valid_until', 'certify_date', 'spec', 'unit', 'category',
      'producer', 'standard_value', 'uncertainty', 'storage_condition', 'version', 'note'
    ].forEach(function (k) {
      fields[k] = String(fd.get('f_' + k) || '').trim();
    });
    var err = document.getElementById('inbound-error');
    if (!fields.code || !fields.name || !fields.batch_no || !fields.valid_until) {
      if (err) err.textContent = '请填写编号、名称、批次号与有效期';
      return;
    }
    var qty = Number(fd.get('qty'));
    if (!(qty > 0)) { if (err) err.textContent = '采购数量必须大于 0'; return; }
    var location = String(fd.get('location') || '').trim();
    if (!location) { if (err) err.textContent = '请填写存放位置'; return; }
    var inboundBy = String(fd.get('inbound_by') || '').trim();
    if (!inboundBy) { if (err) err.textContent = '请填写入库人员'; return; }

    MP.data.inboundBy = inboundBy;
    var inbound = {
      qty: qty,
      location: location,
      inbound_date: String(fd.get('inbound_date') || '') || MP.today(),
      supplier: String(fd.get('supplier') || '').trim(),
      inbound_by: inboundBy
    };
    await confirmInbound(review.upload_id, fields, inbound, false, err);
  }

  async function confirmInbound(uploadId, fields, inbound, force, errEl) {
    var btn = document.querySelector('#inbound-form button[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = '提交中…'; }
    try {
      var res = await MP.api('/api/certificates/confirm', {
        method: 'POST',
        body: { upload_id: uploadId, fields: fields, inbound: inbound, force_append: !!force }
      });
      MP.data.inbound = { step: 'done', done: res, review: null };
      refreshInbound();
      MP.toast('入库成功');
    } catch (e) {
      if (e.code === 'DUPLICATE_BATCH') {
        if (btn) { btn.disabled = false; btn.textContent = '确认入库'; }
        var ok = await MP.confirmBox({
          title: '批次已存在',
          body: '该批次已建档，是否把本次数量追加到已有批次？',
          confirmText: '追加库存'
        });
        if (ok) await confirmInbound(uploadId, fields, inbound, true, errEl);
        return;
      }
      if (errEl) errEl.textContent = e.message || '入库失败';
      MP.toast(e.message || '入库失败');
      if (btn) { btn.disabled = false; btn.textContent = '确认入库'; }
    }
  }

  /* ================= 任务领用 ================= */
  MP.routes.issue = {
    render: function () {
      return MP.shellTab('issue',
        '<div class="hero"><div class="eyebrow">ISSUE · 任务出库</div>' +
        '<div class="hero-title">任务<span class="accent">出库</span></div>' +
        '<div class="hero-sub">按检定项目领用标准物质并生成任务</div></div>' +
        '<div id="issue-body">' + MP.loadingBlock() + '</div>');
    },
    mount: function (route) {
      var body = document.getElementById('issue-body');
      if (!MP.canWrite()) {
        body.innerHTML = '<div class="card">' + MP.emptyBlock('当前账号为只读用户，没有领用出库权限', '⚠') + '</div>';
        return;
      }
      MP.api('/api/projects').then(function (d) {
        var projects = d.items || [];
        if (!projects.length) {
          body.innerHTML = '<div class="card">' + MP.emptyBlock('还没有配置检定项目', '∅') + '</div>';
          return;
        }
        var wantId = Number(route.query.project_id || route.query.projectId || 0);
        var idx = 0;
        if (wantId) {
          projects.forEach(function (p, i) { if (p.id === wantId) idx = i; });
        }
        MP.data.issue = { projects: projects, idx: idx, check: null, qty: {} };
        MP.ui.issue = 1;
        body.innerHTML = issueShell(projects, idx);
        document.getElementById('project-select').addEventListener('change', function () {
          var i = Number(this.value) || 0;
          MP.data.issue.idx = i;
          loadIssueCheck(projects[i].id);
        });
        loadIssueCheck(projects[idx].id);
      }).catch(function (err) {
        body.innerHTML = MP.errorBlock(err.message);
      });
    }
  };

  function issueShell(projects, idx) {
    return '<div class="card"><div class="field" style="margin-bottom:0">' +
      '<label class="label">检定项目</label>' +
      '<select class="input" id="project-select">' +
      projects.map(function (p, i) {
        return '<option value="' + i + '"' + (i === idx ? ' selected' : '') + '>' +
          MP.esc(p.code + ' · ' + p.name) + '</option>';
      }).join('') + '</select></div></div>' +
      '<div id="issue-check" class="mt">' + MP.loadingBlock() + '</div>';
  }

  function loadIssueCheck(pid) {
    var box = document.getElementById('issue-check');
    if (!box) return;
    box.innerHTML = MP.loadingBlock();
    MP.api('/api/projects/' + pid + '/check').then(function (c) {
      MP.data.issue.check = c;
      MP.ui.issue = 1;
      initIssueQty(c);
      renderIssueCheck();
    }).catch(function (err) {
      box.innerHTML = MP.errorBlock(err.message);
    });
  }

  function initIssueQty(c) {
    var qty = (MP.data.issue.qty = MP.data.issue.qty || {});
    (c.requirements || []).forEach(function (r) {
      if (qty[r.standard_id] === undefined) qty[r.standard_id] = Number(r.default_qty) || 0;
    });
  }

  function renderIssueCheck() {
    var box = document.getElementById('issue-check');
    var c = MP.data.issue && MP.data.issue.check;
    if (!box || !c) return;
    box.innerHTML = issueCheckHtml(c);
    var form = document.getElementById('issue-form');
    if (form) form.addEventListener('submit', submitIssue);
    box.querySelectorAll('[data-issue-qty]').forEach(function (el) {
      el.addEventListener('input', function () {
        MP.data.issue.qty[this.getAttribute('data-issue-qty')] = Number(this.value) || 0;
      });
    });
  }
  MP.pagers.issue = renderIssueCheck;

  function issueCheckHtml(c) {
    var reqs = c.requirements || [];
    var pg = MP.pageSlice(reqs, MP.ui.issue, 10);
    var eqs = c.equipment || [];
    var proj = c.project || {};
    return '<div class="card">' +
      '<div class="card-head"><div class="section-title">' + MP.esc(proj.name || '') + '</div>' +
      (c.can_issue ? MP.badge('可领用', 'ok') : MP.badge('库存或设备不足', 'warn')) + '</div>' +
      (proj.description ? '<div class="sub">' + MP.esc(proj.description) + '</div>' : '') +
      '<form id="issue-form" style="margin-top:12px">' +
      pg.items.map(function (r) {
        return '<div class="task-line" style="align-items:flex-start"><div class="grow">' +
          '<div class="strong">' + MP.esc(r.name) + '</div>' +
          '<div class="sub mono">' + MP.esc(r.code) + (r.spec ? ' · ' + MP.esc(r.spec) : '') + '</div>' +
          '<div class="sub">可用 ' + MP.fmtQty(r.available_qty) + ' ' + MP.esc(r.unit) +
          ' · 默认 ' + MP.fmtQty(r.default_qty) + ' ' + MP.esc(r.unit) +
          (r.recommended ? ' · 建议批次 ' + MP.esc(r.recommended.batch_no) : '') + '</div>' +
          (r.sufficient ? '' : '<div class="sub danger-text">库存不足</div>') +
          '</div>' +
          '<input class="input" style="width:78px;height:38px;text-align:center" type="number" inputmode="decimal" min="0" step="any" id="qty-' +
          r.standard_id + '" data-issue-qty="' + r.standard_id + '" value="' +
          MP.fmtQty(MP.data.issue.qty[r.standard_id] !== undefined ? MP.data.issue.qty[r.standard_id] : r.default_qty) +
          '"></div>';
      }).join('') + MP.pager('issue', pg.page, reqs.length, 10) +
      (eqs.length ? '<div class="divider"></div><div class="section-title" style="margin-bottom:8px">配套设备</div>' +
        eqs.map(function (e) {
          var st = MP.EQUIP_STATUS[e.status] || { text: e.status || '—', tone: 'gray' };
          return '<div class="row between" style="padding:5px 0"><div class="grow">' +
            '<div style="font-size:13px">' + MP.esc(e.name) + '</div>' +
            '<div class="sub">证书 ' + MP.esc(e.cert_no || '—') + ' · ' + MP.esc(e.cert_valid_until || '—') + '</div>' +
            '</div>' + MP.badge(st.text, st.tone) + '</div>';
        }).join('') : '') +
      '<div class="divider"></div>' +
      '<div class="field"><label class="label">任务编号（选填）</label>' +
      '<input class="input" id="task-no" placeholder="留空自动生成"></div>' +
      '<div class="form-error" id="issue-error"></div>' +
      '<button class="btn primary block" type="submit">确认领用</button>' +
      '</form></div>';
  }

  async function submitIssue(e) {
    e.preventDefault();
    var c = MP.data.issue && MP.data.issue.check;
    if (!c) return;
    var lines = [];
    var qtyMap = MP.data.issue.qty || {};
    (c.requirements || []).forEach(function (r) {
      var qty = Number(qtyMap[r.standard_id]);
      if (qty > 0) lines.push({ standard_id: r.standard_id, qty: qty });
    });
    var errEl = document.getElementById('issue-error');
    if (!lines.length) { if (errEl) errEl.textContent = '请填写领用数量'; return; }
    var btn = e.currentTarget.querySelector('button[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = '提交中…'; }
    try {
      var res = await MP.api('/api/issue', {
        method: 'POST',
        body: {
          project_id: c.project.id,
          lines: lines,
          task_no: (document.getElementById('task-no') || {}).value || '',
          idempotency_key: 'h5-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8)
        }
      });
      MP.toast('领用成功');
      if (res.task) location.hash = '#/task/' + res.task.id;
      else location.hash = '#/tasks';
    } catch (err) {
      if (errEl) errEl.textContent = err.message || '领用失败';
      if (btn) { btn.disabled = false; btn.textContent = '确认领用'; }
    }
  }

  /* ================= 已开封回库 ================= */
  MP.routes.returns = {
    render: function () {
      return MP.shellBack('已开封回库', '<div id="returns-body">' + MP.loadingBlock() + '</div>');
    },
    mount: function (route) {
      MP.ui.ret = 1;
      MP.ui.retRecent = 1;
      var body = document.getElementById('returns-body');
      MP.api('/api/returns').then(function (d) {
        MP.data.returns = { items: d.returnable || [], recent: d.recent_returns || [], selected: null };
        var want = Number(route.query.batchId || 0);
        if (want) {
          MP.data.returns.items.forEach(function (b) {
            if (b.id === want) MP.data.returns.selected = b;
          });
        }
        body.innerHTML = returnsBody();
        bindReturns();
      }).catch(function (err) {
        body.innerHTML = MP.errorBlock(err.message);
      });
    }
  };

  function returnsBody() {
    var d = MP.data.returns || { items: [], recent: [], selected: null };
    var sel = d.selected;
    var form = '';
    if (sel) {
      form = '<div class="card mt"><div class="card-head"><div class="section-title">登记回库</div>' +
        '<span class="sub">上限 ' + MP.fmtQty(sel.return_capacity) + ' ' + MP.esc(sel.unit) + '</span></div>' +
        '<div class="sub">' + MP.esc(sel.code + ' · ' + sel.name) + ' · 批次 ' + MP.esc(sel.batch_no) + '</div>' +
        '<form id="return-form" style="margin-top:12px">' +
        '<div class="form-grid">' +
        '<div class="field"><label class="label">回库余量<span class="req">*</span></label>' +
        '<input class="input" name="qty" type="number" inputmode="decimal" min="0" step="any" placeholder="不超过 ' +
        MP.fmtQty(sel.return_capacity) + '"></div>' +
        '<div class="field"><label class="label">备注</label>' +
        '<input class="input" name="note" placeholder="选填"></div></div>' +
        '<div class="form-error" id="return-error"></div>' +
        '<div class="row gap"><button class="btn ghost" type="button" data-act="ret-cancel">取消</button>' +
        '<button class="btn primary grow" type="submit">确认回库</button></div></form></div>';
    }
    var pg = MP.pageSlice(d.items, MP.ui.ret, 10);
    var list = pg.items.map(function (b) {
      return '<div class="task-line"><div class="grow">' +
        '<div class="row between"><span class="strong">' + MP.esc(b.code) + '</span>' +
        MP.validityBadge(b.validity) + '</div>' +
        '<div class="sub ellipsis">' + MP.esc(b.name) + ' · 批次 ' + MP.esc(b.batch_no) + '</div>' +
        '<div class="sub">可回库 ' + MP.fmtQty(b.return_capacity) + ' ' + MP.esc(b.unit) +
        ' · 当前 ' + MP.fmtQty(b.current_qty) + ' · ' + MP.daysText(b.days_left) + '</div>' +
        '<div class="sub">位置 ' + MP.esc(b.location || '—') + '</div>' +
        '</div><span class="btn sm ghost" data-act="ret-open" data-id="' + b.id + '">回库</span></div>';
    }).join('') + MP.pager('ret', pg.page, d.items.length, 10);
    var pgR = MP.pageSlice(d.recent, MP.ui.retRecent, 10);
    var recent = pgR.items.map(function (r) {
      return '<div class="task-line"><div class="grow">' +
        '<div class="row between"><span class="strong">' + MP.esc(r.code) + '</span>' +
        '<span class="num">' + MP.fmtQty(r.qty) + ' ' + MP.esc(r.unit) + '</span></div>' +
        '<div class="sub">批次 ' + MP.esc(r.batch_no) + ' · ' + MP.esc(r.operator_name || '—') + '</div>' +
        '<div class="sub">' + MP.esc(r.note || '—') + ' · ' + MP.fmtTime(r.created_at) + '</div>' +
        '</div></div>';
    }).join('') + MP.pager('retRecent', pgR.page, d.recent.length, 10);
    return form +
      '<div class="card mt"><div class="section-title">可回库批次</div>' +
      (list || MP.emptyBlock('暂无可回库批次', '↩')) + '</div>' +
      '<div class="card mt"><div class="section-title">最近回库</div>' +
      (recent || MP.emptyBlock('暂无回库记录', '≡')) + '</div>';
  }

  function bindReturns() {
    var form = document.getElementById('return-form');
    if (form) form.addEventListener('submit', submitReturn);
  }

  function rerenderReturns() {
    var body = document.getElementById('returns-body');
    if (!body) return;
    body.innerHTML = returnsBody();
    bindReturns();
  }
  MP.pagers.ret = rerenderReturns;
  MP.pagers.retRecent = rerenderReturns;

  MP.actions['ret-open'] = function (el) {
    var id = Number(el.getAttribute('data-id'));
    var d = MP.data.returns;
    if (!d) return;
    d.selected = null;
    d.items.forEach(function (b) { if (b.id === id) d.selected = b; });
    rerenderReturns();
  };

  MP.actions['ret-cancel'] = function () {
    if (MP.data.returns) MP.data.returns.selected = null;
    rerenderReturns();
  };

  async function submitReturn(e) {
    e.preventDefault();
    var sel = MP.data.returns && MP.data.returns.selected;
    if (!sel) return;
    var fd = new FormData(e.currentTarget);
    var qty = Number(fd.get('qty'));
    var errEl = document.getElementById('return-error');
    if (!(qty > 0)) { if (errEl) errEl.textContent = '请填写回库余量'; return; }
    if (qty > Number(sel.return_capacity) + 1e-9) {
      if (errEl) errEl.textContent = '不能超过可回库上限 ' + MP.fmtQty(sel.return_capacity);
      return;
    }
    try {
      await MP.api('/api/returns', {
        method: 'POST',
        body: {
          batch_id: sel.id,
          qty: qty,
          note: String(fd.get('note') || ''),
          idempotency_key: 'h5-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10)
        }
      });
      MP.toast('回库成功');
      MP.data.returns.selected = null;
      var d = await MP.api('/api/returns');
      MP.data.returns.items = d.returnable || [];
      MP.data.returns.recent = d.recent_returns || [];
      rerenderReturns();
    } catch (err) {
      if (errEl) errEl.textContent = err.message || '回库失败';
    }
  }

  /* ================= 任务记录 ================= */
  MP.routes.tasks = {
    render: function () {
      return MP.shellBack('任务记录', '<div id="tasks-body">' + MP.loadingBlock() + '</div>');
    },
    mount: function () {
      MP.ui.tasks = 1;
      var body = document.getElementById('tasks-body');
      MP.api('/api/tasks').then(function (d) {
        MP.data.tasks = d.items || [];
        renderTasks();
      }).catch(function (err) {
        body.innerHTML = MP.errorBlock(err.message);
      });
    }
  };

  function renderTasks() {
    var body = document.getElementById('tasks-body');
    if (!body) return;
    var items = MP.data.tasks || [];
    if (!items.length) {
      body.innerHTML = '<div class="card">' + MP.emptyBlock('还没有领用任务', '≡') + '</div>';
      return;
    }
    var pg = MP.pageSlice(items, MP.ui.tasks, 10);
    body.innerHTML = pg.items.map(function (t) {
      var lines = t.lines || [];
      return '<div class="card" style="margin-bottom:10px" data-nav="#/task/' + t.id + '">' +
        '<div class="row between"><span class="task-no num strong">' + MP.esc(t.task_no) + '</span>' +
        MP.badge(t.status_label || t.status, t.status === 'ISSUED' ? 'ok' : 'gray') + '</div>' +
        '<div class="sub" style="margin-top:4px">' + MP.esc(t.project_name) + '</div>' +
        '<div class="sub" style="margin-top:2px">' + lines.length + ' 项 · ' +
        MP.esc(lines.map(function (l) { return l.code; }).join('、')) + '</div>' +
        '<div class="row between" style="margin-top:6px"><span class="sub">' +
        MP.esc(t.operator_name || '—') + '</span><span class="sub num">' +
        MP.fmtTime(t.issued_at || t.created_at) + '</span></div></div>';
    }).join('') + MP.pager('tasks', pg.page, items.length, 10);
  }
  MP.pagers.tasks = renderTasks;

  MP.routes.task = {
    render: function () {
      return MP.shellBack('任务详情', '<div id="task-body">' + MP.loadingBlock() + '</div>');
    },
    mount: function (route) {
      var body = document.getElementById('task-body');
      MP.api('/api/tasks/' + encodeURIComponent(route.params[0])).then(function (d) {
        var titleEl = document.querySelector('.bar-title');
        if (titleEl) titleEl.textContent = d.task_no || '任务详情';
        var lines = (d.lines || []).map(function (l) {
          return '<div class="task-line"><div class="grow">' +
            '<div class="strong">' + MP.esc(l.code) + ' · ' + MP.esc(l.name) + '</div>' +
            '<div class="sub">批次 ' + MP.esc(l.batch_no) + ' · ' + MP.fmtQty(l.qty) + ' ' + MP.esc(l.unit) +
            ' · 有效期 ' + MP.esc(l.valid_until || '—') + '</div>' +
            '<div class="sub">可回库 ' + MP.fmtQty(l.return_capacity) + ' ' + MP.esc(l.unit) + '</div>' +
            '</div>' + (Number(l.return_capacity) > 0
              ? '<span class="btn sm ghost" data-nav="#/returns?batchId=' + l.batch_id + '">回库</span>' : '') +
            '</div>';
        }).join('');
        body.innerHTML = '<div class="card">' +
          '<div class="row between"><span class="hero-title" style="font-size:20px">' + MP.esc(d.task_no) + '</span>' +
          MP.badge(d.status_label || d.status, 'ok') + '</div>' +
          '<div class="sub" style="margin-top:6px">' + MP.esc(d.project_code || '') + ' · ' + MP.esc(d.project_name || '') + '</div>' +
          '<div class="divider"></div>' +
          '<div class="row between"><span class="sub">领用人</span><span class="sub">' + MP.esc(d.operator_name || '—') + '</span></div>' +
          '<div class="row between" style="margin-top:5px"><span class="sub">领用时间</span><span class="sub num">' +
          MP.fmtTime(d.issued_at || d.created_at) + '</span></div>' +
          '<div class="row between" style="margin-top:5px"><span class="sub">配套设备</span><span class="sub">' +
          MP.esc(d.equipment_name || '—') + (d.equipment_code ? ' · ' + MP.esc(d.equipment_code) : '') + '</span></div>' +
          (d.note ? '<div class="row between" style="margin-top:5px"><span class="sub">备注</span><span class="sub">' +
            MP.esc(d.note) + '</span></div>' : '') +
          '</div>' +
          '<div class="card mt"><div class="section-title">领用明细</div>' +
          (lines || MP.emptyBlock('暂无明细', '≡')) + '</div>';
      }).catch(function (err) {
        body.innerHTML = MP.errorBlock(err.message);
      });
    }
  };
})();

/* 移动端 H5 页面：全局搜索、统计分析、系统设置、AI 助手。 */
(function () {
  'use strict';
  var MP = window.MP;

  /* ================= 全局搜索 ================= */
  MP.routes.search = {
    render: function () {
      return MP.shellBack('全局搜索',
        '<div class="search-box"><span class="search-ic">⌕</span>' +
        '<input id="global-q" placeholder="标准物质 / 批次 / 任务 / 项目 / 设备"></div>' +
        '<button class="btn primary block" id="search-btn" type="button">搜索</button>' +
        '<div id="search-body" class="mt"></div>');
    },
    mount: function (route) {
      var input = document.getElementById('global-q');
      var body = document.getElementById('search-body');
      var q = route.query.q || '';
      input.value = q;
      function run() {
        var keyword = input.value.trim();
        if (!keyword) { MP.toast('请输入关键词'); return; }
        body.innerHTML = MP.loadingBlock('搜索中…');
        MP.api('/api/search?q=' + encodeURIComponent(keyword)).then(function (d) {
          body.innerHTML = searchBody(d);
        }).catch(function (err) {
          body.innerHTML = MP.errorBlock(err.message);
        });
      }
      document.getElementById('search-btn').addEventListener('click', run);
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); run(); }
      });
      if (q) run();
    }
  };

  function searchSection(title, html, count) {
    if (!html) return '';
    return '<div class="card mt"><div class="card-head"><div class="section-title">' + title +
      '</div><span class="sub">' + (count || 0) + ' 条</span></div>' + html + '</div>';
  }

  function searchBody(d) {
    var standards = (d.standards || []).map(function (s) {
      return '<div class="list-row" data-nav="#/standard/' + s.id + '"><div class="grow">' +
        '<div class="strong">' + MP.esc(s.code) + '</div>' +
        '<div class="sub">' + MP.esc(s.name) + ' · ' + MP.esc(s.category || '—') +
        ' · ' + MP.esc(s.spec || '—') + '</div></div><span class="chevron">›</span></div>';
    }).join('');
    var batches = (d.batches || []).map(function (b) {
      return '<div class="list-row" data-nav="#/standard/' + b.standard_id + '"><div class="grow">' +
        '<div class="strong mono">' + MP.esc(b.batch_no) + '</div>' +
        '<div class="sub">' + MP.esc(b.code) + ' · ' + MP.esc(b.name) + '</div>' +
        '<div class="sub">有效期 ' + MP.esc(b.valid_until || '—') + ' · 库存 ' +
        MP.fmtQty(b.current_qty) + ' ' + MP.esc(b.unit) + '</div></div></div>';
    }).join('');
    var tasks = (d.tasks || []).map(function (t) {
      return '<div class="list-row" data-nav="#/task/' + t.id + '"><div class="grow">' +
        '<div class="strong num">' + MP.esc(t.task_no) + '</div>' +
        '<div class="sub">' + MP.esc(t.project_name) + ' · ' + MP.fmtTime(t.created_at) + '</div>' +
        '</div><span class="chevron">›</span></div>';
    }).join('');
    var projects = (d.projects || []).map(function (p) {
      return '<div class="list-row" data-nav="#/issue?project_id=' + p.id + '"><div class="grow">' +
        '<div class="strong">' + MP.esc(p.code) + ' · ' + MP.esc(p.name) + '</div>' +
        '<div class="sub">' + MP.esc(p.description || '—') + '</div></div><span class="chevron">›</span></div>';
    }).join('');
    var equipment = (d.equipment || []).map(function (e) {
      return '<div class="list-row"><div class="grow">' +
        '<div class="strong">' + MP.esc(e.name) + '</div>' +
        '<div class="sub mono">' + MP.esc(e.code || '—') + ' · 证书 ' + MP.esc(e.cert_no || '—') + '</div>' +
        '<div class="sub">证书有效期 ' + MP.esc(e.cert_valid_until || '—') + '</div></div></div>';
    }).join('');
    if (!d.total) return '<div class="card">' + MP.emptyBlock('没有找到匹配内容', '∅') + '</div>';
    return '<div class="count-tip">共 ' + d.total + ' 条结果</div>' +
      searchSection('标准物质', standards, (d.standards || []).length) +
      searchSection('批次', batches, (d.batches || []).length) +
      searchSection('任务', tasks, (d.tasks || []).length) +
      searchSection('检定项目', projects, (d.projects || []).length) +
      searchSection('配套设备', equipment, (d.equipment || []).length);
  }

  /* ================= 统计分析 ================= */
  MP.routes.stats = {
    render: function () {
      return MP.shellBack('统计分析', '<div id="stats-body">' + MP.loadingBlock() + '</div>');
    },
    mount: function () {
      MP.ui.stats = 1;
      var body = document.getElementById('stats-body');
      Promise.all([MP.api('/api/stats'), MP.api('/api/standards')]).then(function (arr) {
        MP.data.stats = { data: arr[0], items: (arr[1].items || []), tab: 'stock' };
        body.innerHTML = statsBody();
        bindStats();
      }).catch(function (err) {
        body.innerHTML = MP.errorBlock(err.message);
      });
    }
  };

  function statsBody() {
    var st = MP.data.stats;
    if (!st) return MP.loadingBlock();
    var s = st.data || {};
    var tabs = [
      { k: 'stock', t: '库存状况' }, { k: 'usage', t: '近30天用量' },
      { k: 'expire', t: '临期批次' }, { k: 'purchase', t: '采购建议' }
    ];
    var items = [];
    if (st.tab === 'stock') {
      var maxStock = 0;
      st.items.forEach(function (x) {
        maxStock = Math.max(maxStock, Number(x.available_qty) || 0, Number(x.min_stock) || 0);
      });
      items = st.items.map(function (x) {
        return {
          code: x.code, name: x.name, unit: x.unit, value: x.available_qty, tone: '',
          sub: '安全库存 ' + MP.fmtQty(x.min_stock) + ' ' + x.unit
        };
      });
      return statsKpis(s) + statsTabs(tabs, st.tab) + statsBars(items, maxStock);
    }
    if (st.tab === 'usage') {
      var cons = s.consumption || [];
      var maxUse = 0;
      cons.forEach(function (x) { maxUse = Math.max(maxUse, Number(x.qty) || 0); });
      items = cons.map(function (x) {
        return {
          code: x.code, name: x.name, unit: x.unit, value: x.qty, tone: '',
          sub: '已回库 ' + MP.fmtQty(x.returned_qty) + ' · 净耗 ' + MP.fmtQty(x.net_qty) + ' ' + x.unit
        };
      });
      return statsKpis(s) + statsTabs(tabs, st.tab) +
        statsBars(items, maxUse, '近 30 天没有领用或回库记录');
    }
    if (st.tab === 'expire') {
      var exp = s.expiring_batches || [];
      var maxExp = 0;
      exp.forEach(function (x) { maxExp = Math.max(maxExp, Number(x.current_qty) || 0); });
      items = exp.map(function (x) {
        return {
          code: x.code, name: x.name, unit: x.unit, value: x.current_qty, tone: 'warn',
          sub: '批次 ' + x.batch_no + ' · 有效期 ' + x.valid_until + ' · 剩余 ' + x.days_left + ' 天'
        };
      });
      return statsKpis(s) + statsTabs(tabs, st.tab) +
        statsBars(items, maxExp, '暂无临期批次');
    }
    var pur = s.purchase_suggestions || [];
    var maxPur = 0;
    pur.forEach(function (x) { maxPur = Math.max(maxPur, Number(x.suggested_qty) || 0); });
    items = pur.map(function (x) {
      return {
        code: x.code, name: x.name, unit: x.unit, value: x.suggested_qty, tone: '',
        sub: '可用 ' + MP.fmtQty(x.available_qty) + ' / 安全 ' + MP.fmtQty(x.min_stock) + ' · ' + x.reason
      };
    });
    return statsKpis(s) + statsTabs(tabs, st.tab) + statsBars(items, maxPur, '暂无采购建议');
  }

  function statsKpis(s) {
    return '<div class="kpi-grid">' +
      '<div class="kpi"><div class="kpi-label">标准物质种数</div><div class="kpi-val">' +
      MP.esc(s.standards_total || 0) + '<span class="unit">种</span></div></div>' +
      '<div class="kpi"><div class="kpi-label">可用库存合计</div><div class="kpi-val">' +
      MP.fmtQty(s.available_total) + '</div></div>' +
      '<div class="kpi"><div class="kpi-label">近30天领用单</div><div class="kpi-val">' +
      MP.esc(s.issue_order_count_30d || 0) + '<span class="unit">单</span></div></div>' +
      '<div class="kpi"><div class="kpi-label">近30天净耗</div><div class="kpi-val">' +
      MP.fmtQty(s.net_qty_30d) + '</div></div>' +
      '</div>' +
      '<div class="card mt"><div class="row between"><span class="sub">已过期库存合计</span>' +
      '<span class="sub">' + MP.fmtQty(s.expired_stock_total) + '</span></div>' +
      '<div class="row between" style="margin-top:6px"><span class="sub">临期预警阈值</span>' +
      '<span class="sub">' + MP.esc(s.threshold_days || 0) + ' 天</span></div></div>';
  }

  function statsTabs(tabs, active) {
    return '<div class="chips mt">' + tabs.map(function (t) {
      return '<div class="chip ' + (active === t.k ? 'on' : '') + '" data-act="stat-tab" data-k="' + t.k + '">' +
        t.t + '</div>';
    }).join('') + '</div>';
  }

  function bars(items, max, emptyText) {
    if (!items.length) return '<div class="card">' + MP.emptyBlock(emptyText || '暂无数据', '◫') + '</div>';
    return '<div class="card">' + items.map(function (x) {
      var pct = MP.pct(x.value, max);
      return '<div class="bar-row"><div class="bar-head">' +
        '<div><div class="bar-name">' + MP.esc(x.name) + '</div>' +
        '<div class="bar-code mono">' + MP.esc(x.code) + '</div></div>' +
        '<div class="bar-val">' + MP.fmtQty(x.value) + ' <span class="sub">' + MP.esc(x.unit || '') + '</span></div>' +
        '</div><div class="bar-track"><div class="bar-fill ' + (x.tone || '') + '" style="width:' + pct + '%"></div></div>' +
        (x.sub ? '<div class="bar-sub">' + MP.esc(x.sub) + '</div>' : '') + '</div>';
    }).join('') + '</div>';
  }

  function statsBars(items, max, emptyText) {
    var pg = MP.pageSlice(items, MP.ui.stats, 10);
    return bars(pg.items, max, emptyText) + MP.pager('stats', pg.page, items.length, 10);
  }
  MP.pagers.stats = function () {
    var body = document.getElementById('stats-body');
    if (body) {
      body.innerHTML = statsBody();
      bindStats();
    }
  };

  function bindStats() {
    var body = document.getElementById('stats-body');
    if (!body) return;
  }

  MP.actions['stat-tab'] = function (el) {
    if (!MP.data.stats) return;
    MP.data.stats.tab = el.getAttribute('data-k');
    MP.ui.stats = 1;
    var body = document.getElementById('stats-body');
    if (body) {
      body.innerHTML = statsBody();
      window.scrollTo(0, 0);
    }
  };

  /* ================= 系统设置 ================= */
  MP.routes.system = {
    render: function () {
      if (!MP.canManage()) {
        return MP.shellBack('系统设置', '<div class="card">' +
          MP.emptyBlock('当前账号无权查看系统设置', '⚠') + '</div>');
      }
      return MP.shellBack('系统设置', '<div id="system-body">' + MP.loadingBlock() + '</div>');
    },
    mount: function () {
      if (!MP.canManage()) return;
      var body = document.getElementById('system-body');
      MP.api('/api/system').then(function (d) {
        MP.data.system = d;
        body.innerHTML = systemBody(d);
        bindSystem();
      }).catch(function (err) {
        body.innerHTML = MP.errorBlock(err.message);
      });
    }
  };

  function systemBody(d) {
    var s = d.settings || {};
    var admin = MP.role() === 'ADMIN';
    var equip = (d.equipment || []).map(function (e) {
      var st = MP.EQUIP_STATUS[e.status] || { text: e.status || '—', tone: 'gray' };
      return '<div class="task-line"><div class="grow">' +
        '<div class="row between"><span class="strong">' + MP.esc(e.name) + '</span>' + MP.badge(st.text, st.tone) + '</div>' +
        '<div class="sub mono">' + MP.esc(e.code || '—') + ' · 证书 ' + MP.esc(e.cert_no || '—') + '</div>' +
        '<div class="sub">证书有效期 ' + MP.esc(e.cert_valid_until || '—') +
        (e.days_left !== null && e.days_left !== undefined ? ' · ' + MP.daysText(e.days_left) : '') + '</div>' +
        '</div></div>';
    }).join('');
    var projects = (d.projects || []).map(function (p) {
      return '<div class="task-line" style="align-items:flex-start"><div class="grow">' +
        '<div class="strong">' + MP.esc(p.code) + ' · ' + MP.esc(p.name) + '</div>' +
        '<div class="sub">' + MP.esc(p.description || '') + '</div>' +
        '<div class="sub">标准物质：' + MP.esc((p.requirements || []).map(function (r) {
          return r.code + '×' + MP.fmtQty(r.default_qty);
        }).join('、') || '未配置') + '</div>' +
        '<div class="sub">设备：' + MP.esc((p.equipment || []).join('、') || '未配置') + '</div>' +
        '</div></div>';
    }).join('');
    var users = (d.users || []).map(function (u) {
      return '<div class="task-line"><div class="grow">' +
        '<div class="row between"><span class="strong">' + MP.esc(u.display_name) + '</span>' +
        MP.badge(u.role_label || u.role, 'purple') + '</div>' +
        '<div class="sub mono">@' + MP.esc(u.username) + ' · ' + MP.esc(u.email || '—') + '</div>' +
        '<div class="sub">' + MP.esc(u.phone || '—') + ' · ' +
        (u.active ? '启用' : '停用') + '</div></div></div>';
    }).join('');
    var scraps = (d.scraps || []).map(function (r) {
      return '<div class="task-line"><div class="grow">' +
        '<div class="row between"><span class="strong">' + MP.esc(r.code) + '</span>' +
        '<span class="num">' + MP.fmtQty(r.qty) + ' ' + MP.esc(r.unit) + '</span></div>' +
        '<div class="sub">批次 ' + MP.esc(r.batch_no) + ' · ' + MP.esc(r.reason) + '</div>' +
        '<div class="sub">' + MP.esc(r.operator_name || '—') + ' · ' + MP.fmtTime(r.created_at) + '</div>' +
        '</div></div>';
    }).join('');
    var audit = (d.audit || []).slice(0, 30).map(function (a) {
      return '<div class="task-line"><div class="grow">' +
        '<div class="row between"><span class="strong" style="font-size:13px">' + MP.esc(a.action) + '</span>' +
        '<span class="sub num">' + MP.fmtTime(a.created_at) + '</span></div>' +
        '<div class="sub">' + MP.esc(a.username || '系统') + ' · ' + MP.esc(a.entity || '') +
        (a.entity_id ? ' #' + a.entity_id : '') + '</div>' +
        (a.detail ? '<div class="sub audit-detail">' + MP.esc(a.detail) + '</div>' : '') +
        '</div></div>';
    }).join('');

    return '<div class="card"><div class="card-head"><div class="section-title">预警与库存参数</div>' +
      (admin ? '' : MP.badge('只读', 'gray')) + '</div>' +
      '<form id="settings-form">' +
      '<div class="field"><label class="label">临期预警天数</label>' +
      '<input class="input" name="expire_warn_days" type="number" min="1" max="3650" value="' +
      MP.esc(s.expire_warn_days || '90') + '"' + (admin ? '' : ' disabled') + '></div>' +
      '<div class="field"><label class="label">默认安全库存</label>' +
      '<input class="input" name="default_min_stock" type="number" min="0" step="1" value="' +
      MP.esc(s.default_min_stock || '3') + '"' + (admin ? '' : ' disabled') + '></div>' +
      '<div class="field"><label class="label">每日自动扫描时间</label>' +
      '<input class="input" name="daily_scan_time" type="time" value="' +
      MP.esc(s.daily_scan_time || '08:00') + '"' + (admin ? '' : ' disabled') + '></div>' +
      (admin ? '<button class="btn primary block" type="submit">保存设置并重新扫描</button>' : '') +
      '</form></div>' +
      '<div class="card mt"><div class="section-title">配套设备</div>' +
      (equip || MP.emptyBlock('暂无配套设备', '▤')) + '</div>' +
      '<div class="card mt"><div class="section-title">检定项目</div>' +
      (projects || MP.emptyBlock('暂无检定项目', '◫')) + '</div>' +
      '<div class="card mt"><div class="section-title">用户与角色</div>' +
      '<div class="sub" style="margin-bottom:4px">演示账号密码均为 123456</div>' +
      (users || MP.emptyBlock('暂无用户', '☰')) + '</div>' +
      '<div class="card mt"><div class="section-title">报废记录</div>' +
      (scraps || MP.emptyBlock('暂无报废记录', '✕')) + '</div>' +
      '<div class="card mt"><div class="section-title">操作留痕（最近 30 条）</div>' +
      (audit || MP.emptyBlock('暂无操作留痕', '≡')) + '</div>';
  }

  function bindSystem() {
    var form = document.getElementById('settings-form');
    if (!form || MP.role() !== 'ADMIN') return;
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var fd = new FormData(form);
      var btn = form.querySelector('button[type="submit"]');
      if (btn) { btn.disabled = true; btn.textContent = '保存中…'; }
      try {
        await MP.api('/api/settings', {
          method: 'PUT',
          body: {
            expire_warn_days: fd.get('expire_warn_days'),
            default_min_stock: fd.get('default_min_stock'),
            daily_scan_time: fd.get('daily_scan_time')
          }
        });
        MP.toast('设置已保存');
        MP.render();
      } catch (err) {
        MP.toast(err.message || '保存失败');
        if (btn) { btn.disabled = false; btn.textContent = '保存设置并重新扫描'; }
      }
    });
  }

  /* ================= AI 助手 ================= */
  function asstState() {
    if (!MP.data.assistant) {
      MP.data.assistant = {
        messages: [{
          role: 'bot',
          text: '你好，我是平台智能助手。可以问我库存、用量、临期/过期、项目所需标准物质，或输入 “/” 查看全部指令。',
          suggestions: ['/帮助', '查库存低于2瓶的标准物质', '看近30天用量', '/跳转 预警']
        }],
        sending: false
      };
    }
    return MP.data.assistant;
  }

  MP.routes.assistant = {
    render: function () {
      asstState();
      return '<div class="topbar"><div class="back" data-act="back">‹</div>' +
        '<div class="bar-title">AI 智能助手</div><div class="bar-extra"></div></div>' +
        '<div class="page chat-page">' +
        '<div class="chat-wrap" id="chat-wrap">' + chatHtml(asstState()) + '</div>' +
        '<form class="chat-composer" id="chat-form">' +
        '<input id="chat-input" placeholder="问库存、用量、临期，或输入 / 指令" autocomplete="off">' +
        '<button class="btn primary" type="submit" id="chat-send">发送</button></form></div>';
    },
    mount: function () {
      var form = document.getElementById('chat-form');
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var input = document.getElementById('chat-input');
        var text = (input.value || '').trim();
        if (!text) return;
        input.value = '';
        sendAssistant(text);
      });
      scrollChat();
    }
  };

  function chatHtml(st) {
    return st.messages.map(function (m) {
      var inner = MP.esc(m.text || '');
      if (m.role === 'bot') {
        var cards = (m.cards || []).map(cardHtml).join('');
        var suggestions = (m.suggestions || []).length
          ? '<div class="suggestions">' + m.suggestions.map(function (s) {
            return '<span class="sugg" data-act="asst-suggest" data-text="' + MP.esc(s) + '">' + MP.esc(s) + '</span>';
          }).join('') + '</div>' : '';
        var pending = m.pending ? pendingHtml(m.pending) : '';
        var actions = (m.actions || []).map(function (a) {
          var nav = MP.mapWebPath(a.url);
          return nav ? '<span class="btn sm ghost" data-nav="' + nav + '">' + MP.esc(a.label) + '</span>' : '';
        }).join('');
        return '<div class="msg bot"><div class="bubble">' + inner +
          (actions ? '<div class="suggestions" style="margin-top:8px">' + actions + '</div>' : '') +
          (cards ? '<div class="cards">' + cards + '</div>' : '') +
          suggestions + pending + '</div></div>';
      }
      return '<div class="msg user"><div class="bubble">' + inner + '</div></div>';
    }).join('');
  }

  function cardHtml(c) {
    if (c.type === 'kpis') {
      return '<div class="mini-card">' + (c.items || []).map(function (it) {
        return '<div class="mini-row"><span class="k">' + MP.esc(it.label) + '</span>' +
          '<span class="v">' + MP.esc(it.value) + (it.hint ? ' <span class="sub">' + MP.esc(it.hint) + '</span>' : '') + '</span></div>';
      }).join('') + '</div>';
    }
    if (c.type === 'list') {
      return '<div class="mini-card">' +
        (c.title ? '<div class="sub strong" style="margin-bottom:3px">' + MP.esc(c.title) + '</div>' : '') +
        (c.items || []).map(function (it) {
          return '<div class="mini-row"><span class="k">' + MP.esc(it.title || '') +
            (it.subtitle ? ' · ' + MP.esc(it.subtitle) : '') + '</span>' +
            '<span class="v">' + MP.esc(it.value || '') + (it.badge ? ' ' + MP.esc(it.badge) : '') + '</span></div>';
        }).join('') + '</div>';
    }
    return '';
  }

  function pendingHtml(p) {
    var rows = (p.rows || []).map(function (r) {
      return '<div class="mini-row"><span class="k">' + MP.esc(r.label || r.k || r.name || '') + '</span>' +
        '<span class="v">' + MP.esc(r.value !== undefined ? r.value : (r.v !== undefined ? r.v : '')) + '</span></div>';
    }).join('');
    var warnings = (p.warnings || []).map(function (w) { return '<div class="sub warn-text">' + MP.esc(w) + '</div>'; }).join('');
    return '<div class="pending-card"><div class="pending-title">' + MP.esc(p.title || '确认办理') + '</div>' +
      rows + warnings + '<div class="row gap-sm" style="margin-top:8px">' +
      '<span class="btn sm ghost" data-act="asst-cancel" data-id="' + MP.esc(p.id) + '">取消</span>' +
      '<span class="btn sm primary" data-act="asst-confirm" data-id="' + MP.esc(p.id) + '">' +
      MP.esc(p.confirm_label || '确认') + '</span></div></div>';
  }

  function scrollChat() {
    setTimeout(function () {
      var wrap = document.getElementById('chat-wrap');
      if (wrap) wrap.scrollTop = wrap.scrollHeight;
      window.scrollTo(0, document.body.scrollHeight);
    }, 60);
  }

  function refreshChat() {
    var wrap = document.getElementById('chat-wrap');
    if (!wrap) return;
    wrap.innerHTML = chatHtml(asstState());
    scrollChat();
  }

  async function sendAssistant(text) {
    var st = asstState();
    if (st.sending) return;
    st.sending = true;
    st.messages.push({ role: 'user', text: text });
    refreshChat();
    try {
      var res = await MP.api('/api/assistant/chat', { method: 'POST', body: { message: text, context: {} } });
      st.messages.push({
        role: 'bot',
        text: res.reply || '',
        cards: res.cards || [],
        suggestions: res.suggestions || [],
        actions: res.actions || [],
        pending: res.pending || null
      });
      st.sending = false;
      refreshChat();
      if (res.navigate) {
        var nav = MP.mapWebPath(res.navigate);
        if (nav) setTimeout(function () { location.hash = nav; }, 550);
      }
    } catch (err) {
      st.sending = false;
      st.messages.push({ role: 'bot', text: err.message || '助手处理失败，请重试' });
      refreshChat();
    }
  }

  MP.actions['asst-suggest'] = function (el) {
    sendAssistant(el.getAttribute('data-text') || '');
  };

  MP.actions['asst-confirm'] = async function (el) {
    var id = el.getAttribute('data-id');
    var st = asstState();
    try {
      var res = await MP.api('/api/assistant/actions/' + encodeURIComponent(id) + '/confirm', { method: 'POST', body: {} });
      st.messages.forEach(function (m) { m.pending = null; });
      st.messages.push({
        role: 'bot',
        text: res.reply || '已办理',
        cards: res.cards || [],
        suggestions: res.suggestions || [],
        actions: res.actions || [],
        pending: res.pending || null
      });
      refreshChat();
    } catch (err) {
      MP.toast(err.message || '确认失败');
    }
  };

  MP.actions['asst-cancel'] = async function (el) {
    var id = el.getAttribute('data-id');
    var st = asstState();
    try {
      var res = await MP.api('/api/assistant/actions/' + encodeURIComponent(id) + '/cancel', { method: 'POST', body: {} });
      st.messages.forEach(function (m) { m.pending = null; });
      st.messages.push({ role: 'bot', text: res.reply || '已取消' });
      refreshChat();
    } catch (err) {
      MP.toast(err.message || '取消失败');
    }
  };
})();

/* 移动端 H5 启动入口。 */
(function () {
  'use strict';
  var MP = window.MP;
  if (!MP) return;
  MP.boot();
})();


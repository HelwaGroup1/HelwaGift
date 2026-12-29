(function (global) {
  'use strict';

  const DEFAULT_API_URL = '';
  const DEFAULT_LOGOUT_URL = 'https://monoarfadam-bmi.github.io/Helwa_Group/';
  const DEFAULT_GITHUB_BASE = ''; // opsional, misal: 'https://helwagroup1.github.io/HelwaGift/'

  const HELWA_NAV_ITEMS = [
    { id: 'home',      label: '⌂ Home',      pwa: './index.html',        gasPage: 'home',            roles: ['admin', 'spv', 'cashier', 'staff'] },
    { id: 'dashboard', label: '◔ Dashboard', pwa: './dashboardpwa.html', gasPage: 'dashboard',       roles: ['admin', 'spv', 'cashier', 'staff'] },
    { id: 'aruskas',   label: '▥ Arus Kas',  pwa: './aruskaspwa.html',   gasPage: 'aruskas',         roles: ['admin', 'spv'] },
    { id: 'labarugi',  label: '⚖ Laba Rugi', pwa: './labarugipwa.html',  gasPage: 'labarugi',        roles: ['admin'] },
    { id: 'neraca',    label: '◫ Neraca',    pwa: './neracapwa.html',    gasPage: 'neraca',          roles: ['admin'] },
    { id: 'mutasi',    label: '▤ Mutasi',    pwa: './mutasipwa.html',    gasPage: 'mutasihelwamart', roles: ['admin', 'spv', 'cashier', 'staff'] },
    { id: 'useradd',   label: '👤 UserAdd',  pwa: './useraddpwa.html',   gasPage: 'useradd',         roles: ['admin'] }
  ];

  function normalizeRole(role) {
    const s = String(role || '').trim().toLowerCase().replace(/[^a-z]/g, '');
    if (s === 'admin' || s === 'administrator' || s === 'owner') return 'admin';
    if (s === 'spv' || s === 'supervisor' || s === 'picfinance') return 'spv';
    if (s === 'cashier' || s === 'cahsier' || s === 'kasir') return 'cashier';
    return 'staff';
  }

  function isGasContext() {
    try {
      if (/script\.google\.com|googleusercontent\.com/i.test(global.location.hostname || '')) return true;
      if (global.google && global.google.script && global.google.script.run) return true;
    } catch (_) {}
    return false;
  }

  function getToken() {
    try {
      const q = new URLSearchParams(global.location.search || '');
      const t = (q.get('token') || '').trim();
      if (t) {
        sessionStorage.setItem('helwa_token', t);
        localStorage.setItem('helwa_token', t);
        return t;
      }
    } catch (_) {}
    try {
      return (sessionStorage.getItem('helwa_token') || localStorage.getItem('helwa_token') || '').trim();
    } catch (_) {
      return '';
    }
  }

  function getRole(serverRole) {
    try {
      const q = new URLSearchParams(global.location.search || '');
      const r = (q.get('role') || '').trim();
      if (r) {
        sessionStorage.setItem('helwa_role', r);
        return normalizeRole(r);
      }
    } catch (_) {}
    try {
      const raw = sessionStorage.getItem('helwa_user') || localStorage.getItem('helwa_user');
      if (raw) {
        const u = JSON.parse(raw);
        if (u && (u.roleKey || u.role)) return normalizeRole(u.roleKey || u.role);
      }
    } catch (_) {}
    try {
      const saved = sessionStorage.getItem('helwa_role') || localStorage.getItem('helwa_role');
      if (saved) return normalizeRole(saved);
    } catch (_) {}
    return normalizeRole(serverRole || 'staff');
  }

  function getGasExecUrl(appUrl) {
    const raw = String(appUrl || global.HELWA_API_URL || localStorage.getItem('helwa_api_url') || DEFAULT_API_URL || '').trim();
    const m = String(raw || global.location.href || '').match(
      /(https:\/\/script\.google\.com\/(?:a\/macros\/[^/]+\/)?macros\/s\/[^/?#]+\/(?:exec|dev))/i
    );
    const execUrl = m && m[1] ? m[1] : (/^https:\/\/script\.google\.com\//i.test(raw) ? raw : '');
    if (execUrl) {
      try { localStorage.setItem('helwa_api_url', execUrl); } catch (_) {}
    }
    return execUrl;
  }

  function resolveGithubPwaUrl(item, opts) {
    const token = getToken();
    const cfg = opts || {};
    const base = String(cfg.githubBase || global.HELWA_GITHUB_BASE || localStorage.getItem('helwa_github_base') || DEFAULT_GITHUB_BASE || '').trim();
    let url = item.pwa;

    if (base && /^\.\//.test(url)) {
      const cleanBase = base.endsWith('/') ? base : base + '/';
      url = cleanBase + url.slice(2);
    }

    if (token) {
      const sep = url.indexOf('?') === -1 ? '?' : '&';
      url = `${url}${sep}token=${encodeURIComponent(token)}`;
    }
    return url;
  }

  function buildGasFallbackUrl(item, opts) {
    const token = getToken();
    const gasUrl = getGasExecUrl(opts && opts.appUrl);
    if (!gasUrl) return '';
    const sep = gasUrl.indexOf('?') === -1 ? '?' : '&';
    return `${gasUrl}${sep}page=${encodeURIComponent(item.gasPage)}${token ? '&token=' + encodeURIComponent(token) : ''}`;
  }

  function buildItemHref(item, opts) {
    const cfg = opts || {};
    const gasUrl = buildGasFallbackUrl(item, cfg);
    const githubUrl = resolveGithubPwaUrl(item, cfg);
    if (cfg.preferGas === true || (cfg.preferGas !== false && isGasContext() && gasUrl)) {
      return gasUrl || githubUrl || item.pwa;
    }
    return githubUrl || gasUrl || item.pwa;
  }

  function navigateTop(url) {
    if (!url) return;
    try {
      if (global.top && global.top !== global.self) {
        global.top.location.href = url;
        return;
      }
    } catch (_) {}
    global.location.href = url;
  }

  async function navigateWithFallback(item, opts) {
    const cfg = opts || {};
    const githubUrl = resolveGithubPwaUrl(item, cfg);
    const gasUrl = buildGasFallbackUrl(item, cfg);
    const primaryUrl = buildItemHref(item, cfg);

    if (global.navigator && global.navigator.onLine === false) {
      navigateTop(primaryUrl);
      return;
    }

    if (primaryUrl === gasUrl) {
      navigateTop(gasUrl);
      return;
    }

    try {
      const res = await fetch(githubUrl, { method: 'GET', cache: 'no-store' });
      if (res.ok) {
        navigateTop(githubUrl);
        return;
      }
    } catch (_) {}

    navigateTop(gasUrl || githubUrl);
  }

  function isAllowed(itemId, roleKey) {
    const item = HELWA_NAV_ITEMS.find(x => x.id === itemId);
    if (!item) return false;
    return item.roles.includes(normalizeRole(roleKey));
  }

  function renderMenu(opts) {
    const cfg = opts || {};
    const activeId = cfg.activeId || '';
    const roleKey = getRole(cfg.serverRole);

    if (cfg.appUrl) getGasExecUrl(cfg.appUrl);

    const badge = document.getElementById('roleBadge');
    if (badge) badge.textContent = 'Role: ' + roleKey.toUpperCase();

    const containers = document.querySelectorAll('[data-helwa-nav]');
    containers.forEach(nav => {
      nav.innerHTML = '';
      HELWA_NAV_ITEMS.forEach(item => {
        if (!item.roles.includes(roleKey)) return;
        const a = document.createElement('a');
        a.className = 'menu-item' + (item.id === activeId ? ' active' : '');
        a.id = 'link' + item.id.charAt(0).toUpperCase() + item.id.slice(1);
        a.href = buildItemHref(item, cfg);
        a.target = '_top';
        a.dataset.navSource = isGasContext() ? 'apps-script' : 'helwa-nav';
        a.textContent = item.label;

        a.addEventListener('click', function (ev) {
          const gasUrl = buildGasFallbackUrl(item, cfg);
          if (!gasUrl || isGasContext()) return;
          ev.preventDefault();
          navigateWithFallback(item, cfg);
        });

        nav.appendChild(a);
      });
    });

    return roleKey;
  }

  function enforcePageAccess(pageId, opts) {
    const cfg = opts || {};
    const roleKey = renderMenu(cfg);
    if (isAllowed(pageId, roleKey)) return true;

    const fallback = HELWA_NAV_ITEMS.find(x => x.id === 'mutasi') || HELWA_NAV_ITEMS[0];
    const targetUrl = buildItemHref(fallback, cfg);
    if (typeof cfg.onDenied === 'function') cfg.onDenied(roleKey, targetUrl);
    setTimeout(() => {
      navigateWithFallback(fallback, cfg);
    }, 350);
    return false;
  }

  function logout(logoutUrl) {
    const tok = getToken();
    const dest = (logoutUrl || localStorage.getItem('helwa_logout_url') || DEFAULT_LOGOUT_URL).trim();
    try {
      sessionStorage.removeItem('helwa_token');
      sessionStorage.removeItem('helwa_role');
      sessionStorage.removeItem('helwa_user');
      localStorage.removeItem('helwa_token');
      localStorage.removeItem('helwa_user');
    } catch (_) {}
    const finish = () => navigateTop(dest);
    const runner = (global.google && google.script && google.script.run) ? google.script.run : null;
    if (runner && typeof runner.logout === 'function') runner.withSuccessHandler(finish).withFailureHandler(finish).logout(tok);
    else finish();
  }

  global.HelwaNav = {
    items: HELWA_NAV_ITEMS,
    normalizeRole,
    isGasContext,
    getToken,
    getRole,
    isAllowed,
    renderMenu,
    enforcePageAccess,
    navigateWithFallback,
    logout
  };
})(window);

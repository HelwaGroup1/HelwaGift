(function (global) {
  'use strict';

  const DEFAULT_API_URL = '';
  const DEFAULT_LOGOUT_URL = 'https://helwagroup1.github.io/HelwaGift/';
  const DEFAULT_GITHUB_BASE = 'https://helwagroup1.github.io/HelwaGift/';
  const MOBILE_STYLE_ID = 'helwa-nav-mobile-style';

  // Satu tempat untuk mengubah label, ikon, path PWA, nama page GAS, dan hak akses role
  const HELWA_NAV_ITEMS = [
    { id: 'home',      label: '⌂ Home',      pwa: './index.html',        gasPage: 'index',     roles: ['admin', 'spv', 'cashier', 'staff'] },
    { id: 'dashboard', label: '◔ Dashboard', pwa: './dashboardpwa.html', gasPage: 'dashboard', roles: ['admin', 'spv', 'cashier', 'staff'], pwaOnly: true },
    { id: 'aruskas',   label: '▥ Arus Kas',  pwa: './aruskaspwa.html',   gasPage: 'aruskas',   roles: ['admin', 'spv'] },
    { id: 'labarugi',  label: '⚖ Laba Rugi', pwa: './labarugipwa.html',  gasPage: 'labarugi',  roles: ['admin'] },
    { id: 'neraca',    label: '◫ Neraca',    pwa: './neracapwa.html',    gasPage: 'neraca',    roles: ['admin'] },
    { id: 'mutasi',    label: '▤ Mutasi',    pwa: './mutasipwa.html',    gasPage: 'mutasi',    roles: ['admin', 'spv', 'cashier', 'staff'] },
    { id: 'useradd',   label: '👤 UserAdd',  pwa: './useraddpwa.html',   gasPage: 'useradd',   roles: ['admin'] }
  ];

  function normalizeRole(role) {
    const s = String(role || '').trim().toLowerCase().replace(/[^a-z]/g, '');
    if (s === 'admin' || s === 'administrator' || s === 'owner' || s === 'superadmin') return 'admin';
    if (s === 'spv' || s === 'supervisor' || s === 'picfinance' || s === 'finance') return 'spv';
    if (s === 'cashier' || s === 'cahsier' || s === 'kasir') return 'cashier';
    return 'staff';
  }

  function normalizePageKey(key) {
    const k = String(key || '').trim().toLowerCase().replace(/pwa$/, '');
    if (k === 'mutasihelwamart' || k === 'mutasi_helwamart') return 'mutasi';
    if (k === 'index') return 'home';
    return k;
  }

  function isGithubPagesContext() {
    try {
      return /github\.io$/i.test(String(global.location.hostname || ''));
    } catch (_) {
      return false;
    }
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
        const norm = normalizeRole(r);
        sessionStorage.setItem('helwa_role', norm);
        localStorage.setItem('helwa_role', norm);
        return norm;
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

  function getAllowedPages() {
    try {
      const raw = sessionStorage.getItem('helwa_allowed_pages') || localStorage.getItem('helwa_allowed_pages');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.map(x => normalizePageKey(x)).filter(Boolean)
        : [];
    } catch (_) {
      return [];
    }
  }

  function getGasExecUrl(appUrl) {
    if (isGithubPagesContext()) return '';
    const raw = String(global.HELWA_API_URL || localStorage.getItem('helwa_api_url') || appUrl || DEFAULT_API_URL || '').trim();
    const m = String(global.location.href || document.referrer || raw).match(
      /(https:\/\/script\.google\.com\/(?:a\/macros\/[^/]+\/)?macros\/s\/[^/?#]+\/(?:exec|dev))/i
    );
    if (m && m[1]) return m[1];
    return /^https:\/\/script\.google\.com\//i.test(raw) ? raw : '';
  }

  function isGasContext(appUrl) {
    if (isGithubPagesContext()) return false;
    const hasRunner = Boolean(global.google && global.google.script && global.google.script.run);
    return hasRunner || Boolean(getGasExecUrl(appUrl));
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
    if (!item || item.pwaOnly) return '';
    const token = getToken();
    const gasUrl = getGasExecUrl(opts && opts.appUrl);
    if (!gasUrl) return '';
    const sep = gasUrl.indexOf('?') === -1 ? '?' : '&';
    return `${gasUrl}${sep}page=${encodeURIComponent(item.gasPage)}${token ? '&token=' + encodeURIComponent(token) : ''}`;
  }

  function buildItemHref(item, opts) {
    const cfg = opts || {};
    if (cfg.preferGas && !isGithubPagesContext()) {
      return buildGasFallbackUrl(item, cfg) || resolveGithubPwaUrl(item, cfg) || item.pwa;
    }
    const githubUrl = resolveGithubPwaUrl(item, cfg);
    if (githubUrl) return githubUrl;
    return buildGasFallbackUrl(item, cfg) || item.pwa;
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
    const githubUrl = resolveGithubPwaUrl(item, opts);
    if (!item || item.pwaOnly || isGithubPagesContext()) {
      navigateTop(githubUrl || item.pwa);
      return;
    }

    const gasUrl = buildGasFallbackUrl(item, opts);

    if (global.navigator && global.navigator.onLine === false) {
      navigateTop(githubUrl || gasUrl);
      return;
    }

    try {
      const res = await fetch(githubUrl, { method: 'GET', cache: 'no-store' });
      if (res.ok) {
        navigateTop(githubUrl);
        return;
      }
      if (gasUrl) {
        navigateTop(gasUrl);
        return;
      }
    } catch (_) {
      if (gasUrl) {
        navigateTop(gasUrl);
        return;
      }
    }

    navigateTop(githubUrl);
  }

  function isItemPermitted(item, roleKey, allowedPages) {
    if (!item) return false;
    const normRole = normalizeRole(roleKey);
    const roleAllows = item.roles.includes(normRole);

    const rawPages = Array.isArray(allowedPages) && allowedPages.length ? allowedPages : getAllowedPages();
    const normPages = rawPages.map(normalizePageKey).filter(Boolean);

    // Role wajib tetap dihormati; jika ada allowedPages yang valid, pakai irisan agar mutasi tidak hilang karena cache lama
    if (normPages.length) {
      if (item.id === 'mutasi' && (normRole === 'admin' || normRole === 'spv' || normRole === 'cashier' || normRole === 'staff')) {
        return true;
      }
      return roleAllows && normPages.includes(item.id);
    }
    return roleAllows;
  }

  function isAllowed(itemId, roleKey, allowedPages) {
    const key = normalizePageKey(itemId);
    const item = HELWA_NAV_ITEMS.find(x => x.id === key);
    if (!item) return false;
    return isItemPermitted(item, roleKey, allowedPages);
  }

  function ensureMobileBottomNavStyles() {
    if (typeof document === 'undefined') return;
    if (document.getElementById(MOBILE_STYLE_ID)) return;

    const style = document.createElement('style');
    style.id = MOBILE_STYLE_ID;
    style.textContent = `
      @media (max-width: 1180px), (hover: none) and (pointer: coarse) {
        html.helwa-nav-lock,
        html.helwa-nav-lock body {
          overflow-x: clip;
        }

        html,
        body.helwa-has-bottom-nav {
          padding-bottom: calc(88px + env(safe-area-inset-bottom, 0px)) !important;
        }

        .helwa-bottom-nav,
        [data-helwa-nav].helwa-bottom-nav,
        nav.helwa-bottom-nav {
          position: fixed !important;
          left: 0 !important;
          right: 0 !important;
          bottom: 0 !important;
          top: auto !important;
          z-index: 2147483647 !important;
          display: flex !important;
          flex-direction: row !important;
          flex-wrap: nowrap !important;
          align-items: center !important;
          justify-content: flex-start !important;
          gap: 6px !important;
          width: auto !important;
          max-width: 100% !important;
          height: auto !important;
          min-height: 56px !important;
          margin: 0 !important;
          padding: 8px 10px calc(8px + env(safe-area-inset-bottom, 0px)) !important;
          background: linear-gradient(180deg, #0f3573 0%, #092352 100%) !important;
          -webkit-backdrop-filter: blur(12px);
          backdrop-filter: blur(12px);
          border-top: 1px solid rgba(255, 255, 255, 0.16) !important;
          box-shadow: 0 -6px 20px rgba(5, 20, 48, 0.28) !important;
          overflow-x: auto !important;
          overflow-y: hidden !important;
          -webkit-overflow-scrolling: touch;
          overscroll-behavior-x: contain;
          scrollbar-width: none;
          transform: translate3d(0, 0, 0) !important;
          will-change: transform;
          contain: layout style;
        }

        .helwa-bottom-nav::-webkit-scrollbar {
          display: none;
        }

        .helwa-bottom-nav .menu-item {
          flex: 0 0 auto !important;
          display: inline-flex !important;
          align-items: center !important;
          justify-content: center !important;
          white-space: nowrap !important;
          padding: 8px 12px !important;
          border-radius: 10px !important;
          font-size: 12px !important;
          line-height: 1.2 !important;
          text-decoration: none !important;
          color: rgba(255, 255, 255, 0.88) !important;
          background: rgba(255, 255, 255, 0.06) !important;
          opacity: 1 !important;
        }

        .helwa-bottom-nav .menu-item:hover,
        .helwa-bottom-nav .menu-item:focus-visible {
          color: #ffffff !important;
          background: rgba(255, 255, 255, 0.16) !important;
        }

        .helwa-bottom-nav .menu-item.active {
          color: #ffffff !important;
          background: rgba(255, 255, 255, 0.24) !important;
          font-weight: 600 !important;
          box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.28) !important;
        }
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  function isMobileOrTabletViewport() {
    if (typeof global.matchMedia !== 'function') return false;
    return global.matchMedia('(max-width: 1180px), (hover: none) and (pointer: coarse)').matches;
  }

  function portalNavToBodyIfNeeded(nav, enabled) {
    if (!enabled || typeof document === 'undefined' || !document.body || !nav) return;

    if (!nav.dataset.helwaOrigParent) {
      nav.dataset.helwaOrigParent = '1';
      nav.__helwaOrigParent = nav.parentElement;
      nav.__helwaOrigNext = nav.nextSibling;
    }

    if (isMobileOrTabletViewport()) {
      nav.classList.add('helwa-bottom-nav');
      if (nav.parentElement !== document.body) {
        document.body.appendChild(nav);
      }
    } else {
      nav.classList.remove('helwa-bottom-nav');
      const origParent = nav.__helwaOrigParent;
      if (origParent && origParent.isConnected && nav.parentElement !== origParent) {
        const next = nav.__helwaOrigNext;
        if (next && next.parentNode === origParent) origParent.insertBefore(nav, next);
        else origParent.appendChild(nav);
      }
    }
  }

  function centerActiveItemHorizontally(nav) {
    if (!nav) return;
    const activeEl = nav.querySelector('.menu-item.active');
    if (!activeEl) return;
    const targetLeft = activeEl.offsetLeft - (nav.clientWidth - activeEl.offsetWidth) / 2;
    nav.scrollLeft = Math.max(0, targetLeft);
  }

  function syncBottomNavSpacing(containers) {
    if (typeof document === 'undefined' || !document.body) return;
    const isMobile = isMobileOrTabletViewport();
    const hasNav = isMobile && containers.some(nav => nav && nav.children && nav.children.length > 0);
    document.documentElement.classList.toggle('helwa-nav-lock', hasNav);
    document.body.classList.toggle('helwa-has-bottom-nav', hasNav);
  }

  let trackedContainers = [];
  let portalEnabledGlobal = true;
  let listenersBound = false;

  function refreshBottomNavViewport() {
    if (typeof document === 'undefined') return;
    trackedContainers = trackedContainers.filter(nav => nav && nav.isConnected);
    trackedContainers.forEach(nav => {
      portalNavToBodyIfNeeded(nav, portalEnabledGlobal);
      centerActiveItemHorizontally(nav);
    });
    syncBottomNavSpacing(trackedContainers);
  }

  function bindViewportListeners() {
    if (listenersBound || typeof global.addEventListener !== 'function') return;
    listenersBound = true;
    global.addEventListener('resize', refreshBottomNavViewport, { passive: true });
    global.addEventListener('orientationchange', refreshBottomNavViewport, { passive: true });
    if (global.visualViewport) {
      global.visualViewport.addEventListener('resize', refreshBottomNavViewport, { passive: true });
    }
  }

  function renderMenu(opts) {
    const cfg = opts || {};
    const activeId = normalizePageKey(cfg.activeId || cfg.pageKey || '');
    const roleKey = normalizeRole(cfg.serverRole || cfg.role || getRole(cfg.serverRole));
    const allowedPages = Array.isArray(cfg.allowedPages) && cfg.allowedPages.length
      ? cfg.allowedPages.map(normalizePageKey).filter(Boolean)
      : getAllowedPages();
    const portalBottomNav = cfg.portalBottomNav !== false;
    portalEnabledGlobal = portalBottomNav;

    ensureMobileBottomNavStyles();
    bindViewportListeners();

    const badge = document.getElementById('roleBadge');
    if (badge) badge.textContent = 'Role: ' + roleKey.toUpperCase();

    const explicit = cfg.container || cfg.el;
    const containers = explicit
      ? [explicit]
      : Array.from(document.querySelectorAll('[data-helwa-nav]'));

    containers.forEach(nav => {
      if (!nav) return;
      nav.classList.add('helwa-nav');
      if (portalBottomNav && isMobileOrTabletViewport()) nav.classList.add('helwa-bottom-nav');
      else nav.classList.remove('helwa-bottom-nav');
      nav.setAttribute('data-helwa-nav-ready', '1');
      portalNavToBodyIfNeeded(nav, portalBottomNav);

      nav.innerHTML = '';
      HELWA_NAV_ITEMS.forEach(item => {
        if (!isItemPermitted(item, roleKey, allowedPages)) return;

        const a = document.createElement('a');
        a.className = 'menu-item' + (item.id === activeId ? ' active' : '');
        a.id = 'link' + item.id.charAt(0).toUpperCase() + item.id.slice(1);
        a.dataset.navId = item.id;
        a.href = buildItemHref(item, cfg);
        a.target = '_top';
        a.textContent = item.label;

        a.addEventListener('click', function (ev) {
          if (item.pwaOnly || isGithubPagesContext()) return;
          const gasUrl = buildGasFallbackUrl(item, cfg);
          if (!gasUrl) return;
          ev.preventDefault();
          navigateWithFallback(item, cfg);
        });

        nav.appendChild(a);
      });

      centerActiveItemHorizontally(nav);
      if (!trackedContainers.includes(nav)) trackedContainers.push(nav);
    });

    syncBottomNavSpacing(containers);
    return roleKey;
  }

  function enforcePageAccess(pageId, opts) {
    const cfg = opts || {};
    const key = normalizePageKey(pageId);
    const roleKey = renderMenu({ ...cfg, activeId: cfg.activeId || key });
    if (isAllowed(key, roleKey, cfg.allowedPages)) return true;

    const fallback = HELWA_NAV_ITEMS.find(x => x.id === 'mutasi' && x.id !== key)
      || HELWA_NAV_ITEMS.find(x => x.id !== key)
      || HELWA_NAV_ITEMS[0];
    const targetUrl = buildItemHref(fallback, cfg);
    if (typeof cfg.onDenied === 'function') cfg.onDenied(roleKey, targetUrl);
    if (fallback && fallback.id !== key) {
      setTimeout(() => {
        navigateWithFallback(fallback, cfg);
      }, 350);
    }
    return false;
  }

  function logout(logoutUrl) {
    const tok = getToken();
    const dest = (logoutUrl || localStorage.getItem('helwa_logout_url') || DEFAULT_LOGOUT_URL).trim();
    try {
      ['helwa_token', 'helwa_role', 'helwa_user', 'helwa_allowed_pages'].forEach(k => {
        sessionStorage.removeItem(k);
        localStorage.removeItem(k);
      });
    } catch (_) {}
    const finish = () => navigateTop(dest);
    const runner = (global.google && google.script && google.script.run) ? google.script.run : null;
    if (runner && typeof runner.logout === 'function') runner.withSuccessHandler(finish).withFailureHandler(finish).logout(tok);
    else finish();
  }

  global.HelwaNav = {
    items: HELWA_NAV_ITEMS,
    normalizeRole,
    getToken,
    getRole,
    getAllowedPages,
    isGasContext,
    isAllowed,
    canAccessPage: isAllowed,
    renderMenu,
    enforcePageAccess,
    navigateWithFallback,
    logout
  };
})(window);

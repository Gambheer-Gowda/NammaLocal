import { t, initI18n, toggleLanguage } from './i18n.js';
import { getCurrentAuth, logoutUser, getDashboardPath, resolvePage } from '../auth/auth.js';

if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
  import('https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js').catch(() => {});
}

export function setAlert(el, message, type = 'error') {
  if (!el) return;
  if (!message) {
    el.hidden = true;
    el.textContent = '';
    el.className = 'alert';
    return;
  }
  el.textContent = message;
  el.className = `alert alert-${type}`;
  el.hidden = false;
}

export function setButtonLoading(btn, isLoading, loadingText, defaultText) {
  if (!btn) return;
  btn.disabled = isLoading;
  btn.textContent = isLoading ? loadingText : defaultText;
}

export function initPasswordToggles(root = document) {
  const toggles = root.querySelectorAll('.password-toggle');
  for (const btn of toggles) {
    const targetId = btn.getAttribute('aria-controls');
    const input = targetId ? document.getElementById(targetId) : null;
    if (!input) continue;

    const syncLabel = () => {
      const shown = input.type === 'text';
      btn.setAttribute('aria-pressed', String(shown));
      btn.textContent = shown ? t('auth.hidePassword', 'Hide') : t('auth.showPassword', 'Show');
    };

    syncLabel();
    btn.addEventListener('click', () => {
      input.type = input.type === 'password' ? 'text' : 'password';
      syncLabel();
    });
    document.addEventListener('languagechange', syncLabel);
  }
}

function createNavLink(href, labelKey, isCurrent = false) {
  const li = document.createElement('li');
  const a = document.createElement('a');
  a.className = 'nav-link';
  a.href = href;
  a.setAttribute('data-i18n', labelKey);
  a.textContent = t(labelKey);
  if (isCurrent) {
    a.setAttribute('aria-current', 'page');
  }
  li.appendChild(a);
  return li;
}

function setupResponsiveNav(header, inner, menu) {
  let isWide = false;
  let lastCollapsedWidth = 0;

  const measure = () => {
    const currentWidth = header.clientWidth;
    if (!isWide && currentWidth <= lastCollapsedWidth) {
      return;
    }

    const wasOpen = !isWide && menu.matches(':popover-open');
    header.classList.add('is-measuring', 'is-wide');
    menu.removeAttribute('popover');

    const fits = inner.scrollWidth <= inner.clientWidth;

    if (fits) {
      isWide = true;
    } else {
      isWide = false;
      lastCollapsedWidth = currentWidth;
      header.classList.remove('is-wide');
      menu.setAttribute('popover', 'auto');
      if (wasOpen && typeof menu.showPopover === 'function') {
        menu.showPopover();
      }
    }

    requestAnimationFrame(() => {
      header.classList.remove('is-measuring');
    });
  };

  const observer = new ResizeObserver(measure);
  observer.observe(header);
  observer.observe(menu);
  measure();
}

const THEME_STORAGE_KEY = 'lbp_theme';

export function getTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage access errors
  }
  return 'light';
}

export function applyTheme(theme) {
  const next = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = next;
  if (document.body) {
    document.body.dataset.theme = next;
  }
  try {
    localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // Ignore storage access errors
  }
  document.dispatchEvent(new CustomEvent('themechange', { detail: { theme: next } }));
  return next;
}

function ensureAmbientMesh() {
  if (!document.body || document.querySelector('.cb-mesh')) return;
  const mesh = document.createElement('div');
  mesh.className = 'cb-mesh';
  mesh.setAttribute('aria-hidden', 'true');
  mesh.append(document.createElement('i'), document.createElement('i'), document.createElement('i'));
  document.body.prepend(mesh);
}

let spotlightInit = false;

function initSpotlightCards() {
  if (spotlightInit) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  spotlightInit = true;
  let rafId = 0;
  let lastX = -999;
  let lastY = -999;

  document.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    lastX = e.clientX;
    lastY = e.clientY;
    if (rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      const rootStyle = document.documentElement.style;
      rootStyle.setProperty('--x', lastX.toFixed(2));
      rootStyle.setProperty('--xp', (lastX / Math.max(1, window.innerWidth)).toFixed(2));
      rootStyle.setProperty('--y', lastY.toFixed(2));
      rootStyle.setProperty('--yp', (lastY / Math.max(1, window.innerHeight)).toFixed(2));
    });
  }, { passive: true });
}

export async function initNavbar(activeKey = '') {
  await initI18n();
  applyTheme(getTheme());
  ensureAmbientMesh();
  initSpotlightCards();

  const root = document.getElementById('navbar-root');
  if (!root) return null;

  const auth = await getCurrentAuth();

  const render = () => {
    root.textContent = '';

    const header = document.createElement('header');
    header.className = 'site-header';

    const inner = document.createElement('div');
    inner.className = 'header-inner';

    const logo = document.createElement('a');
    logo.className = 'site-logo';
    logo.href = resolvePage('index.html');

    const logoMark = document.createElement('span');
    logoMark.className = 'site-logo-mark';
    logoMark.setAttribute('aria-hidden', 'true');
    logoMark.textContent = t('app.shortName', 'LBP');

    const logoText = document.createElement('span');
    logoText.setAttribute('data-i18n', 'app.name');
    logoText.textContent = t('app.name', 'Local Business Portal');

    logo.append(logoMark, logoText);

    const actions = document.createElement('div');
    actions.className = 'header-actions';

    const themeBtn = document.createElement('button');
    themeBtn.type = 'button';
    themeBtn.id = 'nav-theme-toggle';
    themeBtn.className = 'lang-toggle';
    const syncThemeBtn = () => {
      const dark = getTheme() === 'dark';
      const key = dark ? 'nav.themeLight' : 'nav.themeDark';
      themeBtn.setAttribute('aria-pressed', String(dark));
      themeBtn.setAttribute('data-i18n', key);
      themeBtn.textContent = t(key, dark ? 'Light' : 'Dark');
    };
    syncThemeBtn();
    themeBtn.addEventListener('click', () => {
      const next = getTheme() === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      syncThemeBtn();
    });
    document.addEventListener('themechange', syncThemeBtn);

    const langBtn = document.createElement('button');
    langBtn.type = 'button';
    langBtn.className = 'lang-toggle';
    langBtn.setAttribute('data-i18n', 'nav.langSwitchLabel');
    langBtn.textContent = t('nav.langSwitchLabel', 'ಕನ್ನಡ');
    langBtn.addEventListener('click', () => {
      toggleLanguage();
    });

    const nav = document.createElement('nav');
    nav.className = 'site-nav';
    nav.setAttribute('aria-label', 'Primary');

    const menuBtn = document.createElement('button');
    menuBtn.type = 'button';
    menuBtn.className = 'menu-button';
    menuBtn.setAttribute('popovertarget', 'site-menu');
    menuBtn.setAttribute('popovertargetaction', 'toggle');
    menuBtn.setAttribute('aria-controls', 'site-menu');

    const menuLabel = document.createElement('span');
    menuLabel.setAttribute('data-i18n', 'nav.menu');
    menuLabel.textContent = t('nav.menu', 'Menu');
    menuBtn.appendChild(menuLabel);

    const menu = document.createElement('ul');
    menu.id = 'site-menu';
    menu.className = 'site-menu';
    menu.setAttribute('popover', 'auto');

    menu.appendChild(createNavLink(resolvePage('index.html'), 'nav.home', activeKey === 'home'));

    if (auth.session && auth.profile) {
      const dashHref = resolvePage(getDashboardPath(auth.profile.role));
      menu.appendChild(createNavLink(dashHref, 'nav.dashboard', activeKey === 'dashboard'));

      const userLi = document.createElement('li');
      const userBadge = document.createElement('span');
      userBadge.className = 'nav-user-badge';
      userBadge.textContent = auth.profile.full_name || auth.profile.email || '';
      userLi.appendChild(userBadge);
      menu.appendChild(userLi);

      const logoutLi = document.createElement('li');
      const logoutBtn = document.createElement('button');
      logoutBtn.type = 'button';
      logoutBtn.className = 'nav-btn';
      logoutBtn.setAttribute('data-i18n', 'nav.logout');
      logoutBtn.textContent = t('nav.logout', 'Logout');
      logoutBtn.addEventListener('click', () => {
        logoutBtn.disabled = true;
        logoutUser();
      });
      logoutLi.appendChild(logoutBtn);
      menu.appendChild(logoutLi);
    } else {
      menu.appendChild(createNavLink(resolvePage('login.html'), 'nav.login', activeKey === 'login'));
      menu.appendChild(createNavLink(resolvePage('register.html'), 'nav.register', activeKey === 'register'));
    }

    nav.append(menuBtn, menu);
    actions.append(themeBtn, langBtn, nav);
    inner.append(logo, actions);
    header.appendChild(inner);
    root.appendChild(header);

    setupResponsiveNav(header, inner, menu);
  };

  render();
  return auth;
}

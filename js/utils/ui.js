import { t, initI18n, toggleLanguage, getLang } from './i18n.js';
import { getCurrentAuth, logoutUser, getDashboardPath, resolvePage } from '../auth/auth.js';
import { askWebsiteAssistant } from '../services/aiService.js';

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
  return 'dark';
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

export function initScrollReveal(root = document) {
  if (typeof IntersectionObserver === 'undefined') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const targets = [...root.querySelectorAll('[data-reveal]')];
  if (!targets.length) return;

  document.documentElement.classList.add('has-reveal');
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    }
  }, { threshold: 0.12 });

  for (const el of targets) observer.observe(el);
}

export function animateCount(el, target, formatter = (v) => String(Math.round(v)), duration = 650) {
  if (!el) return;
  const end = Number(target) || 0;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || duration <= 0) {
    el.textContent = formatter(end);
    return;
  }
  const start = performance.now();
  const step = (now) => {
    const tNorm = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - tNorm, 3);
    el.textContent = formatter(end * eased);
    if (tNorm < 1) requestAnimationFrame(step);
    else el.textContent = formatter(end);
  };
  requestAnimationFrame(step);
}

export async function initNavbar(activeKey = '') {
  await initI18n();
  applyTheme(getTheme());
  initScrollReveal();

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
    const logoImg = document.createElement('img');
    logoImg.src = resolvePage('assets/logo.jpg');
    logoImg.alt = '';
    logoMark.appendChild(logoImg);

    const logoText = document.createElement('span');
    logoText.setAttribute('data-i18n', 'app.name');
    logoText.textContent = t('app.name', 'ನಮ್ಮ Local');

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
    menu.appendChild(createNavLink(resolvePage('explore.html'), 'nav.explore', activeKey === 'explore'));
    menu.appendChild(createNavLink(resolvePage('about.html'), 'nav.about', activeKey === 'about'));
    menu.appendChild(createNavLink(resolvePage('contact.html'), 'nav.contact', activeKey === 'contact'));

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
  initAssistantWidget(auth);
  return auth;
}

function initAssistantWidget(auth) {
  if (!document.body || document.getElementById('nl-ai-widget')) return;

  const wrap = document.createElement('div');
  wrap.id = 'nl-ai-widget';
  wrap.className = 'nl-ai-widget';

  const panel = document.createElement('section');
  panel.id = 'nl-ai-panel';
  panel.className = 'nl-ai-panel';
  panel.setAttribute('aria-label', t('aiAssistant.title', 'ನಮ್ಮ Ai'));
  panel.hidden = true;

  const head = document.createElement('div');
  head.className = 'nl-ai-head';
  const title = document.createElement('strong');
  title.setAttribute('data-i18n', 'aiAssistant.title');
  title.textContent = t('aiAssistant.title', 'ನಮ್ಮ Ai');
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'nl-ai-close';
  closeBtn.setAttribute('aria-label', t('aiAssistant.close', 'Close'));
  closeBtn.textContent = '×';
  head.append(title, closeBtn);

  const messagesEl = document.createElement('div');
  messagesEl.className = 'nl-ai-messages';
  messagesEl.setAttribute('role', 'log');
  messagesEl.setAttribute('aria-live', 'polite');

  const history = [];
  const addMessage = (role, text) => {
    const msg = document.createElement('div');
    msg.className = `nl-ai-msg ${role === 'user' ? 'nl-ai-msg-user' : 'nl-ai-msg-bot'}`;
    msg.textContent = text;
    messagesEl.appendChild(msg);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return msg;
  };

  addMessage('bot', t('aiAssistant.greeting', 'Hi! Ask me how any feature on NammaLocal works — billing, udhaar, shop registration, QR codes, or enquiries.'));

  const chipsEl = document.createElement('div');
  chipsEl.className = 'nl-ai-chips';
  const chipKeys = [
    ['aiAssistant.chipRegister', 'How do I register a shop?'],
    ['aiAssistant.chipBilling', 'How do billing & udhaar work?'],
    ['aiAssistant.chipEnquiry', 'How to send a WhatsApp enquiry?'],
  ];

  const form = document.createElement('form');
  form.className = 'nl-ai-form';
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'nl-ai-input';
  input.setAttribute('data-i18n-placeholder', 'aiAssistant.placeholder');
  input.placeholder = t('aiAssistant.placeholder', 'Ask about any website feature...');
  const sendBtn = document.createElement('button');
  sendBtn.type = 'submit';
  sendBtn.className = 'btn btn-primary btn-sm';
  sendBtn.setAttribute('data-i18n', 'aiAssistant.send');
  sendBtn.textContent = t('aiAssistant.send', 'Ask');
  form.append(input, sendBtn);

  const submitQuestion = async (q) => {
    const clean = q.trim();
    if (!clean) return;
    addMessage('user', clean);
    input.value = '';
    input.disabled = true;
    sendBtn.disabled = true;
    const typingEl = addMessage('bot', t('ai.thinking', 'Thinking...'));

    try {
      const { answer } = await askWebsiteAssistant({
        question: clean,
        history,
        page: window.location.pathname,
        role: auth?.profile?.role || 'visitor',
        lang: getLang(),
      });
      const reply = answer || t('auth.errorGeneric', 'Something went wrong. Please try again.');
      typingEl.textContent = reply;
      history.push({ role: 'user', text: clean }, { role: 'bot', text: reply });
    } finally {
      input.disabled = false;
      sendBtn.disabled = false;
      input.focus();
    }
  };

  for (const [key, fallback] of chipKeys) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'nl-ai-chip';
    chip.setAttribute('data-i18n', key);
    chip.textContent = t(key, fallback);
    chip.addEventListener('click', () => submitQuestion(chip.textContent));
    chipsEl.appendChild(chip);
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    submitQuestion(input.value);
  });

  panel.append(head, messagesEl, chipsEl, form);

  const fab = document.createElement('button');
  fab.type = 'button';
  fab.id = 'nl-ai-fab';
  fab.className = 'nl-ai-fab';
  fab.setAttribute('aria-expanded', 'false');
  fab.setAttribute('aria-controls', 'nl-ai-panel');
  const fabDot = document.createElement('span');
  fabDot.className = 'nl-ai-fab-dot';
  fabDot.setAttribute('aria-hidden', 'true');
  const fabLabel = document.createElement('span');
  fabLabel.setAttribute('data-i18n', 'aiAssistant.button');
  fabLabel.textContent = t('aiAssistant.button', 'ನಮ್ಮ Ai');
  fab.append(fabDot, fabLabel);

  const toggle = (open) => {
    const next = typeof open === 'boolean' ? open : panel.hidden;
    panel.hidden = !next;
    fab.setAttribute('aria-expanded', String(next));
    if (next) input.focus();
  };

  fab.addEventListener('click', () => toggle());
  closeBtn.addEventListener('click', () => toggle(false));

  wrap.append(panel, fab);
  document.body.appendChild(wrap);
}

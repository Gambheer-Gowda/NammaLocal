const STORAGE_KEY = 'lbp_lang';
const SUPPORTED_LANGS = ['en', 'kn'];
const cache = new Map();

let currentLang = getLang();
let currentMessages = {};

export function getLang() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && SUPPORTED_LANGS.includes(saved)) {
      return saved;
    }
  } catch {
    // Ignore storage access errors in restricted contexts
  }
  return 'en';
}

async function loadMessages(lang) {
  if (cache.has(lang)) {
    return cache.get(lang);
  }
  const url = new URL(`../../lang/${lang}.json`, import.meta.url);
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to load language file: ${lang}`);
  }
  const data = await res.json();
  cache.set(lang, data);
  return data;
}

export function t(key, fallback = key) {
  if (!key) return fallback;
  const parts = key.split('.');
  let value = currentMessages;
  for (const part of parts) {
    if (value && typeof value === 'object' && Object.hasOwn(value, part)) {
      value = value[part];
    } else {
      return fallback;
    }
  }
  return typeof value === 'string' ? value : fallback;
}

export function applyTranslations(root = document) {
  document.documentElement.lang = currentLang;

  const elements = root.querySelectorAll('[data-i18n]');
  for (const el of elements) {
    const key = el.getAttribute('data-i18n');
    const translated = t(key, '');
    if (translated) {
      el.textContent = translated;
    }
  }

  const placeholders = root.querySelectorAll('[data-i18n-placeholder]');
  for (const el of placeholders) {
    const key = el.getAttribute('data-i18n-placeholder');
    const translated = t(key, '');
    if (translated) {
      el.setAttribute('placeholder', translated);
    }
  }

  const titleEl = document.querySelector('title[data-i18n-title]');
  if (titleEl) {
    const titleKey = titleEl.getAttribute('data-i18n-title');
    const appName = t('app.name', 'Local Business Portal');
    const pageTitle = t(titleKey, '');
    document.title = pageTitle && pageTitle !== appName ? `${pageTitle} | ${appName}` : appName;
  }
}

export async function setLanguage(lang) {
  const nextLang = SUPPORTED_LANGS.includes(lang) ? lang : 'en';
  currentLang = nextLang;
  try {
    localStorage.setItem(STORAGE_KEY, nextLang);
  } catch {
    // Ignore storage access errors
  }
  currentMessages = await loadMessages(nextLang);
  applyTranslations(document);
  document.dispatchEvent(new CustomEvent('languagechange', { detail: { lang: nextLang } }));
  return nextLang;
}

export async function toggleLanguage() {
  const next = currentLang === 'en' ? 'kn' : 'en';
  return setLanguage(next);
}

export async function initI18n() {
  currentLang = getLang();
  currentMessages = await loadMessages(currentLang);
  applyTranslations(document);
  return currentLang;
}

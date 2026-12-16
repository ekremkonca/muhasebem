// Görünüm tercihleri: tek yerde saklanır, <html> üzerine uygulanır.
// Tema rengi ve açık/koyu mod eski anahtarlarla (muhasebe-theme,
// muhasebe-color-mode) uyumlu kalır; komut paleti de aynı olaylarla çalışır.

export const THEMES = [
  ['ocean', 'Buz Mavisi', '#2387d9'],
  ['emerald', 'Sage Modern', '#0f9f72'],
  ['royal', 'Royal Blue', '#4355d9'],
  ['violet', 'Lavanta', '#8759d6'],
  ['fuchsia', 'Berry', '#d44786'],
  ['coral', 'Terracotta', '#e86f50'],
  ['sunset', 'Sıcak Kum', '#d98b26'],
  ['pearl', 'Kristal Beyaz', '#c9d6ea'],
  ['neon', 'Midnight Neon', '#00b8df'],
];

// [id, ad, CSS yığını, Google Fonts aile adı (yoksa sistemde var)]
export const FONTS = [
  ['inter', 'Inter (varsayılan)', '"Inter","DM Sans",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif', 'Inter:wght@400;500;600;700'],
  ['dm-sans', 'DM Sans', '"DM Sans","Segoe UI",Arial,sans-serif', 'DM+Sans:wght@400;500;600;700'],
  ['manrope', 'Manrope', 'Manrope,"Segoe UI",Arial,sans-serif', 'Manrope:wght@400;500;600;700'],
  ['jakarta', 'Plus Jakarta Sans', '"Plus Jakarta Sans","Segoe UI",Arial,sans-serif', 'Plus+Jakarta+Sans:wght@400;500;600;700'],
  ['atkinson', 'Atkinson (kolay okunur)', '"Atkinson Hyperlegible","Segoe UI",Arial,sans-serif', 'Atkinson+Hyperlegible:wght@400;700'],
  ['noto-sans', 'Noto Sans', '"Noto Sans","Segoe UI",Arial,sans-serif', 'Noto+Sans:wght@400;500;600;700'],
  ['noto-serif', 'Noto Serif', '"Noto Serif",Georgia,serif', 'Noto+Serif:wght@400;500;600;700'],
  ['system', 'Sistem yazı tipi', 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif', ''],
];

export const DEFAULTS = {
  theme: 'ocean',
  font: 'inter',
  mode: 'light', // light | dark | system
  layout: 'centered', // centered | full
  navbar: 'sticky', // sticky | scroll
  navstyle: 'floating', // floating | edge | inset
  navlabel: 'auto', // auto | icon | both
  text: 'md', // sm | md | lg
  ticker: 'on', // on | off
};

const PREFS_KEY = 'muhasebe-prefs';
const THEME_KEY = 'muhasebe-theme';
const MODE_KEY = 'muhasebe-color-mode';
export const THEME_EVENT = 'muhasebe:theme-change';
export const MODE_EVENT = 'muhasebe:mode-change';
export const PREFS_EVENT = 'muhasebe:prefs-change';

const allowed = {
  theme: THEMES.map((t) => t[0]),
  font: FONTS.map((f) => f[0]),
  mode: ['light', 'dark', 'system'],
  layout: ['centered', 'full'],
  navbar: ['sticky', 'scroll'],
  navstyle: ['floating', 'edge', 'inset'],
  navlabel: ['auto', 'icon', 'both'],
  text: ['sm', 'md', 'lg'],
  ticker: ['on', 'off'],
};
const clean = (p) => {
  const out = { ...DEFAULTS };
  Object.keys(allowed).forEach((k) => { if (allowed[k].includes(p?.[k])) out[k] = p[k]; });
  return out;
};

export function readPrefs() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') || {}; } catch { saved = {}; }
  try {
    const t = localStorage.getItem(THEME_KEY), m = localStorage.getItem(MODE_KEY);
    if (t) saved.theme = t;
    if (m) saved.mode = m;
  } catch { /* storage unavailable */ }
  return clean(saved);
}

const systemDark = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches;
export const effectiveMode = (p) => (p.mode === 'system' ? (systemDark() ? 'dark' : 'light') : p.mode);

const loadFont = (spec) => {
  if (!spec) return;
  const id = `pf-font-${spec.split(':')[0]}`;
  if (document.getElementById(id)) return;
  const l = document.createElement('link');
  l.id = id; l.rel = 'stylesheet';
  l.href = `https://fonts.googleapis.com/css2?family=${spec}&display=swap`;
  document.head.appendChild(l);
};

export function applyPrefs(p, { announce = true } = {}) {
  const html = document.documentElement;
  const mode = effectiveMode(p);
  const prevMode = html.dataset.mode, prevTheme = html.dataset.theme;
  html.dataset.theme = p.theme;
  html.dataset.mode = mode;
  html.dataset.pfLayout = p.layout;
  html.dataset.pfNavbar = p.navbar;
  html.dataset.pfNavstyle = p.navstyle;
  html.dataset.pfNavlabel = p.navlabel;
  html.dataset.pfText = p.text;
  html.dataset.pfTicker = p.ticker;
  const font = FONTS.find((f) => f[0] === p.font) || FONTS[0];
  if (p.font === DEFAULTS.font) {
    html.style.removeProperty('--ab-font');
    html.style.removeProperty('--app-font-family');
  } else {
    loadFont(font[3]);
    html.style.setProperty('--ab-font', font[2], 'important');
    html.style.setProperty('--app-font-family', font[2], 'important');
  }
  html.dataset.font = font[0];
  if (announce) {
    if (prevMode !== mode) window.dispatchEvent(new CustomEvent(MODE_EVENT, { detail: mode }));
    if (prevTheme !== p.theme) window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: p.theme }));
  }
}

export function savePrefs(p) {
  const next = clean(p);
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
    localStorage.setItem(THEME_KEY, next.theme);
    localStorage.setItem(MODE_KEY, next.mode);
  } catch { /* storage unavailable */ }
  applyPrefs(next);
  window.dispatchEvent(new CustomEvent(PREFS_EVENT, { detail: next }));
  return next;
}

// Çağrıldığı anda uygular; sistem teması değişirse ve komut paleti mod/tema
// değiştirirse kayıtlı tercihleri günceller.
let installed = false;
export function installPrefs() {
  applyPrefs(readPrefs(), { announce: false });
  if (installed || typeof window === 'undefined') return;
  installed = true;
  window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
    const p = readPrefs();
    if (p.mode === 'system') applyPrefs(p);
  });
  window.addEventListener(MODE_EVENT, (e) => {
    const p = readPrefs();
    if (e.detail && e.detail !== effectiveMode(p)) savePrefs({ ...p, mode: e.detail });
  });
  window.addEventListener(THEME_EVENT, (e) => {
    const p = readPrefs();
    if (e.detail && e.detail !== p.theme && allowed.theme.includes(e.detail)) savePrefs({ ...p, theme: e.detail });
  });
}

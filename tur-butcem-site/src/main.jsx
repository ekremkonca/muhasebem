import './demoMode.js'; // must stay first: answers /api/* with fake data on the design preview only
import { installPrefs } from './preferences.js';
import { installPrivacy } from './privacy.js';
import { installHaptics } from './haptics.js';
import { installAppBack } from './appBack.js';
import React from 'react';
import { createRoot } from 'react-dom/client';
import SiteRouter from './SiteRouter.jsx';
import { mountAgencyFx } from './AgencyFx.jsx';
import './styles/styles.css';
import './styles/header-left.css';
import './styles/v8-visual.css';
import './styles/v8-suite.css';
import './styles/assets-page.css';
import './styles/dark-mode.css';
import './styles/product-redesign.css';
import './styles/mobile.css';
import './styles/premium-visuals.css';
import './styles/budget-track-refresh.css';
import './styles/gentelella-refresh.css';
import './styles/ui-polish-v9.css';
import { SITE_NAV_EVENT } from './navigation.js';
import { installPullToRefresh } from './pullRefresh.js';

const PUBLIC_ASSET_VERSION='20261208-agency-fx-v1';
if (window.AndroidAuth) document.documentElement.classList.add('native-android-app');
// Android app: keep the system status/navigation bars in step with the light/dark theme.
if (window.AndroidAuth?.setSystemBars) {
  let lastMode = '';
  const syncBars = () => {
    const dark = document.documentElement.dataset.mode === 'dark';
    const mode = dark ? 'dark' : 'light';
    if (mode === lastMode) return;
    lastMode = mode;
    try { window.AndroidAuth.setSystemBars(dark ? '#0b0b0c' : '#f3f4f6', dark); } catch {}
  };
  syncBars();
  new MutationObserver(syncBars).observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode'] });
}
const versioned=path=>`${path}?v=${PUBLIC_ASSET_VERSION}`;

try{
  installPrefs();
  installPrivacy();
  installHaptics();
  installAppBack();

  // Font size switching was removed. Clear all legacy preferences so the
  // fixed typography system is the only source of text sizing.
  localStorage.removeItem('muhasebe-ui-font-offset');
  localStorage.removeItem('muhasebe-ui-font-scale-v2');
  delete document.documentElement.dataset.fontOffset;
  delete document.documentElement.dataset.fontScale;
  document.documentElement.style.removeProperty('--app-font-offset');
}catch{}

const loadStyle = href => {
  if (document.querySelector(`link[data-lazy-style="${href}"]`)) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = versioned(href);
  link.dataset.lazyStyle = href;
  // Page styles load on navigation; keep the design layer last in the cascade.
  const designLayer = document.querySelector('link[data-agency-ui]');
  if (designLayer) document.head.insertBefore(link, designLayer);
  else document.head.appendChild(link);
};
const loadScript = src => {
  if (document.querySelector(`script[data-lazy-script="${src}"]`)) return;
  const script = document.createElement('script');
  script.src = versioned(src);
  script.defer = true;
  script.dataset.lazyScript = src;
  document.head.appendChild(script);
};
const loadPageAssets = () => {
  const path = location.pathname.replace(/\/+$/, '');
  if (path === '/varliklar') {
    ['/assets-readable-large.css','/assets-editor-premium.css','/assets-controls-modern.css'].forEach(loadStyle);
    // The old controls script rewrote the ALE editor after React rendered it,
    // replacing the single manual form with a separate TEFAS transaction flow.
    ['/assets-deposit-live.js'].forEach(loadScript);
  }
  if (path === '/takvim') {
    ['/takvim-luxe.css','/takvim-luxe-enhance.css','/takvim-luxe-grid.css','/takvim-theme-sync.css','/takvim-luxe-dark-readable.css'].forEach(loadStyle);
    loadScript('/takvim-luxe-enhance.js');
  }
};
loadPageAssets();
window.addEventListener(SITE_NAV_EVENT, loadPageAssets);
window.addEventListener('popstate', loadPageAssets);

// Fixed typography normalizes all page-specific layers.
const fixedTypography = document.createElement('link');
fixedTypography.rel = 'stylesheet';
fixedTypography.href = versioned('/fixed-typography.css');
document.head.appendChild(fixedTypography);

// Final interaction layer: data cards and rows react to the selected theme palette.
const interactiveThemeHover = document.createElement('link');
interactiveThemeHover.rel = 'stylesheet';
interactiveThemeHover.href = versioned('/interactive-theme-hover.css');
document.head.appendChild(interactiveThemeHover);

// Design layer (Agency UI): loaded last so it is the final word on visuals.
// It only restyles; it never changes markup that the app logic relies on.
const agencyUi = document.createElement('link');
agencyUi.rel = 'stylesheet';
agencyUi.href = versioned('/agency-ui.css');
agencyUi.dataset.agencyUi = '1';
document.head.appendChild(agencyUi);
document.documentElement.classList.add('ab-ui');

// Effects layer (glass, motion, Ctrl+K palette). Can be switched off from the
// theme menu ("Efektler") or the palette; the choice is stored per device.
const agencyFx = document.createElement('link');
agencyFx.rel = 'stylesheet';
agencyFx.href = versioned('/agency-fx.css');
agencyFx.dataset.agencyUi = 'fx';
document.head.appendChild(agencyFx);

// "Zarif" visual layer: calm premium surfaces. Loaded after the effects layer;
// only restyles. Removing the zf class restores the previous look.
const zarifUi = document.createElement('link');
zarifUi.rel = 'stylesheet';
zarifUi.href = versioned('/zarif-ui.css');
zarifUi.dataset.agencyUi = 'zf';
document.head.appendChild(zarifUi);
document.documentElement.classList.add('zf');

// "EG" clean-finance layer: light grey canvas, top pill nav, KPI strip.
// Only restyles; removing the eg class restores the previous look.
const egUi = document.createElement('link');
egUi.rel = 'stylesheet';
egUi.href = versioned('/eg-ui.css');
egUi.dataset.agencyUi = 'eg';
document.head.appendChild(egUi);
document.documentElement.classList.add('eg');

// "Gece rotası" tasarım katmanı: gece laciverti zemin, cam kartlar, parlayan
// vurgu. Yalnız görünüm; gr sınıfı kalkınca EG görünümü döner.
const geceUi = document.createElement('link');
geceUi.rel = 'stylesheet';
geceUi.href = versioned('/gece-ui.css');
geceUi.dataset.agencyUi = 'gr';
document.head.appendChild(geceUi);
document.documentElement.classList.add('gr');

// V8 brand image is mounted as a real IMG so it cannot disappear behind CSS backgrounds.
const headerBrandScript = document.createElement('script');
headerBrandScript.src = versioned('/header-brand-v8.js');
headerBrandScript.defer = true;
document.head.appendChild(headerBrandScript);

installPullToRefresh();
createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <SiteRouter />
  </React.StrictMode>
);
mountAgencyFx();

if ('serviceWorker' in navigator && window.AndroidAuth) {
  navigator.serviceWorker.getRegistrations().then((registrations) => {
    registrations.forEach((registration) => registration.unregister());
  }).catch(() => {});
} else if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { updateViaCache: 'none' })
      .then(registration => registration.update())
      .catch(() => {});
  });
}

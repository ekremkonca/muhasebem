// Telefonun geri tuşu (Android uygulaması window.__appBack'i çağırır):
// 1) açık bir pencere, panel ya da ayarlar varsa onu kapatır,
// 2) başka bir sayfadaysan Muhasebe'ye döner,
// 3) Muhasebe'de hiçbir şey açık değilse false döner; uygulama arka plana alınır.
import { navigateTo } from './navigation.js';

const OVERLAYS = [
  '.unified-settings.is-open .unified-settings-panel',
  '[aria-modal="true"]',
  '[role="dialog"]',
  '[class*="backdrop"]',
  '[class*="sheet"]',
  '[class*="modal"]',
  '[class*="palette"]',
].join(',');

const visible = (el) => {
  if (!el || el.hidden || !el.isConnected) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  const st = getComputedStyle(el);
  return st.display !== 'none' && st.visibility !== 'hidden' && Number(st.opacity) > 0.05;
};

// Görünen en üstteki pencereyi bulur (sayfanın kendi bölümlerini değil).
const topOverlay = () => {
  const list = [...document.querySelectorAll(OVERLAYS)].filter((el) => {
    if (!visible(el)) return false;
    const st = getComputedStyle(el);
    // Sabit konumlu katmanlar ya da açık ayarlar paneli pencere sayılır.
    return st.position === 'fixed' || el.closest('.unified-settings.is-open') || el.closest('[style*="position: fixed"]');
  });
  return list[list.length - 1] || null;
};

const closeButton = (el) => el.querySelector(
  'button[aria-label="Kapat"],button[title="Kapat"],button[aria-label*="kapat" i],.close,.modal-close,[data-close]',
);

export function appBack() {
  const open = topOverlay();
  if (open) {
    const target = open.querySelector('input,textarea,select,button') || open;
    target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
    setTimeout(() => { if (visible(open) && topOverlay() === open) closeButton(open)?.click(); }, 80);
    return true;
  }
  const path = location.pathname.replace(/\/+$/, '');
  if (path !== '/muhasebe' && path !== '') {
    navigateTo('/muhasebe/');
    return true;
  }
  return false;
}

export function installAppBack() {
  window.__appBack = appBack;
}

// Telefon uygulamasında hafif titreşim geri bildirimi. Sitede (bridge yoksa) hiçbir şey yapmaz.
import { RECORD_ADDED_EVENT } from './fx.js';

const KEY = 'muhasebe-haptics';
export const HAPTICS_EVENT = 'muhasebe:haptics-change';

export const hapticsAvailable = () => typeof window !== 'undefined' && !!window.AndroidAuth?.haptic;
export const hapticsEnabled = () => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } };
export const setHapticsEnabled = (on) => {
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* storage unavailable */ }
  window.dispatchEvent(new CustomEvent(HAPTICS_EVENT, { detail: on }));
};

/** kind: 'tick' (dokunuş), 'success' (kayıt eklendi / ödendi), 'warning' (silme). */
export function haptic(kind = 'tick') {
  if (!hapticsAvailable() || !hapticsEnabled()) return;
  try { window.AndroidAuth.haptic(kind); } catch { /* bridge unavailable */ }
}

// Menü, + düğmesi, seçiciler ve anahtarlar dokununca hafifçe titrer.
const TAP = [
  '.global-category-nav a', '.ab-nav a', '.qe-fab', '.unified-settings-trigger',
  '.ab-seg button', '.segmented button', '.ab-range button', '.flow-range button', '.ab-tabs button',
  '.pf-switch', '.pf-seg button', '.system-shortcut-card',
].join(',');

let installed = false;
export function installHaptics() {
  if (installed || !hapticsAvailable()) return;
  installed = true;
  document.addEventListener('click', (e) => { if (e.target?.closest?.(TAP)) haptic('tick'); }, true);
  window.addEventListener(RECORD_ADDED_EVENT, () => haptic('success'));
}

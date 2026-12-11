// Shared helpers for the optional effects layer ("caf caflı" görünüm).
// Effects are purely visual: they never change data or app logic.
export const FX_KEY = 'muhasebe-fx';
export const FX_EVENT = 'abx:fx-change';
export const CELEBRATE_EVENT = 'abx:celebrate';
export const PALETTE_EVENT = 'abx:palette';
export const RECORD_ADDED_EVENT = 'abx:record-added';

export const fxEnabled = () => {
  try { return localStorage.getItem(FX_KEY) !== 'off'; } catch { return true; }
};

export const setFxEnabled = (on) => {
  try { localStorage.setItem(FX_KEY, on ? 'on' : 'off'); } catch { /* storage unavailable */ }
  document.documentElement.classList.toggle('abx', on);
  window.dispatchEvent(new CustomEvent(FX_EVENT, { detail: on }));
};

export const reducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// Motion follows the system "reduce animations" setting unless the user chose
// to show animations anyway (stored per device).
export const MOTION_KEY = 'muhasebe-fx-motion';
export const motionForced = () => {
  try { return localStorage.getItem(MOTION_KEY) === 'force'; } catch { return false; }
};
export const setMotionForced = (on) => {
  try { if (on) localStorage.setItem(MOTION_KEY, 'force'); else localStorage.removeItem(MOTION_KEY); } catch { /* storage unavailable */ }
  document.documentElement.classList.toggle('abx-force', on);
  window.dispatchEvent(new CustomEvent(FX_EVENT, { detail: fxEnabled() }));
};

// Effects that move things around are skipped when the user asked for less motion.
export const motionAllowed = () => fxEnabled() && (!reducedMotion() || motionForced());

// Remember where the last click happened so a celebration started after an
// async save still bursts from the button the user pressed.
let lastPoint = null;
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', (event) => { lastPoint = { x: event.clientX, y: event.clientY }; }, { capture: true, passive: true });
}

// Confetti has its own switch (Ayarlar → Konfeti, or Ctrl+K). It is a choice the
// user made, so it also runs when the phone asks for reduced motion.
export const CONFETTI_KEY = 'muhasebe-confetti';
export const CONFETTI_EVENT = 'abx:confetti-change';
export const confettiEnabled = () => {
  try { return localStorage.getItem(CONFETTI_KEY) !== 'off'; } catch { return true; }
};
export const setConfettiEnabled = (on) => {
  try { localStorage.setItem(CONFETTI_KEY, on ? 'on' : 'off'); } catch { /* storage unavailable */ }
  window.dispatchEvent(new CustomEvent(CONFETTI_EVENT, { detail: on }));
};

export const celebrate = (x, y) => {
  if (!confettiEnabled()) return;
  const point = Number.isFinite(x) && Number.isFinite(y) ? { x, y } : lastPoint;
  window.dispatchEvent(new CustomEvent(CELEBRATE_EVENT, { detail: point || {} }));
};

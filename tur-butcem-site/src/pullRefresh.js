// Pull-to-refresh for touch screens (Android app and phone browsers).
// Pull down from the very top of the page; past the threshold the page reloads
// with fresh data. Ignored while a dialog/sheet is open or inside scrollable boxes.
const THRESHOLD = 72;
const MAX = 120;

const blocked = () =>
  document.body.classList.contains('qe-open') ||
  document.body.classList.contains('hce-open') ||
  [...document.querySelectorAll('[aria-modal="true"],.modal-backdrop,.season-modal-backdrop,.pulse-detail-backdrop,.unified-settings-panel')]
    .some((el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden');

const insideScrolledBox = (target) => {
  for (let el = target; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
    if (el.scrollTop > 0) {
      const oy = getComputedStyle(el).overflowY;
      if (oy === 'auto' || oy === 'scroll') return true;
    }
  }
  return false;
};

export function installPullToRefresh() {
  if (typeof window === 'undefined' || window.__ptrInstalled) return;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches;
  if (!coarse || !('ontouchstart' in window)) return;
  window.__ptrInstalled = true;
  document.documentElement.classList.add('ptr-on');

  const el = document.createElement('div');
  el.className = 'ptr';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = '<span class="ptr-ball"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/></svg></span>';
  document.body.appendChild(el);
  const ball = el.firstChild;

  let startX = 0, startY = 0, tracking = false, dist = 0, busy = false;
  const paint = () => {
    const p = Math.min(1, dist / THRESHOLD);
    el.style.transform = `translate(-50%, ${dist - 52}px)`;
    el.style.opacity = String(Math.min(1, dist / 30));
    ball.style.transform = `rotate(${p * 300}deg)`;
    el.classList.toggle('armed', dist >= THRESHOLD);
  };
  const settle = () => {
    el.classList.add('settle');
    dist = 0; paint();
    setTimeout(() => el.classList.remove('settle', 'armed'), 220);
  };

  window.addEventListener('touchstart', (e) => {
    if (busy || e.touches.length !== 1 || window.scrollY > 2 || blocked() || insideScrolledBox(e.target)) { tracking = false; return; }
    tracking = true; dist = 0;
    startX = e.touches[0].clientX; startY = e.touches[0].clientY;
    el.classList.remove('settle');
  }, { passive: true });

  window.addEventListener('touchmove', (e) => {
    if (!tracking) return;
    const dx = e.touches[0].clientX - startX;
    const dy = e.touches[0].clientY - startY;
    if (dy <= 0 || Math.abs(dx) > dy || window.scrollY > 2) { if (dist) settle(); tracking = dy > 0 && Math.abs(dx) <= dy && window.scrollY <= 2; return; }
    dist = Math.min(MAX, dy * 0.5);
    paint();
  }, { passive: true });

  const end = () => {
    if (!tracking) return;
    tracking = false;
    if (dist >= THRESHOLD) {
      busy = true;
      el.classList.add('settle', 'loading');
      dist = THRESHOLD; paint();
      try { navigator.vibrate?.(12); } catch { /* not supported */ }
      setTimeout(() => window.location.reload(), 260);
    } else if (dist) {
      settle();
    }
  };
  window.addEventListener('touchend', end, { passive: true });
  window.addEventListener('touchcancel', end, { passive: true });
}

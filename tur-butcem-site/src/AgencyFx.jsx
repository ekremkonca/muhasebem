// Optional effects layer for the Agency UI. Mounted in its own React root so it
// can never interfere with the app tree. Everything here is visual or a
// shortcut that clicks the app's own controls, so app logic is untouched.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  CELEBRATE_EVENT, CONFETTI_EVENT, FX_EVENT, PALETTE_EVENT, RECORD_ADDED_EVENT,
  confettiEnabled, setConfettiEnabled, fxEnabled, motionAllowed, motionForced, reducedMotion, setFxEnabled, setMotionForced,
} from './fx.js';

const GLOW_SELECTOR = [
  '.ab-kpi', '.ab-card', '.command-net', '.compact-receivables',
  '.accounting-currency-panel', '.pulse-cash-card', '.finance-operations',
  '.upcoming-panel', '.calendar-panel', '.planning-insights>article',
].map((s) => `#root ${s}`).join(',');
const RIPPLE_SELECTOR = '#root button, #root .btn, .ab-sidebar a, .ab-sidebar button, .abx-palette button';
const THEMES = [
  ['emerald', 'Sage Modern'], ['ocean', 'Buz Mavisi'], ['royal', 'Royal Blue'],
  ['violet', 'Lavanta'], ['fuchsia', 'Berry'], ['coral', 'Terracotta'],
  ['sunset', 'Sıcak Kum'], ['pearl', 'Kristal Beyaz'], ['neon', 'Midnight Neon'],
];
const PAGES = [
  ['/muhasebe/', 'Muhasebe'], ['/varliklar/', 'Varlıklar'], ['/takvim/', 'Takvim'],
  ['/rota/', 'Rota Defteri'], ['/yakinda/', 'Yeni Sayfa'], ['/arsiv/', 'Sezon Arşivi'],
];

const fold = (s) => String(s || '').toLocaleLowerCase('tr-TR')
  .replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c');
const visible = (el) => Boolean(el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
const findVisible = (selector) => [...document.querySelectorAll(selector)].find(visible);
const findButtonByText = (text) => {
  const matches = [...document.querySelectorAll('#root button')].filter((b) => fold(b.textContent).includes(fold(text)));
  return matches.find(visible) || matches[0];
};
const isSignedIn = () => Boolean(document.querySelector('#root .v7-header'));

/* ---------------- Background, glow, ripple, nav indicator ---------------- */
function useAmbientEffects(on) {
  useEffect(() => {
    if (!on) return undefined;
    const layer = document.querySelector('.abx-ripples');
    let lit = null; let frame = 0; let last = null;

    const move = (event) => {
      if (event.pointerType && event.pointerType !== 'mouse') return;
      last = event;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const target = last.target instanceof Element ? last.target.closest(GLOW_SELECTOR) : null;
        if (lit && lit !== target) lit.classList.remove('abx-lit');
        lit = target;
        if (!target) return;
        const rect = target.getBoundingClientRect();
        target.style.setProperty('--abx-x', `${last.clientX - rect.left}px`);
        target.style.setProperty('--abx-y', `${last.clientY - rect.top}px`);
        target.classList.add('abx-lit');
      });
    };
    const leave = () => { lit?.classList.remove('abx-lit'); lit = null; };

    const ripple = (event) => {
      if (!motionAllowed() || event.button > 0 || !layer) return;
      const target = event.target instanceof Element ? event.target.closest(RIPPLE_SELECTOR) : null;
      if (!target || target.disabled) return;
      const rect = target.getBoundingClientRect();
      if (rect.width < 8 || rect.height < 8 || rect.width > 900) return;
      const clip = document.createElement('div');
      clip.className = 'abx-ripple-clip';
      Object.assign(clip.style, {
        left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px`,
        borderRadius: getComputedStyle(target).borderRadius,
      });
      const size = Math.max(rect.width, rect.height) * 2.2;
      const dot = document.createElement('span');
      Object.assign(dot.style, {
        width: `${size}px`, height: `${size}px`,
        left: `${event.clientX - rect.left - size / 2}px`, top: `${event.clientY - rect.top - size / 2}px`,
      });
      clip.appendChild(dot);
      layer.appendChild(clip);
      setTimeout(() => clip.remove(), 650);
    };

    document.addEventListener('pointermove', move, { passive: true });
    document.addEventListener('pointerleave', leave);
    document.addEventListener('pointerdown', ripple, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      leave();
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerleave', leave);
      document.removeEventListener('pointerdown', ripple);
    };
  }, [on]);

  // Sliding highlight behind the active sidebar link.
  useEffect(() => {
    if (!on) return undefined;
    let indicator = null; let nav = null; let frame = 0;
    const place = () => {
      frame = 0;
      const current = document.querySelector('.ab-sidebar .ab-nav');
      if (current !== nav) {
        indicator?.remove();
        nav = current;
        indicator = null;
        if (nav) {
          indicator = document.createElement('i');
          indicator.className = 'abx-nav-indicator';
          indicator.setAttribute('aria-hidden', 'true');
          nav.prepend(indicator);
        }
      }
      const active = nav?.querySelector('a.active');
      if (!indicator) return;
      if (!active) { indicator.style.opacity = '0'; return; }
      indicator.style.opacity = '1';
      indicator.style.transform = `translateY(${active.offsetTop}px)`;
      indicator.style.height = `${active.offsetHeight}px`;
      indicator.style.width = `${active.offsetWidth}px`;
      indicator.style.left = `${active.offsetLeft}px`;
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(place); };
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    window.addEventListener('resize', schedule);
    schedule();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', schedule);
      indicator?.remove();
    };
  }, [on]);

  // A freshly saved record gets a short highlight in the table.
  useEffect(() => {
    if (!on) return undefined;
    const flash = (event) => {
      const id = event.detail?.id;
      if (!id) return;
      let tries = 0;
      const find = () => {
        const row = document.querySelector(`#root [data-record-id="${CSS.escape(String(id))}"]`);
        if (row) {
          row.classList.remove('abx-row-new');
          void row.offsetWidth;
          row.classList.add('abx-row-new');
          setTimeout(() => row.classList.remove('abx-row-new'), 1800);
        } else if (tries++ < 10) setTimeout(find, 80);
      };
      find();
    };
    window.addEventListener(RECORD_ADDED_EVENT, flash);
    return () => window.removeEventListener(RECORD_ADDED_EVENT, flash);
  }, [on]);
}

/* ---------------- Confetti ---------------- */
function Confetti() {
  const canvasRef = useRef(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    let pieces = []; let frame = 0;
    const colors = () => {
      const css = getComputedStyle(document.documentElement);
      return ['--ab-accent', '--ab-blue', '--ab-green', '--ab-orange', '--ab-red']
        .map((v) => css.getPropertyValue(v).trim()).filter(Boolean).concat('#facc15');
    };
    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const dpr = window.devicePixelRatio || 1;
      pieces = pieces.filter((p) => p.life > 0);
      for (const p of pieces) {
        p.vy += 0.32; p.vx *= 0.985; p.vy *= 0.985;
        p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.life -= 1;
        ctx.save();
        ctx.globalAlpha = Math.min(1, p.life / 40);
        ctx.translate(p.x * dpr, p.y * dpr);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.size * dpr / 2, 0, Math.PI * 2); ctx.fill(); }
        else ctx.fillRect(-p.size * dpr / 2, -p.size * dpr / 4, p.size * dpr, p.size * dpr / 2);
        ctx.restore();
      }
      frame = pieces.length ? requestAnimationFrame(tick) : 0;
    };
    const burst = (event) => {
      if (!confettiEnabled()) return;
      const dpr = window.devicePixelRatio || 1;
      const w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr);
      // Resizing clears the canvas, so only do it when the size really changed.
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      const x = event.detail?.x ?? innerWidth / 2;
      const y = event.detail?.y ?? innerHeight / 3;
      const palette = colors();
      for (let i = 0; i < 90; i += 1) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 4 + Math.random() * 9;
        pieces.push({
          x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 6,
          rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3,
          size: 6 + Math.random() * 7, round: Math.random() < 0.3,
          color: palette[i % palette.length], life: 90 + Math.random() * 50,
        });
      }
      if (!frame) frame = requestAnimationFrame(tick);
      clearTimeout(stopTimer);
      stopTimer = setTimeout(clear, 4000);
    };
    // Never leave pieces frozen on screen (frames pause while the tab is hidden).
    let stopTimer = 0;
    const clear = () => { pieces = []; cancelAnimationFrame(frame); frame = 0; ctx.clearRect(0, 0, canvas.width, canvas.height); };
    const onVisibility = () => { if (document.hidden) clear(); };
    const onToggle = (event) => { if (!event.detail) clear(); };
    window.addEventListener(CELEBRATE_EVENT, burst);
    window.addEventListener(CONFETTI_EVENT, onToggle);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener(CELEBRATE_EVENT, burst);
      window.removeEventListener(CONFETTI_EVENT, onToggle);
      document.removeEventListener('visibilitychange', onVisibility);
      clearTimeout(stopTimer);
      clear();
    };
  }, []);
  return <canvas ref={canvasRef} className="abx-confetti" aria-hidden="true" />;
}

/* ---------------- Command palette (Ctrl+K) ---------------- */
function buildCommands(close) {
  const run = (fn) => () => { close(); setTimeout(fn, 30); };
  const go = (href) => {
    const link = [...document.querySelectorAll('.ab-sidebar .ab-nav a, #root .global-category-nav a, body > .global-category-nav a')]
      .find((a) => a.getAttribute('href') === href);
    if (link) link.click(); else location.assign(href);
  };
  const dark = document.documentElement.dataset.mode === 'dark';
  const hidden = document.documentElement.dataset.balances === 'hidden';
  const list = [];
  const onAccounting = Boolean(document.querySelector('#root .ab-dashboard'));
  if (onAccounting) {
    list.push({ group: 'İşlemler', label: 'Yeni kayıt ekle', icon: '＋', keywords: 'kayit ekle olustur gelir gider', action: run(() => (findVisible('#root [aria-label="Yeni kayıt"]') || findButtonByText('Yeni kayıt'))?.click()) });
    list.push({ group: 'İşlemler', label: 'Kayıtlarda ara', icon: '⌕', keywords: 'arama bul filtre', action: run(() => { const input = findVisible('#root .records-search input, #root input[type="search"]'); input?.focus(); input?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }) });
    list.push({ group: 'İşlemler', label: 'Döviz İşlemleri', icon: '⇄', keywords: 'kur doviz bozdur', action: run(() => findButtonByText('Döviz İşlemleri')?.click()) });
    list.push({ group: 'İşlemler', label: 'Aylık rapor', icon: '▤', keywords: 'rapor ozet ay', action: run(() => findButtonByText('Aylık rapor')?.click()) });
  }
  PAGES.forEach(([href, label]) => list.push({ group: 'Sayfalar', label: `${label} sayfasına git`, icon: '→', keywords: `${label} sayfa git`, action: run(() => go(href)) }));
  list.push({ group: 'Görünüm', label: dark ? 'Açık moda geç' : 'Koyu moda geç', icon: dark ? '☀' : '☾', keywords: 'mod karanlik aydinlik dark light', action: run(() => window.dispatchEvent(new CustomEvent('muhasebe:mode-change', { detail: dark ? 'light' : 'dark' }))) });
  // The privacy button may sit inside a closed settings menu; click() still runs its handler.
  if (document.querySelector('.v8-privacy-trigger')) list.push({ group: 'Görünüm', label: hidden ? 'Bakiyeleri göster' : 'Bakiyeleri gizle', icon: '◉', keywords: 'gizlilik bakiye para gizle goster', action: run(() => document.querySelector('.v8-privacy-trigger')?.click()) });
  list.push({ group: 'Görünüm', label: confettiEnabled() ? 'Konfetiyi kapat' : 'Konfetiyi aç', icon: '🎉', keywords: 'konfeti kutlama animasyon efekt', action: run(() => setConfettiEnabled(!confettiEnabled())) });
  list.push({ group: 'Görünüm', label: fxEnabled() ? 'Sade görünüme geç (efektleri kapat)' : 'Efektleri aç', icon: '✦', keywords: 'efekt animasyon sade gosteris', action: run(() => setFxEnabled(!fxEnabled())) });
  if (fxEnabled() && reducedMotion()) list.push({ group: 'Görünüm', label: motionForced() ? 'Animasyonlar: sistem ayarını izle' : 'Animasyonları yine de göster', icon: '↻', keywords: 'animasyon hareket sistem zorla', action: run(() => setMotionForced(!motionForced())) });
  THEMES.forEach(([id, name]) => list.push({ group: 'Tema', label: `Tema: ${name}`, icon: '●', theme: id, keywords: `tema renk ${name}`, action: run(() => window.dispatchEvent(new CustomEvent('muhasebe:theme-change', { detail: id }))) }));
  return list;
}

function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const returnFocus = useRef(null);
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    const toggle = () => {
      if (!isSignedIn()) return;
      setOpen((value) => {
        if (!value) returnFocus.current = document.activeElement;
        return !value;
      });
    };
    const key = (event) => {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        toggle();
      }
    };
    window.addEventListener('keydown', key);
    window.addEventListener(PALETTE_EVENT, toggle);
    return () => { window.removeEventListener('keydown', key); window.removeEventListener(PALETTE_EVENT, toggle); };
  }, []);

  useEffect(() => {
    if (open) {
      inputRef.current?.focus();
    } else {
      setQuery(''); setIndex(0);
      if (returnFocus.current instanceof HTMLElement && returnFocus.current.isConnected) returnFocus.current.focus();
      returnFocus.current = null;
    }
  }, [open]);

  // Commands are rebuilt each time the palette opens so labels reflect the current state.
  const commands = useMemo(() => (open ? buildCommands(close) : []), [open, close]);
  const results = useMemo(() => {
    const q = fold(query).trim();
    if (!q) return commands;
    const words = q.split(/\s+/);
    return commands.filter((c) => { const hay = fold(`${c.label} ${c.keywords} ${c.group}`); return words.every((w) => hay.includes(w)); });
  }, [commands, query]);

  useEffect(() => { setIndex(0); }, [query]);
  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [index]);

  if (!open) return null;
  const onKey = (event) => {
    if (event.key === 'Escape') { event.preventDefault(); close(); }
    else if (event.key === 'ArrowDown') { event.preventDefault(); setIndex((i) => (results.length ? (i + 1) % results.length : 0)); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); setIndex((i) => (results.length ? (i - 1 + results.length) % results.length : 0)); }
    else if (event.key === 'Enter') { event.preventDefault(); results[index]?.action(); }
    else if (event.key === 'Tab') event.preventDefault();
  };
  let lastGroup = '';
  return (
    <div className="abx-palette-backdrop" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="abx-palette" role="dialog" aria-modal="true" aria-label="Komut paleti" onKeyDown={onKey}>
        <div className="abx-palette-search">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input
            ref={inputRef} autoFocus value={query} onChange={(e) => setQuery(e.target.value)}
            placeholder="Ne yapmak istersin? (örn. yeni kayıt, takvim, koyu mod)"
            role="combobox" aria-expanded="true" aria-controls="abx-palette-list"
            aria-activedescendant={results[index] ? `abx-cmd-${index}` : undefined} aria-autocomplete="list"
          />
          <kbd>Esc</kbd>
        </div>
        <ul className="abx-palette-list" id="abx-palette-list" role="listbox" ref={listRef}>
          {results.map((cmd, i) => {
            const head = cmd.group !== lastGroup ? cmd.group : null;
            lastGroup = cmd.group;
            return (
              <React.Fragment key={cmd.label}>
                {head && <li className="abx-palette-group" role="presentation">{head}</li>}
                <li
                  id={`abx-cmd-${i}`} role="option" aria-selected={i === index}
                  className={i === index ? 'active' : ''}
                  onMouseMove={() => i !== index && setIndex(i)}
                  onClick={cmd.action}
                >
                  <span className={`abx-cmd-icon${cmd.theme ? ' theme' : ''}`} data-theme-dot={cmd.theme} aria-hidden="true">{cmd.icon}</span>
                  <span>{cmd.label}</span>
                  {i === index && <kbd aria-hidden="true">↵</kbd>}
                </li>
              </React.Fragment>
            );
          })}
          {!results.length && <li className="abx-palette-empty" role="presentation">Sonuç yok</li>}
        </ul>
        <div className="abx-palette-foot" aria-hidden="true"><span><kbd>↑</kbd><kbd>↓</kbd> gez</span><span><kbd>↵</kbd> çalıştır</span><span><kbd>Ctrl</kbd><kbd>K</kbd> aç / kapat</span></div>
      </div>
    </div>
  );
}

/* ---------------- Root ---------------- */
function AgencyFx() {
  const [on, setOn] = useState(fxEnabled);
  useEffect(() => {
    const sync = (event) => setOn(Boolean(event.detail));
    window.addEventListener(FX_EVENT, sync);
    return () => window.removeEventListener(FX_EVENT, sync);
  }, []);
  useAmbientEffects(on);
  return (
    <>
      {on && <div className="abx-bg" aria-hidden="true"><i className="abx-blob a" /><i className="abx-blob b" /><i className="abx-blob c" /><i className="abx-stars" /></div>}
      <div className="abx-ripples" aria-hidden="true" />
      <Confetti />
      <CommandPalette />
    </>
  );
}

export function mountAgencyFx() {
  document.documentElement.classList.toggle('abx', fxEnabled());
  document.documentElement.classList.toggle('abx-force', motionForced());
  const host = document.createElement('div');
  host.id = 'abx-root';
  document.body.appendChild(host);
  createRoot(host).render(<AgencyFx />);
}

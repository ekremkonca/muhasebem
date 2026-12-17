import React, { useEffect, useRef, useState } from 'react';
import { haptic, hapticsAvailable, hapticsEnabled, setHapticsEnabled } from './haptics.js';
import './styles/themes.css';
import './styles/neon-calendar-fix.css';
import './styles/privacy.css';
import './styles/preferences.css';
import { DEFAULTS, FONTS, PREFS_EVENT, THEMES, readPrefs, savePrefs } from './preferences.js';
import { FX_EVENT, CONFETTI_EVENT, celebrate, confettiEnabled, fxEnabled, motionForced, reducedMotion, setConfettiEnabled, setFxEnabled, setMotionForced } from './fx.js';
import { PRIVACY_EVENT, privacyHidden, setPrivacyHidden } from './privacy.js';

function Seg({ label, value, options, onChange, note }) {
  return (
    <div className="pf-row">
      <span className="pf-label">{label}{note && <small>{note}</small>}</span>
      <div className="pf-seg" role="radiogroup" aria-label={label} style={{ '--n': options.length }}>
        {options.map(([v, l]) => (
          <button key={v} type="button" role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>
        ))}
      </div>
    </div>
  );
}

const useMedia = (q) => {
  const [wide, setWide] = useState(() => window.matchMedia?.(q).matches ?? true);
  useEffect(() => {
    const m = window.matchMedia?.(q);
    if (!m) return undefined;
    const fn = () => setWide(m.matches);
    m.addEventListener?.('change', fn);
    return () => m.removeEventListener?.('change', fn);
  }, [q]);
  return wide;
};

const I = {
  light: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
  dark: <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z" />,
  system: <><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></>,
  font: <><path d="M4 19 9 5l5 14M6 14h6" /><path d="M15 19v-5.5a2.5 2.5 0 0 1 5 0V19M15 16h5" /></>,
  size: <><path d="M3 18 7 7l4 11M4.5 14h5" /><path d="M14 18l3-8 3 8M15 15.5h4" /></>,
  eye: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  eyeOff: <><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.8 8.3 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></>,
  fx: <path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />,
  confetti: <><path d="M4 20l5-14 9 9z" /><path d="M14 4l1 2M19 5l-2 1M20 10l-2-.5M11 3.5l.5 1.5" /></>,
  vibe: <><rect x="7" y="3" width="10" height="18" rx="2" /><path d="M3 9v6M21 9v6" /></>,
  ticker: <><path d="M3 17l5-5 4 3 8-8" /><path d="M15 7h5v5" /></>,
  layout: <><rect x="3" y="3" width="18" height="18" rx="3" /><path d="M3 9h18M9 21V9" /></>,
  back: <path d="m15 6-6 6 6 6" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
};
const Svg = ({ d, size = 20 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
);

// Tek dokunuşla değişen ya da alt pencere açan kare.
function Tile({ icon, label, value, on, onClick, swatch }) {
  return (
    <button type="button" className={`pf-tile${on ? ' on' : ''}`} onClick={onClick} aria-pressed={on === undefined ? undefined : !!on} title={label}>
      <span className="pf-tile-ic">{swatch ? <i className="pf-dot" style={{ '--c': swatch }} /> : <Svg d={icon} />}</span>
      <span className="pf-tile-l">{label}</span>
      {value && <small>{value}</small>}
    </button>
  );
}

const MODE_NEXT = { light: 'dark', dark: 'system', system: 'light' };
const MODE_LABEL = { light: 'Açık', dark: 'Koyu', system: 'Sistem' };
const SIZE_NEXT = { sm: 'md', md: 'lg', lg: 'sm' };
const SIZE_LABEL = { sm: 'Küçük', md: 'Normal', lg: 'Büyük' };

export default function PreferencesPanel() {
  const [p, setP] = useState(readPrefs);
  const [fx, setFx] = useState(fxEnabled);
  const [forced, setForced] = useState(motionForced);
  const [confetti, setConfetti] = useState(confettiEnabled);
  const [hidden, setHidden] = useState(privacyHidden);
  const [vibe, setVibe] = useState(hapticsEnabled);
  const [sub, setSub] = useState(null); // 'theme' | 'font' | 'layout'
  const wide = useMedia('(min-width: 1540px)');
  const desk = useMedia('(min-width: 1100px)');
  useEffect(() => {
    const syncP = (e) => setP(e.detail || readPrefs());
    const syncFx = () => { setFx(fxEnabled()); setForced(motionForced()); };
    const syncC = () => setConfetti(confettiEnabled());
    const syncH = () => setHidden(privacyHidden());
    window.addEventListener(PREFS_EVENT, syncP);
    window.addEventListener(FX_EVENT, syncFx);
    window.addEventListener(CONFETTI_EVENT, syncC);
    window.addEventListener(PRIVACY_EVENT, syncH);
    return () => {
      window.removeEventListener(PREFS_EVENT, syncP);
      window.removeEventListener(FX_EVENT, syncFx);
      window.removeEventListener(CONFETTI_EVENT, syncC);
      window.removeEventListener(PRIVACY_EVENT, syncH);
    };
  }, []);
  // Alt penceredeyken Esc / telefonun geri tuşu önce ana listeye döner.
  useEffect(() => {
    if (!sub) return undefined;
    const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); setSub(null); } };
    window.addEventListener('keydown', esc, true);
    return () => window.removeEventListener('keydown', esc, true);
  }, [sub]);
  const set = (k, v) => setP(savePrefs({ ...readPrefs(), [k]: v }));
  const reset = () => {
    setP(savePrefs({ ...DEFAULTS }));
    setFxEnabled(true);
    setMotionForced(false);
    setConfettiEnabled(true);
    setPrivacyHidden(false);
    setSub(null);
  };
  // Yazı tipi listesi açılınca her seçenek kendi yazı tipiyle görünsün.
  const loadAllFonts = () => FONTS.forEach(([, , , spec]) => {
    if (!spec) return;
    const id = `pf-font-${spec.split(':')[0]}`;
    if (document.getElementById(id)) return;
    const l = document.createElement('link');
    l.id = id; l.rel = 'stylesheet'; l.href = `https://fonts.googleapis.com/css2?family=${spec}&display=swap`;
    document.head.appendChild(l);
  });
  const theme = THEMES.find((t) => t[0] === p.theme) || THEMES[0];
  const font = FONTS.find((t) => t[0] === p.font) || FONTS[0];

  if (sub) {
    const title = { theme: 'Tema rengi', font: 'Yazı tipi', layout: 'Düzen' }[sub];
    return (
      <div className="pf-body pf-sub">
        <div className="pf-subhead">
          <button type="button" className="pf-back" onClick={() => setSub(null)} aria-label="Geri"><Svg d={I.back} /></button>
          <h2>{title}</h2>
        </div>
        {sub === 'theme' && (
          <div className="pf-swatches" role="radiogroup" aria-label="Tema rengi">
            {THEMES.map(([id, name, color]) => (
              <button key={id} type="button" role="radio" aria-checked={p.theme === id} className={p.theme === id ? 'on' : ''} onClick={() => { set('theme', id); haptic('tick'); }}>
                <i className="pf-dot" style={{ '--c': color }}>{p.theme === id && <Svg d={I.check} size={14} />}</i>
                <span>{name}</span>
              </button>
            ))}
          </div>
        )}
        {sub === 'font' && (
          <div className="pf-fonts" role="radiogroup" aria-label="Yazı tipi">
            {FONTS.map(([id, name, stack]) => (
              <button key={id} type="button" role="radio" aria-checked={p.font === id} className={p.font === id ? 'on' : ''} onClick={() => set('font', id)}>
                <span style={{ fontFamily: stack }}>{name}</span>
                {p.font === id && <Svg d={I.check} size={16} />}
              </button>
            ))}
          </div>
        )}
        {sub === 'layout' && (
          <>
            <Seg label="Üst çubuk" value={p.navbar} onChange={(v) => set('navbar', v)}
              options={[['sticky', 'Sabit'], ['scroll', 'Kayar']]} />
            <Seg label="Menü" value={p.navlabel} onChange={(v) => set('navlabel', v)}
              options={[['auto', 'Otomatik'], ['icon', 'Simge'], ['both', 'Simge+yazı']]} />
            {desk && <Seg label="Menü stili" value={p.navstyle} onChange={(v) => set('navstyle', v)}
              options={[['inset', 'İç içe'], ['edge', 'Kenar'], ['floating', 'Yüzen']]} />}
            {wide && <Seg label="Sayfa" value={p.layout} onChange={(v) => set('layout', v)}
              options={[['centered', 'Ortalanmış'], ['full', 'Tam genişlik']]} />}
            {fx && reducedMotion() && <Seg label="Animasyon" value={forced ? 'on' : 'off'} onChange={(v) => setMotionForced(v === 'on')}
              options={[['off', 'Sistem'], ['on', 'Zorla']]} />}
            <button type="button" className="pf-reset" onClick={reset}>Tüm ayarları varsayılana dön</button>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="pf-body">
      <div className="pf-head"><h2>Tercihler</h2></div>
      <div className="pf-tiles">
        <Tile icon={I[p.mode] || I.light} label="Tema" value={MODE_LABEL[p.mode]} onClick={() => set('mode', MODE_NEXT[p.mode] || 'light')} />
        <Tile swatch={theme[2]} label="Renk" value={theme[1]} onClick={() => setSub('theme')} />
        <div onPointerDown={loadAllFonts} style={{ display: 'contents' }}>
          <Tile icon={I.font} label="Yazı" value={font[1].replace(/ \(.*\)/, '')} onClick={() => { loadAllFonts(); setSub('font'); }} />
        </div>
        <Tile icon={I.size} label="Boyut" value={SIZE_LABEL[p.text]} onClick={() => set('text', SIZE_NEXT[p.text] || 'md')} />
        <Tile icon={hidden ? I.eyeOff : I.eye} label="Bakiye" value={hidden ? 'Gizli' : 'Görünür'} on={hidden} onClick={() => setPrivacyHidden(!hidden)} />
        <Tile icon={I.fx} label="Efekt" value={fx ? 'Açık' : 'Kapalı'} on={fx} onClick={() => setFxEnabled(!fx)} />
        <Tile icon={I.confetti} label="Konfeti" value={confetti ? 'Açık' : 'Kapalı'} on={confetti} onClick={(e) => { const next = !confetti; setConfettiEnabled(next); if (next && e?.clientX) celebrate(e.clientX, e.clientY); }} />
        {hapticsAvailable() && <Tile icon={I.vibe} label="Titreşim" value={vibe ? 'Açık' : 'Kapalı'} on={vibe} onClick={() => { const next = !vibe; setHapticsEnabled(next); setVibe(next); if (next) haptic('tick'); }} />}
        <Tile icon={I.ticker} label="Piyasa" value={p.ticker === 'off' ? 'Gizli' : 'Açık'} on={p.ticker !== 'off'} onClick={() => set('ticker', p.ticker === 'off' ? 'on' : 'off')} />
        <Tile icon={I.layout} label="Düzen" value="Menü, çubuk" onClick={() => setSub('layout')} />
      </div>
    </div>
  );
}

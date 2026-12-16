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

function Picker({ label, value, items, onChange, render }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false);
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  const current = items.find((i) => i[0] === value) || items[0];
  return (
    <div className="pf-row" ref={ref}>
      <span className="pf-label">{label}</span>
      <button type="button" className={`pf-select${open ? ' open' : ''}`} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {render(current)}
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      {open && (
        <div className="pf-list" role="listbox" aria-label={label}>
          {items.map((it) => (
            <button key={it[0]} type="button" role="option" aria-selected={it[0] === value} className={it[0] === value ? 'on' : ''}
              onClick={() => { onChange(it[0]); setOpen(false); }}>
              {render(it)}
              {it[0] === value && <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Switch({ label, note, on, onChange }) {
  return (
    <button type="button" role="switch" aria-checked={on} className={`pf-switch${on ? ' on' : ''}`} onClick={onChange}>
      <span className="pf-label">{label}{note && <small>{note}</small>}</span>
      <b aria-hidden="true"><i /></b>
    </button>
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

export default function PreferencesPanel() {
  const [p, setP] = useState(readPrefs);
  const [fx, setFx] = useState(fxEnabled);
  const [forced, setForced] = useState(motionForced);
  const [confetti, setConfetti] = useState(confettiEnabled);
  const [hidden, setHidden] = useState(privacyHidden);
  const [vibe, setVibe] = useState(hapticsEnabled);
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
  const set = (k, v) => setP(savePrefs({ ...readPrefs(), [k]: v }));
  const reset = () => {
    setP(savePrefs({ ...DEFAULTS }));
    setFxEnabled(true);
    setMotionForced(false);
    setConfettiEnabled(true);
    setPrivacyHidden(false);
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

  return (
    <div className="pf-body">
      <div className="pf-head">
        <h2>Tercihler</h2>
        <p>Görünümü kendine göre ayarla. Seçimlerin bu cihazda saklanır.</p>
      </div>

      <Picker label="Tema rengi" value={p.theme} items={THEMES} onChange={(v) => set('theme', v)}
        render={([, name, color]) => <span className="pf-opt"><i className="pf-dot" style={{ '--c': color }} />{name}</span>} />
      <div onPointerDown={loadAllFonts}>
        <Picker label="Yazı tipi" value={p.font} items={FONTS} onChange={(v) => set('font', v)}
          render={([, name, stack]) => <span className="pf-opt" style={{ fontFamily: stack }}>{name}</span>} />
      </div>

      <Seg label="Tema modu" value={p.mode} onChange={(v) => set('mode', v)}
        options={[['light', 'Açık'], ['dark', 'Koyu'], ['system', 'Sistem']]} />
      {wide && <Seg label="Sayfa düzeni" value={p.layout} onChange={(v) => set('layout', v)}
        options={[['centered', 'Ortalanmış'], ['full', 'Tam genişlik']]} />}
      <Seg label="Üst çubuk" value={p.navbar} onChange={(v) => set('navbar', v)}
        options={[['sticky', 'Sabit'], ['scroll', 'Sayfayla kayar']]} />
      {desk && <Seg label="Menü stili" value={p.navstyle} onChange={(v) => set('navstyle', v)}
        options={[['inset', 'İç içe'], ['edge', 'Kenar'], ['floating', 'Yüzen']]} />}
      <Seg label="Menü görünümü" value={p.navlabel} onChange={(v) => set('navlabel', v)}
        options={[['auto', 'Otomatik'], ['icon', 'Simge'], ['both', 'Simge + yazı']]} />
      <Seg label="Yazı boyutu" value={p.text} onChange={(v) => set('text', v)}
        options={[['sm', 'Küçük'], ['md', 'Normal'], ['lg', 'Büyük']]} />
      <Seg label="Piyasa şeridi" value={p.ticker} onChange={(v) => set('ticker', v)}
        options={[['on', 'Göster'], ['off', 'Gizle']]} />

      <div className="pf-switches">
        <Switch label="Bakiyeleri gizle" note="Tutarlar •••• olarak görünür" on={hidden} onChange={() => setPrivacyHidden(!hidden)} />
        <Switch label="Efektler" note={fx ? 'Animasyon ve geçişler açık' : 'Sade görünüm'} on={fx} onChange={() => setFxEnabled(!fx)} />
        {fx && reducedMotion() && <Switch label="Animasyonları zorla" note="Sistemde animasyonlar kapalı" on={forced} onChange={() => setMotionForced(!forced)} />}
        {hapticsAvailable() && <Switch label="Titreşim" note="Dokunuşlarda hafif titreşim" on={vibe} onChange={() => { const next = !vibe; setHapticsEnabled(next); setVibe(next); if (next) haptic('tick'); }} />}
        <Switch label="Konfeti" note="Kayıt ekleyince kutlama" on={confetti} onChange={(e) => { const next = !confetti; setConfettiEnabled(next); if (next && e?.clientX) celebrate(e.clientX, e.clientY); }} />
      </div>

      <button type="button" className="pf-reset" onClick={reset}>Varsayılana dön</button>
    </div>
  );
}

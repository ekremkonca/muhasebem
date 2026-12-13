import React, { useEffect, useRef, useState } from 'react';
import { liveEarnings, wheelPositions } from './liveEarnings.js';

// Rolling digits: every character that changes slides up into place.
export function RollingNumber({ text, className = '' }) {
  return (
    <span className={`roll-num ${className}`} aria-hidden="true">
      {[...text].map((ch, i) => (
        <span key={`${i}-${ch}`} className={/\d/.test(ch) ? 'roll-d' : 'roll-s'}>{ch}</span>
      ))}
    </span>
  );
}

const EPS = 1e-6;
const shapeOf = (s) => s.replace(/\d/g, '0');

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];

// Smoothly flowing money counter. Positions are written straight to the DOM on
// every animation frame, so React only re-renders when the number gets a new
// digit (e.g. ₺999 → ₺1.000).
export function SmoothMoney({ getValue, format, prefix = '', running = true, className = '' }) {
  const read = () => Math.max(0, Number(getValue()) || 0) * 100 + EPS;
  const [text, setText] = useState(() => prefix + format(Math.floor(read()) / 100));
  const getRef = useRef(getValue);
  getRef.current = getValue;
  const cells = useRef([]);

  useEffect(() => {
    let raf = 0;
    let timer = 0;
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const frame = () => {
      const cents = Math.max(0, Number(getRef.current()) || 0) * 100 + EPS;
      const next = prefix + format(Math.floor(cents) / 100);
      if (shapeOf(next) !== shapeOf(text)) { setText(next); return; }
      const pos = wheelPositions(next, cents, !reduce);
      for (let i = 0; i < pos.length; i += 1) {
        const strip = cells.current[i];
        if (strip && pos[i] != null) strip.style.transform = `translateY(${(-pos[i] / DIGITS.length) * 100}%)`;
      }
      if (running && !reduce) raf = requestAnimationFrame(frame);
      else timer = setTimeout(frame, 1000);
    };
    frame();
    return () => { cancelAnimationFrame(raf); clearTimeout(timer); };
  }, [text, running, format, prefix]);

  return (
    <span className={`smooth-num ${className}`} aria-hidden="true">
      {[...text].map((ch, i) => (/\d/.test(ch)
        ? <span key={i} className="sm-d"><span className="sm-strip" ref={(el) => { cells.current[i] = el; }}>{DIGITS.map((d, k) => <span key={k}>{d}</span>)}</span><span className="sm-w">0</span></span>
        : <span key={i} className="sm-s">{ch}</span>))}
    </span>
  );
}

// Re-renders every second while the page is visible (status texts, labels);
// the digits themselves flow through SmoothMoney.
export function useLiveEarnings(input, enabled) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!enabled) return undefined;
    let timer = 0;
    const tick = () => setNow(new Date());
    const start = () => { clearInterval(timer); tick(); timer = setInterval(tick, 1000); };
    const stop = () => clearInterval(timer);
    const onVisibility = () => (document.hidden ? stop() : start());
    start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => { stop(); document.removeEventListener('visibilitychange', onVisibility); };
  }, [enabled]);
  return { ...liveEarnings({ now, ...input }), at: (date) => liveEarnings({ now: date, ...input }) };
}

export function LiveEarningsLine({ live, format }) {
  const notes = [];
  if (!live.depositActive) notes.push('Mevduat vadesi doldu');
  if (live.weekend) notes.push('Hafta sonu fon işlemiyor, pazartesi eklenir');
  else if (live.publishedToday) notes.push('Fonun bugünkü fiyatı toplamda');
  return (
    <div className={`ah-live${live.running ? ' is-running' : ' is-stopped'}`}>
      <div className="ah-live-row">
        <span className="ah-live-label"><i aria-hidden="true">⚡</i>Bugünkü kazanç</span>
        <b className="ah-live-value" aria-label={`Bugünkü kazanç ${format(live.today)}`}>
          <SmoothMoney prefix="+" format={format} running={live.running} getValue={() => live.at(new Date()).today} />
        </b>
      </div>
      <div className="ah-live-meta">
        <span className="ah-live-rate">{live.running ? `Saniyede +${format(live.perSecond)}` : 'Sayaç durdu'}</span>
        {notes.length > 0 && <span>{notes.join(' · ')}</span>}
      </div>
    </div>
  );
}

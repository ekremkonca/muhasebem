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

// Money counter whose digits slide like an odometer: each digit that changes
// rolls up to its new value (9 → 0 rolls on through the wheel's extra 0).
// Positions are written straight to the DOM; React only re-renders when the
// number gets a new digit (e.g. ₺999 → ₺1.000).
export function SmoothMoney({ getValue, format, prefix = '', running = true, className = '' }) {
  const read = () => Math.max(0, Number(getValue()) || 0) * 100 + EPS;
  const [text, setText] = useState(() => prefix + format(Math.floor(read()) / 100));
  const getRef = useRef(getValue);
  getRef.current = getValue;
  const cells = useRef([]);

  useEffect(() => {
    let timer = 0;
    let last = null;
    const pending = [];
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const put = (strip, p, animate) => {
      strip.style.transition = animate ? '' : 'none';
      strip.style.transform = `translateY(${(-p / DIGITS.length) * 100}%)`;
    };
    const frame = () => {
      const cents = Math.max(0, Number(getRef.current()) || 0) * 100 + EPS;
      const next = prefix + format(Math.floor(cents) / 100);
      if (shapeOf(next) !== shapeOf(text)) { setText(next); return; }
      const pos = wheelPositions(next, cents, false);
      const up = last == null || cents >= last;
      for (let i = 0; i < pos.length; i += 1) {
        const strip = cells.current[i];
        const d = pos[i];
        if (!strip || d == null) continue;
        const prev = strip.dataset.p == null ? null : Number(strip.dataset.p);
        if (prev === d) continue;
        strip.dataset.p = String(d);
        if (strip.dataset.wrap) continue; // finishes on the latest digit below
        if (prev == null || reduce || !up) put(strip, d, false);
        else if (d < prev) {
          strip.dataset.wrap = '1';
          put(strip, 10, true);
          pending.push(setTimeout(() => {
            delete strip.dataset.wrap;
            put(strip, 0, false);
            void strip.offsetHeight;
            const now = Number(strip.dataset.p) || 0;
            if (now > 0) put(strip, now, true);
          }, 300));
        } else put(strip, d, true);
      }
      last = cents;
      timer = setTimeout(frame, running && !reduce ? 100 : 1000);
    };
    frame();
    return () => { clearTimeout(timer); pending.forEach(clearTimeout); };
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

export function LiveEarningsPanel({ live, format }) {
  const depositNote = live.depositActive ? 'İşliyor' : 'Vade doldu';
  const fundNote = live.weekend ? 'Hafta sonu · pazartesi eklenir'
    : live.publishedToday ? 'Bugünkü fiyat toplamda'
      : live.fundActive ? 'İşliyor' : 'Durdu';
  const fundOn = !live.weekend && (live.fundActive || live.publishedToday);
  return (
    <div className={`ah-live${live.running ? ' is-running' : ' is-stopped'}`}>
      <div className="ah-live-main">
        <span className="ah-live-label"><i aria-hidden="true">⚡</i>Bugünkü kazanç</span>
        <b className="ah-live-value" aria-label={`Bugünkü kazanç ${format(live.today)}`}>
          <SmoothMoney prefix="+" format={format} running={live.running} getValue={() => live.at(new Date()).today} />
        </b>
        <span className="ah-live-rate">{live.running ? `Saniyede +${format(live.perSecond)}` : 'Sayaç durdu'}</span>
      </div>
      <div className="ah-live-part">
        <span><em className="dep" />Mevduat</span>
        <b>+{format(live.depositToday)}</b>
        <small className={live.depositActive ? 'on' : ''}>{depositNote}</small>
      </div>
      <div className="ah-live-part">
        <span><em className="fund" />Fon</span>
        <b>+{format(live.fundToday)}</b>
        <small className={fundOn ? 'on' : ''}>{fundNote}</small>
      </div>
    </div>
  );
}

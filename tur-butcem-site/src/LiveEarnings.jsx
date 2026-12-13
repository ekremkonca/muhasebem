import React, { useEffect, useState } from 'react';
import { liveEarnings } from './liveEarnings.js';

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

// Re-renders every second while the page is visible; stops in the background.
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
  return liveEarnings({ now, ...input });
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
          <RollingNumber text={`+${format(live.today)}`} />
        </b>
      </div>
      <div className="ah-live-meta">
        <span className="ah-live-rate">{live.running ? `Saniyede +${format(live.perSecond)}` : 'Sayaç durdu'}</span>
        {notes.length > 0 && <span>{notes.join(' · ')}</span>}
      </div>
    </div>
  );
}

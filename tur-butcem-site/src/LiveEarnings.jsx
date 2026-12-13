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
  if (live.running) notes.push(`saniyede +${format(live.perSecond)}`);
  if (!live.depositActive) notes.push('mevduat vadesi doldu');
  if (live.weekend) notes.push('hafta sonu fon işlemiyor');
  else if (!live.fundActive && live.today > 0) notes.push('fonun bugünkü fiyatı toplamda');
  if (!live.running) notes.push('sayaç durdu');
  const status = notes.join(' · ').replace(/^./, (c) => c.toLocaleUpperCase('tr-TR'));
  return (
    <div className={`live-earn${live.running ? ' is-running' : ' is-stopped'}`}>
      <span className="live-earn-label"><i aria-hidden="true">⚡</i>Bugünkü kazanç</span>
      <b className="live-earn-value" aria-label={`Bugünkü kazanç ${format(live.today)}`}>
        <RollingNumber text={`+${format(live.today)}`} />
      </b>
      <small>{status}</small>
    </div>
  );
}

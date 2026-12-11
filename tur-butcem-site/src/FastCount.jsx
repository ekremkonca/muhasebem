import React, { useEffect, useRef, useState } from 'react';

// Counts to the value quickly. A later change animates from the number already
// on screen, so live updates never flash back to zero.
export default function FastCount({ value, format, ready = true, replay = 0 }) {
  const target = ready ? Number(value) || 0 : 0;
  const [display, setDisplay] = useState(0);
  const shown = useRef(0);
  const lastReplay = useRef(replay);

  useEffect(() => {
    const from = lastReplay.current !== replay ? 0 : shown.current;
    lastReplay.current = replay;
    if (from === target) { setDisplay(target); return undefined; }
    let frame;
    let startedAt;
    const tick = (time) => {
      startedAt ??= time;
      const progress = Math.min(1, (time - startedAt) / 300);
      const eased = 1 - (1 - progress) ** 3;
      const next = from + (target - from) * eased;
      shown.current = next;
      setDisplay(next);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); };
  }, [target, replay]);

  return <span className="fast-count" aria-label={format(target)}>{format(display)}</span>;
}

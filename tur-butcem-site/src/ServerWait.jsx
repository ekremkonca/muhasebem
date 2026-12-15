import React, { useEffect, useRef, useState } from 'react';

// Shown while the server does not answer. Retries on its own with growing
// pauses (10 s, 20 s, 40 s, then every 60 s) so a short outage heals without
// a tap, and a stuck server is not hammered.
const DELAYS = [10, 20, 40, 60];

export default function ServerWait({ error, onRetry }) {
  const [attempt, setAttempt] = useState(0);
  const [left, setLeft] = useState(DELAYS[0]);
  const retry = useRef(onRetry);
  retry.current = onRetry;
  useEffect(() => {
    const wait = DELAYS[Math.min(attempt, DELAYS.length - 1)];
    setLeft(wait);
    const started = Date.now();
    const tick = setInterval(() => setLeft(Math.max(0, wait - Math.floor((Date.now() - started) / 1000))), 1000);
    const go = setTimeout(() => { setAttempt((n) => n + 1); retry.current(); }, wait * 1000);
    return () => { clearInterval(tick); clearTimeout(go); };
  }, [attempt]);
  return (
    <div className="auth-shell">
      <div className="auth-card">
        <h2>Sunucu bağlantısı bekleniyor</h2>
        <p>{error}</p>
        <p className="auth-wait-note">{left > 0 ? `${left} saniye içinde otomatik yeniden denenecek.` : 'Yeniden deneniyor…'}</p>
        <button className="btn primary auth-submit" onClick={onRetry}>Şimdi tekrar dene</button>
      </div>
    </div>
  );
}

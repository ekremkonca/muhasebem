import React, { useEffect, useState } from 'react';
import { navigateTo } from './navigation.js';
import { CONFETTI_EVENT, celebrate, confettiEnabled, setConfettiEnabled } from './fx.js';

// Sezon Arşivi now lives in the settings menu instead of the bottom bar.
export function ArchiveCard() {
  return (
    <button
      className="system-shortcut-card archive-shortcut-card"
      type="button"
      title="Sezon Arşivi"
      onClick={() => {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        navigateTo('/arsiv/');
      }}
    >
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="4" width="18" height="4" rx="1.2" /><path d="M5 8v10.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V8" /><path d="M10 12h4" />
      </svg>
      <span>Sezon Arşivi</span>
    </button>
  );
}

// One switch for the celebration confetti; stays in sync with Ctrl+K.
export function ConfettiToggle() {
  const [on, setOn] = useState(confettiEnabled);
  useEffect(() => {
    const sync = () => setOn(confettiEnabled());
    window.addEventListener(CONFETTI_EVENT, sync);
    return () => window.removeEventListener(CONFETTI_EVENT, sync);
  }, []);
  const toggle = (event) => {
    const next = !on;
    setConfettiEnabled(next);
    if (next) celebrate(event.clientX, event.clientY);
  };
  return (
    <button
      className={`system-shortcut-card confetti-toggle-card${on ? ' is-on' : ''}`}
      type="button"
      role="switch"
      aria-checked={on}
      title={on ? 'Konfetiyi kapat' : 'Konfetiyi aç'}
      onClick={toggle}
    >
      <i aria-hidden="true">🎉</i>
      <span>Konfeti</span>
      <b className="mini-switch" aria-hidden="true"><em /></b>
    </button>
  );
}

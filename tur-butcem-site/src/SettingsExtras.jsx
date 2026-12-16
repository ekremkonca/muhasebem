import React, { useEffect, useState } from 'react';
import { navigateTo } from './navigation.js';
import { createBackup, exportBackup, loadBackups } from './api.js';
import { lastPhoneBackup, phoneBackupAvailable, savePhoneBackup } from './nativeReminders.js';
import { CONFETTI_EVENT, celebrate, confettiEnabled, setConfettiEnabled } from './fx.js';

// Sezon Arşivi now lives in the settings menu instead of the bottom bar.
export function ArchiveCard() {
  return (
    <button
      className="system-shortcut-card archive-shortcut-card"
      data-local="1"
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

const ago = (t) => {
  if (!t) return 'henüz yok';
  const d = Math.floor((Date.now() - t) / 864e5);
  return d <= 0 ? 'bugün' : d === 1 ? 'dün' : `${d} gün önce`;
};

// Android uygulamasında: en yeni yedeği telefonun İndirilenler klasörüne kaydeder.
// Uygulama bunu haftada bir kendiliğinden de yapar.
export function PhoneBackupCard() {
  const [state, setState] = useState('idle');
  const [last, setLast] = useState(lastPhoneBackup);
  if (!phoneBackupAvailable()) return null;
  const run = async () => {
    if (state === 'busy') return;
    setState('busy');
    try {
      const where = await savePhoneBackup({ loadBackups, exportBackup, createBackup }, { force: true });
      setState(where ? 'ok' : 'fail');
      setLast(lastPhoneBackup());
    } catch { setState('fail'); }
  };
  const label = state === 'busy' ? 'Kaydediliyor…' : state === 'ok' ? 'Telefona kaydedildi ✓' : state === 'fail' ? 'Kaydedilemedi, tekrar dene' : 'Telefona yedekle';
  return (
    <button className="system-shortcut-card phone-backup-card stay-open" data-local="1" type="button" onClick={run} title="İndirilenler/RehberlikMuhasebe klasörüne kaydeder">
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="6" y="2.5" width="12" height="19" rx="2.5" /><path d="M12 7v7" /><path d="m9 11 3 3 3-3" /><path d="M10.5 18.5h3" />
      </svg>
      <span>{label}<small>Son: {ago(last)}</small></span>
    </button>
  );
}

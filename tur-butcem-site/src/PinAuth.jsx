import React, { useEffect, useRef, useState } from 'react';
import { getAuthState, login, setupPin } from './api.js';

// Shared PIN screen for every page (Muhasebe, Takvim …). Same login logic as
// before; only the look is new: brand header, PIN dots and clear wording.
function Dots({ value, label }) {
  const slots = Math.max(4, Math.min(8, value.length + (value.length < 8 ? 1 : 0)));
  return (
    <span className="pin-dots" aria-hidden="true" data-label={label}>
      {Array.from({ length: slots }, (_, i) => <i key={i} className={i < value.length ? 'on' : ''} />)}
    </span>
  );
}

export default function PinAuth({ configured, onDone, subtitle }) {
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [native, setNative] = useState(false);
  const pinRef = useRef(null);
  useEffect(() => setNative(Boolean(window.AndroidAuth?.authenticate)), []);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!/^\d{4,8}$/.test(pin)) { setError('PIN 4–8 rakam olmalı.'); return; }
    if (!configured && pin !== confirm) { setError('İki PIN birbiriyle aynı değil.'); return; }
    setBusy(true);
    try {
      configured ? await login(pin) : await setupPin(pin);
      try { window.AndroidAuth?.savePin(pin); } catch {}
      onDone();
    } catch (err) {
      try {
        const recovered = await getAuthState(true);
        if (recovered?.authenticated) {
          try { window.AndroidAuth?.savePin(pin); } catch {}
          onDone();
          return;
        }
      } catch {}
      setError(err.message || 'Giriş yapılamadı.');
      setPin('');
      pinRef.current?.focus();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-shell pin-auth">
      <form className="auth-card pin-card" onSubmit={submit} noValidate>
        <div className="pin-brand">
          <img className="auth-logo-image" src="/ek-logo-clean.png" alt="" />
          <div><strong>Rehberlik Muhasebe</strong><small>{subtitle || 'Güvenli giriş'}</small></div>
        </div>
        <span className="pin-lock" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="4.5" y="10.5" width="15" height="10" rx="2.5" /><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" /><circle cx="12" cy="15.5" r="1.3" /></svg>
        </span>
        <h1>{configured ? 'PIN ile giriş' : 'PIN oluştur'}</h1>
        <p>{configured ? 'Devam etmek için PIN kodunu gir.' : 'Hesabını korumak için 4–8 rakamlı bir PIN belirle.'}</p>

        <label className="pin-field">
          <span>PIN kodu</span>
          <input ref={pinRef} type="password" inputMode="numeric" pattern="[0-9]*" maxLength="8" autoComplete={configured ? 'current-password' : 'new-password'}
            value={pin} onChange={(e) => { setPin(e.target.value.replace(/\D/g, '')); setError(''); }} autoFocus aria-invalid={Boolean(error)} />
          <Dots value={pin} />
        </label>
        {!configured && (
          <label className="pin-field">
            <span>PIN kodu (tekrar)</span>
            <input type="password" inputMode="numeric" pattern="[0-9]*" maxLength="8" autoComplete="new-password"
              value={confirm} onChange={(e) => { setConfirm(e.target.value.replace(/\D/g, '')); setError(''); }} />
            <Dots value={confirm} />
          </label>
        )}
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button className="btn primary auth-submit" disabled={busy || pin.length < 4}>
          {busy ? 'Kontrol ediliyor…' : configured ? 'Giriş yap' : 'PIN oluştur'}
        </button>
        {native && configured && (
          <button type="button" className="btn auth-biometric" onClick={() => window.AndroidAuth.authenticate()}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="M12 11v4M8.5 9.5A4 4 0 0 1 16 11v1.5M8 13v1a4 4 0 0 0 .7 2.3M15.8 15.5a6 6 0 0 1-1.3 3.5M5.5 8A7.5 7.5 0 0 1 19.5 11v2" /></svg>
            Parmak izi ile giriş
          </button>
        )}
        <small className="pin-foot">🔒 Bağlantı şifreli · 10 dk işlem yapılmazsa oturum kapanır</small>
      </form>
    </div>
  );
}

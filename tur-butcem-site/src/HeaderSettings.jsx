import React, { useEffect, useRef, useState } from 'react';
import './styles/navigation-settings.css';
import PreferencesPanel from './PreferencesPanel.jsx';

// Dişli çark: aşağı açılan Tercihler paneli + araç kısayolları (children).
export default function HeaderSettings({ children }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null), triggerRef = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (e.type === 'keydown' && e.key !== 'Escape') return;
      if (e.type === 'pointerdown' && ref.current?.contains(e.target)) return;
      setOpen(false);
      if (e.type === 'keydown') triggerRef.current?.focus();
    };
    // Bir araç kartı (Yedekler, Çöp kutusu…) kendi penceresini açar; menü kapanır.
    // window'da yakalanır: Varlıklar sayfasındaki köprü tıklamayı document'te durduruyor.
    const tool = (e) => {
      if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
      const card = e.target.closest?.('.system-shortcut-card');
      if (card && !card.classList.contains('stay-open') && ref.current?.contains(card)) setTimeout(() => setOpen(false), 0);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    window.addEventListener('click', tool, true);
    window.addEventListener('keydown', tool, true);
    return () => {
      document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close);
      window.removeEventListener('click', tool, true); window.removeEventListener('keydown', tool, true);
    };
  }, [open]);
  return (
    <div className={`unified-settings${open ? ' is-open' : ''}`} ref={ref}>
      <button ref={triggerRef} className="icon-btn unified-settings-trigger" type="button" aria-label="Ayarlar" title="Ayarlar" aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen((o) => !o)}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.6v-.2h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1z"/></svg>
      </button>
      <div className="unified-settings-panel pf-panel" role="dialog" aria-label="Tercihler" hidden={!open}>
        {open && <PreferencesPanel />}
        <section className="pf-tools" aria-label="Araçlar">
          <p className="pf-tools-k">Araçlar</p>
          {children}
        </section>
      </div>
    </div>
  );
}

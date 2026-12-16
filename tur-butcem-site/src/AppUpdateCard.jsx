import React, { useState } from "react";

// Settings card shown only inside the Android app: asks the native side to check
// GitHub releases and, when a newer APK exists, download and install it.
export default function AppUpdateCard() {
  const [version] = useState(() => {
    try { return window.AndroidAuth?.getAppVersion?.() || ""; } catch { return ""; }
  });
  if (typeof window === "undefined" || !window.AndroidAuth?.checkForUpdate) return null;
  return (
    <button
      className="system-shortcut-card app-update-card"
      data-local="1"
      type="button"
      onClick={() => { try { window.AndroidAuth.checkForUpdate(); } catch { /* bridge unavailable */ } }}
      title="Güncellemeleri kontrol et"
    >
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M5 21h14" />
      </svg>
      <span>Güncelle{version ? <small> v{version}</small> : null}</span>
    </button>
  );
}

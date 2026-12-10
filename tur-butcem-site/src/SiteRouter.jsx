import React, { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import App from "./App.jsx";
import AssetsNav from "./AssetsNav.jsx";
import AssetsHeaderBridge from "./AssetsHeaderBridge.jsx";
import CalendarView from "./CalendarView.jsx";
import { withTourPlans } from "./tourCalendar.js";
import HomePage from "./HomePage.jsx";
import CategoryNavBridge from "./CategoryNavBridge.jsx";
import ScrollTopButton from "./ScrollTopButton.jsx";
import SearchBridge from "./SearchBridge.jsx";
import RouteBook from "./RouteBook.jsx";
import SeasonArchive from "./SeasonArchive.jsx";
import {
  createEvent,
  createRecord,
  deleteEvent,
  getAuthState,
  getAuthStateWithRetry,
  loadEvents,
  loadRecords,
  login,
  logoutAllSessions,
  setupPin,
  updateEvent,
} from "./api.js";
import { SITE_NAV_EVENT } from "./navigation.js";
import "./styles/pages.css";

const INACTIVITY_MS = 10 * 60 * 1000;

const cleanPath = (value) => {
  let p = (value || "/").replace(/\/+$/, "") || "/";
  if (p.endsWith(".html")) p = p.slice(0, -5) || "/";
  if (p.endsWith("/index")) p = p.slice(0, -6) || "/";
  return p;
};

function CalendarAuth({ configured, onDone }) {
  const [pin, setPin] = useState(""),
    [confirm, setConfirm] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [nativeBiometric, setNativeBiometric] = useState(false);
  useEffect(() => setNativeBiometric(Boolean(window.AndroidAuth)), []);
  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!/^\d{4,8}$/.test(pin)) {
      setError("PIN 4-8 rakam olmalı.");
      return;
    }
    if (!configured && pin !== confirm) {
      setError("PIN doğrulaması eşleşmiyor.");
      return;
    }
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
      setError(err.message || "Giriş yapılamadı.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="auth-shell">
      <form className="auth-card" onSubmit={submit}>
        <span className="eyebrow">TAKVİM</span>
        <h1>{configured ? "Giriş" : "İlk güvenlik kurulumu"}</h1>
        <p>
          {configured
            ? "Takvim kayıtlarını görmek için PIN gir."
            : "4-8 rakamlı PIN oluştur."}
        </p>
        <label>
          PIN
          <input
            type="password"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength="8"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
            autoFocus
          />
        </label>
        {!configured && (
          <label>
            PIN tekrar
            <input
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength="8"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value.replace(/\D/g, ""))}
            />
          </label>
        )}
        {error && <p className="auth-error">{error}</p>}
        <button className="btn primary auth-submit" disabled={busy}>
          {busy
            ? "Kontrol ediliyor..."
            : configured
              ? "Giriş yap"
              : "PIN’i oluştur"}
        </button>
        {nativeBiometric && configured && (
          <button
            type="button"
            className="btn auth-biometric"
            onClick={() => window.AndroidAuth.authenticate()}
          >
            👆 Parmak izi ile giriş
          </button>
        )}
      </form>
    </div>
  );
}

function TakvimPage() {
  const [state, setState] = useState({
    loading: true,
    configured: false,
    authenticated: false,
    error: "",
  });
  const [rows, setRows] = useState([]),
    [events, setEvents] = useState([]),
    [error, setError] = useState("");
  const load = async () => {
    setError("");
    try {
      const [records, plans] = await Promise.all([loadRecords(), loadEvents()]);
      setRows(records);
      setEvents(plans);
    } catch (err) {
      setError(err.message || "Takvim kayıtları yüklenemedi.");
    }
  };
  useEffect(() => {
    getAuthStateWithRetry()
      .then((s) => setState({ loading: false, ...s, error: "" }))
      .catch((error) => setState((s) => ({ ...s, loading: false, error: error.message || "Sunucuya bağlanılamadı." })));
  }, []);
  useEffect(() => {
    if (state.authenticated) load();
  }, [state.authenticated]);
  const persistEvent = async (event) => {
    try {
      const saved = event.id
        ? await updateEvent(event)
        : await createEvent(event);
      setEvents((current) => [
        saved,
        ...current.filter((item) => item.id !== saved.id),
      ]);
      return saved;
    } catch (err) {
      setError(err.message || "Etkinlik kaydedilemedi.");
      throw err;
    }
  };
  const removeEvent = async (id) => {
    try {
      await deleteEvent(id);
      setEvents((current) => current.filter((event) => event.id !== id));
    } catch (err) {
      setError(err.message || "Etkinlik silinemedi.");
      throw err;
    }
  };
  const convertEventToRecord = async (event) => {
    if (event.linked_record_id) return null;
    try {
      const record = await createRecord({
        id: crypto.randomUUID(), date: event.date, due_date: event.date,
        tour: event.title, guest: "", agency: event.company || "", ship: "",
        type: ["Tur Geliri", "Bahşiş", "Komisyon", "Tur Masrafı"].includes(event.category)
          ? event.category
          : event.category === "Gider" ? "Tur Masrafı" : event.category === "Tahsilat" ? "Komisyon" : "Tur Geliri",
        amount: Number(event.amount), currency: event.currency || "TRY", status: "Ödenmedi",
        paid_amount: 0, tags: "", source_event_id: event.id,
        note: event.note || "",
      });
      const updated = await updateEvent({ ...event, status: "Kesinleşti", linked_record_id: record.id });
      setRows((current) => [record, ...current]);
      setEvents((current) => current.map((item) => item.id === updated.id ? updated : item));
      return record;
    } catch (err) {
      setError(err.message || "Muhasebe kaydı oluşturulamadı.");
      throw err;
    }
  };
  if (!state.loading && state.error)
    return <div className="auth-shell"><div className="auth-card"><h2>Sunucu bağlantısı bekleniyor</h2><p>{state.error}</p><button className="btn primary auth-submit" onClick={() => window.location.reload()}>Tekrar dene</button></div></div>;
  if (!state.loading && !state.authenticated)
    return (
      <CalendarAuth
        configured={state.configured}
        onDone={() =>
          setState((s) => ({ ...s, configured: true, authenticated: true }))
        }
      />
    );
  return (
    <HomePage contentClassName="standalone-calendar-page">
      {state.authenticated && (
        <>
          {error && <p className="system-error">{error}</p>}
          <CalendarView
            rows={[]}
            events={withTourPlans(events, rows)}
            onCreateEvent={persistEvent}
            onUpdateEvent={persistEvent}
            onDeleteEvent={removeEvent}
          />
        </>
      )}
    </HomePage>
  );
}

function RedirectHome() {
  useEffect(() => {
    window.history.replaceState({}, "", "/muhasebe/");
    window.dispatchEvent(new Event(SITE_NAV_EVENT));
  }, []);
  return null;
}

export default function SiteRouter() {
  const [path, setPath] = useState(() => cleanPath(window.location.pathname));
  const pathRef = useRef(path);

  useEffect(() => {
    if (!document.documentElement.classList.contains("native-android-app")) return;
    let frame = 0;
    let timer = 0;
    const begin = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        document.documentElement.classList.add("native-fast-scroll");
        clearTimeout(timer);
        timer = window.setTimeout(() =>
          document.documentElement.classList.remove("native-fast-scroll"), 140);
      });
    };
    window.addEventListener("scroll", begin, { passive: true });
    window.addEventListener("touchmove", begin, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      document.documentElement.classList.remove("native-fast-scroll");
      window.removeEventListener("scroll", begin);
      window.removeEventListener("touchmove", begin);
    };
  }, []);

  useEffect(() => {
    getAuthState().catch(() => {});
    const sync = () => {
      const next = cleanPath(window.location.pathname);
      if (next === pathRef.current) return;
      pathRef.current = next;
      const smooth = typeof document.startViewTransition === "function" &&
        document.visibilityState === "visible" &&
        !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      if (!smooth) { setPath(next); return; }
      try { document.startViewTransition(() => flushSync(() => setPath(next))); }
      catch { setPath(next); }
    };
    window.addEventListener("popstate", sync);
    window.addEventListener(SITE_NAV_EVENT, sync);
    return () => {
      window.removeEventListener("popstate", sync);
      window.removeEventListener(SITE_NAV_EVENT, sync);
    };
  }, []);

  useEffect(() => {
    let timer;
    let signingOut = false;

    const expire = async () => {
      if (signingOut) return;
      signingOut = true;
      try {
        const state = await getAuthState(true);
        if (state?.authenticated) {
          await logoutAllSessions();
          try { window.AndroidAuth?.clearPin(); } catch {}
          window.location.replace("/muhasebe/");
        }
      } catch {
        signingOut = false;
        reset();
      }
    };

    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(expire, INACTIVITY_MS);
    };

    const activityEvents = ["pointerdown", "keydown", "touchstart", "scroll", "wheel"];
    activityEvents.forEach((eventName) =>
      window.addEventListener(eventName, reset, { passive: true }),
    );
    document.addEventListener("visibilitychange", reset);
    reset();

    return () => {
      clearTimeout(timer);
      activityEvents.forEach((eventName) => window.removeEventListener(eventName, reset));
      document.removeEventListener("visibilitychange", reset);
    };
  }, []);

  const page = useMemo(() => {
    if (path === "/muhasebe" || path === "/varliklar") return <>
      <App />
      {path === "/varliklar" && <AssetsNav />}
      {path === "/varliklar" && <AssetsHeaderBridge />}
    </>;
    if (path === "/takvim" || path === "/takvim/index") return <TakvimPage />;
    if (path === "/rota" || path === "/rota/index") return <RouteBook />;
    if (path === "/arsiv" || path === "/arsiv/index") return <SeasonArchive />;
    return <RedirectHome />;
  }, [path]);

  return (
    <>
      {page}
      <SearchBridge />
      <CategoryNavBridge />
      <ScrollTopButton />
    </>
  );
}

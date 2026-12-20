import HeaderSettings from './HeaderSettings.jsx';
import HomeCashEditor from './HomeCashEditor.jsx';
import FinanceOperations from './FinanceOperations.jsx';
import './styles/web-september-refresh.css';
"use client";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import ServerWait from "./ServerWait.jsx";
import { categoryTotals, currencyTotals, goalProgress, monthlyMetrics, seasonMetrics } from './accountingSummary.js';
import './styles/accounting-refresh.css';
import './styles/records-tools.css';
import './styles/dashboard-layout.css';
import FinanceScore from './FinanceScore.jsx';
import IncomeTrend from './IncomeTrend.jsx';
import PinAuth from './PinAuth.jsx';
import { financeScore } from './financeScore.js';
import CategoryDonut from './CategoryDonut.jsx';
import CurrencyDonuts from './CurrencyDonuts.jsx';
import TourCountDonut from './TourCountDonut.jsx';
import CashflowChart from './CashflowChart.jsx';
import { printMonthlyReport, printSeasonReport } from './reportPrint.js';
import { SeasonView, AgencyView } from './SeasonInsights.jsx';
import { seasonMonths, seasonTotals, agencyStats } from './seasonStats.js';
import AppUpdateCard from "./AppUpdateCard.jsx";
import { ArchiveCard, PhoneBackupCard } from "./SettingsExtras.jsx";
import { haptic } from "./haptics.js";
import { collectSummary, savePhoneBackup, syncCollectReminder, syncNotice, syncTourReminders, syncWidget, syncCalendarWidget, calendarWidgetData, weeklyNotice, widgetData } from "./nativeReminders.js";
import { privacyHidden } from "./privacy.js";
import QuickEntry from "./QuickEntry.jsx";
import FintechInsights, { Sparkline } from './FintechInsights.jsx';
import { RECORD_ADDED_EVENT, PALETTE_EVENT, celebrate, motionAllowed } from './fx.js';

// Counts a number up/down to its new value (effects layer). With effects off or
// "reduce motion" on, it simply renders the final value.
function CountUp({ value, format }) {
  const target = Number(value) || 0;
  const fromRef = useRef(null);
  const [shown, setShown] = useState(() => (motionAllowed() ? 0 : target));
  useEffect(() => {
    if (fromRef.current === null) fromRef.current = motionAllowed() ? 0 : target;
    const from = fromRef.current;
    if (!motionAllowed() || from === target) { fromRef.current = target; setShown(target); return undefined; }
    let frame = 0;
    const start = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - start) / 950);
      const v = from + (target - from) * (1 - Math.pow(1 - p, 3));
      fromRef.current = p < 1 ? v : target;
      setShown(p < 1 ? v : target);
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return format(shown);
}
import {
  createBackup,
  deleteBackup,
  deleteAllBackups,
  deleteAllHistory,
  deleteHistory,
  createEvent,
  createRecord,
  changePin,
  deleteEvent,
  deleteRecord,
  deleteRecords,
  exportBackup,
  getAuthStateWithRetry,
  getAuthState,
  loadBackups,
  loadEvents,
  loadHistory,
  loadCashMovements,
  loadRecords,
  loadSeasonArchives,
  loadSettings,
  loadHomeCash,
  refreshRates,
  login,
  logout,
  logoutAllSessions,
  permanentDeleteRecord,
  permanentDeleteAllTrash,
  restoreBackup,
  restoreRecord,
  saveRates,
  setupPin,
  updateRecord,
  updateRecordStatus,
  updateEvent,
} from "./api";
import MarketTicker from "./MarketTicker";
import CalendarView, { UpcomingEvents } from "./CalendarView";
import { withTourPlans } from "./tourCalendar.js";
import { navigateTo } from "./navigation";
import "./features.css";
import "./v5.css";
import "./v7.css";

const TYPES = ["Tur Geliri", "Tur Masrafı", "Bahşiş", "Komisyon"],
  CURRENCIES = ["TRY", "USD", "EUR", "GBP"],
  MIN_DATE = "2026-04-01",
  PAGE_SIZE = 20;
const INCOME_TYPES = new Set(["Tur Geliri", "Bahşiş", "Komisyon"]);
const EXPENSE_TYPES = new Set(["Tur Masrafı"]);
const REALIZED_FX_EXCHANGES = [
  { code: "USD", amount: 610, rate: 46.44 },
  { code: "GBP", amount: 320, rate: 62.34 },
  { code: "EUR", amount: 545, rate: 53.07 },
];
const TIP_COMMISSION_NET_START_DATE = "2026-04-16";
const SPENT_RODOS_EUR = 134;
// 10 Temmuz'da bankada bozdurulan dövizlerin gerçekleşmiş TL toplamı.
// Bu tutar sabittir; EV KASA bakiyeleriyle karıştırılmaz ve güncel kurla yeniden çevrilmez.
const REALIZED_FX_TRY = REALIZED_FX_EXCHANGES.reduce(
  (sum, item) => sum + item.amount * item.rate,
  0,
);
const CASH_FX_BALANCES = [
  { code: "USD", amount: 189 },
  { code: "TRY", amount: 9300 },
  { code: "EUR", amount: 134, label: "Annem" },
  { code: "EUR", amount: 20, label: "EURO" },
];
const pad = (n) => String(n).padStart(2, "0");
const localISO = (d = new Date()) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => localISO(new Date());
const uid = () => crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`;
const fmtDate = (d) =>
  new Intl.DateTimeFormat("tr-TR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(`${d}T12:00:00`));
const fmtDateTime = (d) =>
  d
    ? new Intl.DateTimeFormat("tr-TR", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(d))
    : "—";
const money = (n, c) => {
  const formatted = new Intl.NumberFormat("tr-TR", {
    style: "currency",
    currency: c,
    maximumFractionDigits: 2,
  }).format(Number(n) || 0);
  return formatted.replace(/,00$/, "");
};
const topValues = (rows, key, limit = 5) => {
  const counts = new Map();
  rows.forEach((row) => {
    const value = String(row?.[key] || "").trim();
    if (value) counts.set(value, (counts.get(value) || 0) + 1);
  });
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "tr-TR"))
    .slice(0, limit)
    .map(([value]) => value);
};

function AnimatedMoney({ value, currency }) {
  const target = Number(value) || 0;
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (target === 0) {
      setDisplay(target);
      return undefined;
    }
    const startValue = 0;
    let startedAt;
    // Start at the first frame, after the dashboard has rendered.
    const duration = 300;
    let frame;
    const tick = (time) => {
      startedAt ??= time;
      const progress = Math.min(1, (time - startedAt) / duration);
      const eased = progress;
      setDisplay(startValue + (target - startValue) * eased);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    setDisplay(startValue);
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target]);

  return (
    <span className="animated-money" data-counter="linear-300" aria-label={money(target, currency)}>
      {money(display, currency)}
    </span>
  );
}
const tidy = (v) =>
  String(v || "")
    .trim()
    .toLocaleLowerCase("tr-TR");
const normalizeStatus = (s) =>
  ["iade edildi", "iade", "refund", "refunded"].includes(tidy(s))
    ? "İade edildi"
    : ["ödendi", "odendi", "alındı", "alindi", "paid", "tahsil edildi"].includes(
    tidy(s),
  )
    ? "Ödendi"
    : "Ödenmedi";
const normalizeType = (t) => {
  const k = tidy(t);
  if (["tur geliri", "gelir", "income", "tour income"].includes(k))
    return "Tur Geliri";
  if (
    [
      "tur masrafı",
      "tur masrafi",
      "masraf",
      "gider",
      "expense",
      "tur gideri",
    ].includes(k)
  )
    return "Tur Masrafı";
  if (["bahşiş", "bahsis", "tip"].includes(k)) return "Bahşiş";
  if (["komisyon", "commission"].includes(k)) return "Komisyon";
  return TYPES.includes(t) ? t : "Tur Geliri";
};
const normalizeCurrency = (c) => {
  const x = String(c || "TRY").toUpperCase();
  return CURRENCIES.includes(x) ? x : "TRY";
};
const CALENDAR_PLACEHOLDER_NOTES = new Set([
  "takvimden oluşturuldu",
  "takvimden oluşturulmuştur",
  "takvimden eklenmiştir",
  "takvimden eklendi",
]);
const cleanRecordNote = (r) => CALENDAR_PLACEHOLDER_NOTES.has(tidy(r?.note)) ? "" : String(r?.note || "").trim();
const cleanRecordTags = (r) => r?.source_event_id && /^takvim\s*,/i.test(String(r?.tags || "")) ? "" : String(r?.tags || "").trim();
const recordPrimary = (r) => r?.source_event_id
  ? (r.tour || r.agency || r.guest || r.ship || "Kayıt")
  : (r.agency || r.tour || r.guest || r.ship || "Kayıt");
const recordSecondary = (r) => r?.source_event_id
  ? [r.agency, cleanRecordNote(r)].filter(Boolean).join(" · ")
  : (cleanRecordNote(r) || [r.guest, r.ship].filter(Boolean).join(" · "));
const receivableTitle = (r) => r?.source_event_id
  ? [r.tour, r.agency, cleanRecordNote(r)].filter(Boolean).join(" · ")
  : ([r.agency, cleanRecordNote(r)].filter(Boolean).join(" · ") || r.tour || "Kayıt");
const normalizeRecord = (r) => ({
  ...r,
  id: r.id || "",
  date: r.date || today(),
  tour: r.tour || "",
  guest: r.guest || "",
  agency: r.agency || "",
  ship: r.ship || "",
  type: normalizeType(r.type),
  amount: Number(r.amount || 0),
  currency: normalizeCurrency(r.currency),
  status: normalizeStatus(r.status),
  due_date: r.due_date || "",
  paid_amount: Number(r.paid_amount ?? (normalizeStatus(r.status) === "Ödendi" ? r.amount : 0)),
  tags: cleanRecordTags(r),
  source_event_id: r.source_event_id || "",
  note: cleanRecordNote(r),
});
const isIncome = (r) => INCOME_TYPES.has(normalizeType(r.type));
const isExpense = (r) => EXPENSE_TYPES.has(normalizeType(r.type));

// Closes a dialog with the Escape key (ignored while an inner select/date picker owns it).
function useEscapeClose(onClose) {
  const ref = useRef(onClose);
  ref.current = onClose;
  useEffect(() => {
    const onKey = (event) => { if (event.key === "Escape" && !event.defaultPrevented) ref.current?.(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

function Icon({ name, size = 18 }) {
  const p = {
    plus: <path d="M12 5v14M5 12h14" />,
    download: <path d="M12 3v12m0 0 4-4m-4 4-4-4M5 21h14" />,
    trash: (
      <>
        <path d="M4 7h16M9 7V4h6v3m3 0-1 14H7L6 7m4 4v6m4-6v6" />
      </>
    ),
    edit: (
      <>
        <path d="m4 16.5-.8 4.3 4.3-.8L19 8.5 15.5 5z" />
        <path d="m13.8 6.7 3.5 3.5" />
      </>
    ),
    filter: <path d="M4 5h16l-6 7v5l-4 2v-7z" />,
    close: <path d="m6 6 12 12M18 6 6 18" />,
    check: <path d="m5 12 4 4L19 6" />,
    chevron: <path d="m7 10 5 5 5-5" />,
    temple: (
      <>
        <path d="M3 21h18M5 18h14M6 18V10h12v8M3 10h18L12 3z" />
        <path d="M9 10v8m3-8v8m3-8v8" />
      </>
    ),
    search: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-4-4" />
      </>
    ),
    settings: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.6v-.2h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1z" />
      </>
    ),
    backup: (
      <>
        <path d="M4 5h12l4 4v10H4z" />
        <path d="M8 5v5h8V5M8 19v-5h8v5" />
      </>
    ),
    history: (
      <>
        <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
        <path d="M3 3v5h5M12 7v5l3 2" />
      </>
    ),
    logout: (
      <>
        <path d="M10 5H5v14h5M14 8l4 4-4 4M18 12H9" />
      </>
    ),
    box: (
      <>
        <path d="m3 7 9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10" />
      </>
    ),
    report: (
      <>
        <path d="M6 3h9l3 3v15H6z" />
        <path d="M9 12h6M9 16h6M9 8h3" />
      </>
    ),
  };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {p[name]}
    </svg>
  );
}

function AuthScreen({ configured, onDone }) {
  return <PinAuth configured={configured} onDone={onDone} subtitle="Muhasebe" />;
}

function EntryModal({ record, onClose, onSave, currency, quickDefaults, agencyOptions = [], typeOptions = TYPES, currencyOptions = CURRENCIES }) {
  useEscapeClose(onClose);
  const editing = Boolean(record?.id);
  const [form, setForm] = useState(
    normalizeRecord(
      record || {
        id: "",
        date: today(),
        tour: "",
        guest: "",
        agency: quickDefaults?.agency || "",
        ship: "",
        type: quickDefaults?.type || "Tur Geliri",
        amount: "",
        currency: quickDefaults?.currency || currency,
        status: "Ödendi",
        due_date: "",
        paid_amount: "",
        tags: "",
        note: "",
      },
    ),
  );
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const applyQuick = (values) => setForm((f) => normalizeRecord({ ...f, ...values, amount: f.amount }));
  const submit = async (e) => {
    e.preventDefault();
    if (!Number(form.amount) || saving) return;
    setSaving(true);
    try {
      await onSave(
        normalizeRecord({
          ...form,
          tour:
            form.tour ||
            form.agency ||
            (form.type === "Tur Geliri" ? "Tur planı" : form.type),
          id: form.id || uid(),
          amount: Number(form.amount),
        }),
      );
    } finally {
      setSaving(false);
    }
  };
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <form className="modal v7-entry" onSubmit={submit}>
        <div className="modal-head">
          <div>
            <span className="eyebrow">
              {editing ? "KAYIT DÜZENLE" : "YENİ HAREKET"}
            </span>
            <h2>{editing ? "Kaydı güncelle" : "Tur kaydı ekle"}</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Kapat" title="Kapat">
            <Icon name="close" />
          </button>
        </div>
        {!editing && (
          <div className="quick-entry-panel" aria-label="Hızlı kayıt önerileri">
            {agencyOptions.length > 0 && (
              <label className="quick-entry-select">
                <span>Sık acentalar</span>
                <select
                  value={agencyOptions.includes(form.agency) ? form.agency : ""}
                  onChange={(e) => e.target.value && applyQuick({ agency: e.target.value })}
                >
                  <option value="">Acenta seç</option>
                  {agencyOptions.map((agency) => <option key={agency}>{agency}</option>)}
                </select>
              </label>
            )}
            <label className="quick-entry-select">
              <span>İşlem</span>
              <select value={form.type} onChange={(e) => applyQuick({ type: e.target.value })}>
                {typeOptions.map((type) => <option key={type}>{type}</option>)}
              </select>
            </label>
            <label className="quick-entry-select">
              <span>Para birimi</span>
              <select value={form.currency} onChange={(e) => applyQuick({ currency: e.target.value })}>
                {currencyOptions.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
          </div>
        )}
        <div className="form-grid">
          <label>
            İşlem türü
            <select
              value={form.type}
              onChange={(e) => set("type", e.target.value)}
            >
              {TYPES.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            Tarih
            <input
              type="date"
              min={MIN_DATE}
              value={form.date}
              onChange={(e) => set("date", e.target.value)}
              required
            />
          </label>
          <label>
            Acenta
            <input
              value={form.agency}
              onChange={(e) => set("agency", e.target.value)}
              placeholder="Örn. X Travel"
            />
          </label>
          <label>
            Durum
            <select
              value={form.status}
              onChange={(e) => {
                const next = e.target.value;
                setForm((f) => ({ ...f, status: next, paid_amount: next === "Ödendi" ? f.amount : 0 }));
              }}
            >
              <option>Ödendi</option>
              <option>Ödenmedi</option>
              <option>İade edildi</option>
            </select>
          </label>
          <label>
            Tutar
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.amount}
              onChange={(e) => {
                const amount = e.target.value;
                setForm((f) => ({ ...f, amount, paid_amount: f.status === "Ödendi" ? amount : Math.min(Number(f.paid_amount || 0), Number(amount || 0)) }));
              }}
              required
            />
          </label>
          <label>
            Para birimi
            <select
              value={form.currency}
              onChange={(e) => set("currency", e.target.value)}
            >
              {CURRENCIES.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label className="wide">
            Not
            <input
              value={form.note}
              onChange={(e) => set("note", e.target.value)}
            />
          </label>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn secondary" onClick={onClose}>
            Vazgeç
          </button>
          <button className="btn primary" disabled={saving}>
            <Icon name="check" />
            {saving ? "Kaydediliyor..." : editing ? "Kaydet" : "Kaydı ekle"}
          </button>
        </div>
      </form>
    </div>
  );
}

function ReportModal({ rows, currency, convert, onExcel, onPdf, onWhatsApp, onClose }) {
  useEscapeClose(onClose);
  const [month, setMonth] = useState(today().slice(0, 7));
  const [view, setView] = useState("month");
  const metricsFor = (list) => monthlyMetrics(
    list,
    convert,
    (r) => convert({ ...r, amount: Math.max(0, Number(r.amount || 0) - Number(r.paid_amount || 0)) }),
  );
  const printSeason = () => {
    const months = seasonMonths(rows, metricsFor, convert);
    if (!months.length) return;
    printSeasonReport({ months, totals: seasonTotals(months), agencies: agencyStats(rows, convert), currency, money });
  };
  const monthRows = rows.filter((r) => r.date.startsWith(month));
  const paid = monthRows.filter((r) => r.status === "Ödendi");
  const reportMetrics = monthlyMetrics(
      monthRows,
      convert,
      (r) => convert({ ...r, amount: Math.max(0, Number(r.amount || 0) - Number(r.paid_amount || 0)) }),
    ),
    income = reportMetrics.tourIncome,
    expense = reportMetrics.expense,
    tips = paid
      .filter((r) => r.type === "Bahşiş")
      .reduce((s, r) => s + convert(r), 0),
    commission = paid
      .filter((r) => r.type === "Komisyon")
      .reduce((s, r) => s + convert(r), 0),
    tourCount = reportMetrics.tourCount,
    pending = reportMetrics.pending;
  const nativeSummary = (type) => currencyTotals(paid, type)
    .filter((item) => item.amount !== 0)
    .map((item) => money(item.amount, item.code))
    .join(" · ") || money(0, "TRY");
  const monthLabel = (() => { const [y, m] = month.split("-").map(Number); return y && m ? new Date(y, m - 1, 1).toLocaleDateString("tr-TR", { month: "long", year: "numeric" }) : month; })();
  const topTour = paid
    .filter((r) => normalizeType(r.type) === "Tur Geliri")
    .reduce((best, r) => (convert(r) > (best ? convert(best) : -1) ? r : best), null);
  const margin = income > 0 ? Math.round(((income - expense) / income) * 100) : 0;
  const whatsappText = [
    `📊 *Rehberlik Muhasebe · ${monthLabel}*`,
    "",
    `💵 Gelir: *${money(income, currency)}*`,
    `🧾 Masraf: ${money(expense, currency)}`,
    `${income - expense >= 0 ? "✅" : "⚠️"} Net: *${money(income - expense, currency)}*${income > 0 ? ` (kâr marjı %${margin})` : ""}`,
    "",
    `🚌 Tur sayısı: ${tourCount}`,
    `🪙 Bahşiş: ${nativeSummary("Bahşiş")}`,
    `🤝 Komisyon: ${nativeSummary("Komisyon")}`,
    `⏳ Bekleyen tahsilat: ${money(pending, currency)}`,
    ...(topTour ? ["", `🏆 Ayın en yüksek turu: ${topTour.tour || topTour.agency || "Tur"} · ${money(convert(topTour), currency)}`] : []),
    "",
    "_Rehberlik Muhasebe ile hazırlandı_",
  ].join("\n");
  const printReport = () => printMonthlyReport({
    month, monthLabel, currency, money, fmtDate, rows: monthRows, convert,
    metrics: { income, expense, tips, commission, tourCount, pending },
  });
  const reportText = [
    `REHBERLİK MUHASEBE — ${month}`,
    "",
    `Gelir: ${money(income, currency)}`,
    `Masraf: ${money(expense, currency)}`,
    `Net: ${money(income - expense, currency)}`,
    `Bahşiş: ${nativeSummary("Bahşiş")}`,
    `Komisyon: ${nativeSummary("Komisyon")}`,
    `Tur sayısı: ${tourCount}`,
    `Bekleyen tahsilat: ${money(pending, currency)}`,
  ].join("\n");
  return (
    <div className="modal-backdrop report-backdrop">
      <section className="modal report-modal">
        <div className="modal-head">
          <div>
            <span className="eyebrow">{view === "month" ? "AYLIK RAPOR" : view === "season" ? "SEZON RAPORU" : "ACENTA PERFORMANSI"}</span>
            <h2>{view === "month" ? `${monthLabel} özeti` : view === "season" ? "Sezon özeti" : "Acentalar"}</h2>
          </div>
          <button type="button" className="icon-btn no-print" onClick={onClose} aria-label="Kapat" title="Kapat">
            <Icon name="close" />
          </button>
        </div>
        <div className="report-views no-print" role="tablist" aria-label="Rapor türü">
          {[["month", "📅 Aylık"], ["season", "📈 Sezon"], ["agency", "🤝 Acentalar"]].map(([key, label]) => (
            <button key={key} type="button" role="tab" aria-selected={view === key} className={view === key ? "on" : ""} onClick={() => setView(key)}>{label}</button>
          ))}
        </div>
        {view === "season" && <SeasonView rows={rows} convert={convert} metricsFor={metricsFor} money={money} currency={currency} onPdf={printSeason} />}
        {view === "agency" && <AgencyView rows={rows} convert={convert} money={money} currency={currency} onPdf={printSeason} />}
        {view === "month" && <>
        <div className="report-toolbar no-print">
          <input
            type="month"
            min="2026-04"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          />
          <button className="btn primary" onClick={() => onPdf ? onPdf({ text: reportText, month, print: printReport }) : printReport()}>
            <Icon name="report" />
            Yazdır / PDF
          </button>
          <button className="btn secondary" onClick={() => onExcel?.({ rows: monthRows, month })}>
            <Icon name="download" />
            Excel
          </button>
          <button className="btn whatsapp-share" onClick={() => onWhatsApp?.({ text: whatsappText, month })}>
            WhatsApp'ta paylaş
          </button>
        </div>
        <div className="report-grid">
          <article>
            <span>Gelir</span>
            <strong>{money(income, currency)}</strong>
          </article>
          <article>
            <span>Masraf</span>
            <strong>{money(expense, currency)}</strong>
          </article>
          <article>
            <span>Net</span>
            <strong>{money(income - expense, currency)}</strong>
          </article>
          <article>
            <span>Tur sayısı</span>
            <strong>{tourCount}</strong>
          </article>
          <article>
            <span>Bahşiş</span>
            <strong>{nativeSummary("Bahşiş")}</strong>
          </article>
          <article>
            <span>Komisyon</span>
            <strong>{nativeSummary("Komisyon")}</strong>
          </article>
          <article>
            <span>Alacak</span>
            <strong>{money(pending, currency)}</strong>
          </article>
        </div>
        <div className="report-visual-summary" aria-label="Aylık grafik özeti">
          <div className="report-visual-card"><div className="report-visual-title"><span>AYLIK AKIŞ</span><b>{money(income - expense, currency)} net</b></div><div className="report-bars"><i style={{height:`${Math.max(10, Math.min(100, income / Math.max(income, expense, 1) * 100))}%`}}/><i className="expense" style={{height:`${Math.max(10, Math.min(100, expense / Math.max(income, expense, 1) * 100))}%`}}/></div><div className="report-legend"><span><i/>Gelir</span><span><i className="expense"/>Masraf</span></div></div>
          <div className="report-visual-card"><div className="report-visual-title"><span>KATEGORİLER</span><b>{monthRows.length} kayıt</b></div><div className="report-category-list">{[["💵","Gelir",income,"income"], ["🪙","Bahşiş",tips,"tips"], ["🤝","Komisyon",commission,"commission"], ["🧾","Masraf",expense,"expense"]].map(([icon,label,value,tone])=><div key={label} className={`report-cat-${tone}`}><span><b>{icon}</b>{label}</span><strong>{money(value,currency)}</strong></div>)}</div></div>
        </div>
        <div className="report-table">
          <table>
            <thead>
              <tr>
                <th>Tarih</th>
                <th>Tur</th>
                <th>Tür</th>
                <th>Durum</th>
                <th className="right">Tutar</th>
              </tr>
            </thead>
            <tbody>
              {monthRows.map((r) => (
                <tr key={r.id}>
                  <td>{fmtDate(r.date)}</td>
                  <td>{r.tour}</td>
                  <td>{r.type}</td>
                  <td>{r.status}</td>
                  <td className="right">{["Bahşiş", "Komisyon"].includes(normalizeType(r.type)) && normalizeCurrency(r.currency) !== currency ? money(r.amount, r.currency) : money(convert(r), currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>}
      </section>
    </div>
  );
}

function SecurityPanel({ onChangePin, onLogoutAll }) {
  const [pin, setPin] = useState(""), [confirm, setConfirm] = useState(""), [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  const submit = async (event) => {
    event.preventDefault();
    if (!/^\d{4,8}$/.test(pin) || pin !== confirm) { setMessage("PIN 4-8 rakam olmalı ve tekrar alanı eşleşmeli."); return; }
    setBusy(true); setMessage("");
    try { await onChangePin(pin); setPin(""); setConfirm(""); setMessage("PIN değiştirildi."); }
    catch (error) { setMessage(error.message || "PIN değiştirilemedi."); }
    finally { setBusy(false); }
  };
  return <div className="security-panel">
    <form onSubmit={submit} className="security-form">
      <div className="security-card-head"><i aria-hidden="true">✦</i><div><strong>PIN güvenliği</strong><p>Hesabın için 4–8 rakamdan oluşan yeni bir PIN belirle.</p></div></div>
      <div className="security-fields">
        <label><span>Yeni PIN</span><input type="password" inputMode="numeric" maxLength="8" placeholder="••••" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} /></label>
        <label><span>Yeni PIN tekrar</span><input type="password" inputMode="numeric" maxLength="8" placeholder="••••" value={confirm} onChange={(e) => setConfirm(e.target.value.replace(/\D/g, ""))} /></label>
      </div>
      {message && <p className="system-message">{message}</p>}
      <button className="btn primary" disabled={busy}>{busy ? "Kaydediliyor..." : "PIN’i değiştir"}</button>
    </form>
    <div className="security-danger">
      <div className="security-card-head"><i aria-hidden="true">↗</i><div><strong>Tüm cihazlardan çıkış</strong><p>Açık oturumları kapatır ve bütün cihazlarda yeniden PIN ister.</p></div></div>
      <button className="btn danger" onClick={onLogoutAll}>Tüm cihazlardan çıkış yap</button>
    </div>
  </div>;
}

function SystemPanel({
  tab,
  onClose,
  rates,
  setRates,
  ratesUpdatedAt,
  onSaveRates,
  onRefreshRates,
  backups,
  onCreateBackup,
  onRestoreBackup,
  onExportBackup,
  onDeleteBackup,
  onDeleteAllBackups,
  history,
  onDeleteHistory,
  onDeleteAllHistory,
  trash,
  onRestoreTrash,
  onPurgeTrash,
  onPurgeAllTrash,
  onChangePin,
  onLogoutAll,
}) {
  useEscapeClose(onClose);
  // Açıkken arka sayfa kaymasın.
  useEffect(() => {
    if (!tab) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [tab]);
  if (!tab) return null;
  const actionLabel = {
    create: "Kayıt oluşturuldu",
    update: "Kayıt düzenlendi",
    status: "Durum değişti",
    delete: "Çöp kutusuna taşındı",
    restore: "Geri yüklendi",
    purge: "Kalıcı silindi",
    backup_restore: "Yedek geri yüklendi",
  };
  const host = document.getElementById("root") || document.body;
  return createPortal(
    <div className="sp-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <section className="system-panel sp-modal" role="dialog" aria-modal="true" aria-label="Sistem aracı">
      <div className="system-panel-head">
        <div>
          <span className="eyebrow">SİSTEM</span>
          <h2>
            {tab === "rates"
              ? "Kur ayarları"
              : tab === "backups"
                ? "Yedekleme merkezi"
                : tab === "history"
                  ? "İşlem geçmişi"
                  : tab === "security"
                    ? "Güvenlik"
                    : "Çöp kutusu"}
          </h2>
        </div>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Kapat" title="Kapat">
          <Icon name="close" />
        </button>
      </div>
      {tab === "rates" && (
        <div className="rates-panel">
          <p>
            TRY bazlı manuel kurlar. Son güncelleme:{" "}
            <b>{fmtDateTime(ratesUpdatedAt)}</b>
          </p>
          <div className="rate-grid">
            {["USD", "EUR", "GBP"].map((c) => (
              <label key={c}>
                {c} / TRY
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={rates[c] || ""}
                  onChange={(e) =>
                    setRates((x) => ({ ...x, [c]: Number(e.target.value) }))
                  }
                />
              </label>
            ))}
          </div>
          <div className="panel-actions">
            <button className="btn secondary" onClick={onRefreshRates}>
              ↻ Güncel kurları getir
            </button>
            <button className="btn primary" onClick={onSaveRates}>
              Kurları kaydet
            </button>
          </div>
        </div>
      )}
      {tab === "backups" && (
        <div className="backup-panel">
          <div className="panel-actions">
            <button className="btn primary" onClick={onCreateBackup}>
              <Icon name="backup" />
              Şimdi yedekle
            </button>
            <button className="btn danger" disabled={!backups.length} onClick={onDeleteAllBackups}>Tümünü tamamen sil</button>
          </div>
          <div className="system-list">
            {backups.map((b) => (
              <article key={b.id}>
                <div>
                  <strong>{b.title}</strong>
                  <span>
                    {fmtDateTime(b.created_at)} ·{" "}
                    {b.kind === "auto"
                      ? "Otomatik"
                      : b.kind === "pre-restore"
                        ? "Geri yükleme öncesi"
                        : "Manuel"}
                  </span>
                </div>
                <div className="mini-actions">
                  <button onClick={() => onExportBackup(b)}>JSON</button>
                  <button onClick={() => onRestoreBackup(b)}>Geri yükle</button>
                  <button className="danger" onClick={() => onDeleteBackup(b)}>Kalıcı sil</button>
                </div>
              </article>
            ))}
            {!backups.length && <p>Henüz yedek yok.</p>}
          </div>
        </div>
      )}
      {tab === "history" && (
        <div>
          <div className="panel-actions"><button className="btn danger" disabled={!history.length} onClick={onDeleteAllHistory}>Tümünü tamamen sil</button></div>
          <div className="system-list history-list">
          {history.map((h) => (
            <article key={h.id}>
              <div>
                <strong>{actionLabel[h.action] || h.action}</strong>
                <span>
                  {fmtDateTime(h.created_at)}
                  {h.record_id ? ` · ${h.record_id.slice(0, 8)}` : ""}
                </span>
              </div>
              <div className="mini-actions">
                <button className="danger" onClick={() => onDeleteHistory(h)}>Kalıcı sil</button>
              </div>
            </article>
          ))}
          {!history.length && <p>İşlem geçmişi boş.</p>}
          </div>
        </div>
      )}
      {tab === "trash" && (
        <div>
          <div className="panel-actions"><button className="btn danger" disabled={!trash.length} onClick={onPurgeAllTrash}>Tümünü tamamen sil</button></div>
          <div className="system-list trash-list">
          {trash.map((r) => (
            <article key={r.id}>
              <div>
                <strong>{r.tour}</strong>
                <span>
                  {fmtDate(r.date)} · {money(r.amount, r.currency)} · 30 gün
                  içinde otomatik silinir
                </span>
              </div>
              <div className="mini-actions">
                <button onClick={() => onRestoreTrash(r)}>Geri al</button>
                <button className="danger-text" onClick={() => onPurgeTrash(r)}>
                  Kalıcı sil
                </button>
              </div>
            </article>
          ))}
          {!trash.length && <p>Çöp kutusu boş.</p>}
          </div>
        </div>
      )}
      {tab === "security" && <SecurityPanel onChangePin={onChangePin} onLogoutAll={onLogoutAll} />}
    </section>
    </div>,
    host,
  );
}

function PlanningInsights({ rows, allRows, convert, income, expense, pending, currency, tourCount, net }) {
  // Overdue part of the pending income (same converter, unpaid share only).
  const overdue = rows
    .filter((r) => r.status === "Ödenmedi" && isIncome(r) && r.due_date && r.due_date < today())
    .reduce((sum, r) => { const amount = Number(r.amount) || 0; const share = amount > 0 ? Math.max(0, 1 - (Number(r.paid_amount) || 0) / amount) : 1; return sum + convert(r) * share; }, 0);
  const result = financeScore({ income, expense, pending, overdue });
  const score = result.score;
  const [goal, setGoal] = useState(() => { try { return JSON.parse(localStorage.getItem("v8-goal") || "null"); } catch { return null; } });
  const [detail, setDetail] = useState(false);
  const {current: goalCurrent, percent: goalPercent} = goalProgress(net, goal?.target);
  const setTarget = () => {
    const value = Number(prompt("Hedef tutarı", goal?.target || ""));
    if (!Number.isFinite(value) || value <= 0) return;
    const next = { target: value };
    setGoal(next);
    localStorage.setItem("v8-goal", JSON.stringify(next));
  };
  return <section className="planning-insights" aria-label="Planlama finans göstergeleri">
    <FinanceScore score={score} message={result.message} onDetails={() => setDetail(true)} />
    <TourCountDonut count={tourCount} />
    <article className="planning-goal-card">
      <div className="v8-card-title"><span>Birikim hedefi</span><button className="v8-link" onClick={setTarget}>Hedef belirle</button></div>
      {goal ? <><strong className="v8-goal-value">{money(goalCurrent,currency)} <small>/ {money(goal.target,currency)}</small></strong><div className="v8-progress"><i style={{width:`${goalPercent}%`}}/></div><small>%{Math.round(goalPercent)} tamamlandı</small></> : <p className="v8-muted">Sezon için birikim hedefi ekle.</p>}
    </article>
    <IncomeTrend rows={allRows || rows} convert={convert} money={money} currency={currency} />
    {detail && <div className="v8-modal-backdrop" onClick={()=>setDetail(false)}><div className="v8-score-detail" role="dialog" aria-modal="true" aria-label="Finans skoru detayları" onClick={e=>e.stopPropagation()}><button onClick={()=>setDetail(false)} aria-label="Kapat">×</button><h3>Finans skorun {score}/100</h3><p>{result.message} Skor, gelir dengesi kartındaki sayılarla aynı kaynaktan hesaplanır.</p><ul className="score-parts">{result.parts.map((part)=><li key={part.key}><span><b>{part.label}</b><small>{part.detail}</small></span><em>{part.points}/{part.max}</em><i aria-hidden="true"><s style={{width:`${part.max?part.points/part.max*100:0}%`}}/></i></li>)}</ul><ul><li>Gelir: {money(income,currency)} · Gider: {money(expense,currency)}</li><li>Net: {money(result.net,currency)} · Bekleyen: {money(pending,currency)}</li><li>Öneri: {result.tip}</li></ul></div></div>}
  </section>;
}

function V8Enhancements({ rows, income, expense, pending, currency, tourCount, net, convert }) {
  const [customize, setCustomize] = useState(false);
  const [cardOrder, setCardOrder] = useState(() => { try { return JSON.parse(localStorage.getItem("v8-card-order") || '["score","chart","notice"]'); } catch { return ["score","chart","notice"]; } });
  const [dragCard, setDragCard] = useState(null);
  const [hidden, setHidden] = useState(() => { try { return JSON.parse(localStorage.getItem("v8-hidden-cards") || "[]"); } catch { return []; } });
  const toggle = (id) => setHidden((items) => { const next = items.includes(id) ? items.filter((x) => x !== id) : [...items, id]; try { localStorage.setItem("v8-hidden-cards", JSON.stringify(next)); } catch {} return next; });
  const moveCard = (id) => { if (!dragCard || dragCard === id) return; const next = [...cardOrder]; const from = next.indexOf(dragCard); const to = next.indexOf(id); next.splice(from, 1); next.splice(to, 0, dragCard); setCardOrder(next); localStorage.setItem("v8-card-order", JSON.stringify(next)); setDragCard(null); };
  const cats = categoryTotals(rows, convert);
  const notices = rows.filter((r) => r.status === "Ödenmedi");
  const recentRows = [...rows].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  const [trendReplay, setTrendReplay] = useState(0);
  const monthBars = Array.from({length:6}, (_, i) => { const d = new Date(); d.setMonth(d.getMonth()-5+i); const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`; const value = rows.filter(r => String(r.date||"").startsWith(key)).reduce((s,r)=>s+(r.status === "Ödendi" ? (normalizeType(r.type) === "Tur Masrafı" ? -convert(r) : normalizeType(r.type) === "Tur Geliri" ? convert(r) : 0) : 0),0); return {label:d.toLocaleDateString("tr-TR",{month:"short"}),value}; });
  return <section className="v8-enhancements" aria-label="V8 finans araçları">
    <div className="v8-enhance-head"><div><span className="eyebrow">V8 ÖZET</span><h3>Finans görünümü</h3></div><button className="btn secondary" onClick={() => setCustomize((x) => !x)}>{customize ? "Tamam" : "Kartları düzenle"}</button></div>
    {customize && <div className="v8-card-picker">{[["chart","Kategori grafiği"]].map(([id,label]) => <label key={id}><input type="checkbox" checked={!hidden.includes(id)} onChange={() => toggle(id)}/>{label}</label>)}</div>}
    <div className="v8-enhance-grid">
      {!hidden.includes("chart") && <CategoryDonut cats={cats} currency={currency} money={money} />}
    </div>
    <div className="v8-suite-grid">
      <article><div className="v8-card-title"><span>Gelir / gider trendi</span><button className="v8-link trend-replay" onClick={()=>setTrendReplay(n=>n+1)}>↻ Oynat</button></div><div className="v8-line-chart" key={trendReplay}>{monthBars.map((m,i)=><div key={i} title={`${m.label}: ${money(m.value,currency)}`}><i style={{height:`${Math.max(8,Math.min(100,m.value/(Math.max(...monthBars.map(x=>x.value),1))*100))}%`}}/><small>{m.label}</small></div>)}</div></article>
      <article className="scroll-summary"><div className="v8-card-title"><span>Yaklaşan ödemeler</span><small>{notices.length}</small></div><div className="summary-scroll" tabIndex="0" aria-label="Yaklaşan ödemeler">{notices.map(r=><div className="v8-debt" key={r.id}><span>{[r.agency, r.note].filter(Boolean).join(" · ") || r.tour || "Ödeme"}</span><b>{money(Math.max(0,Number(r.amount)-Number(r.paid_amount||0)),normalizeCurrency(r.currency))}</b></div>)}{!notices.length&&<p className="v8-muted">Yaklaşan ödeme yok.</p>}</div></article>
      <article className="scroll-summary"><div className="v8-card-title"><span>Son işlemler</span><small>{recentRows.length}</small></div><div className="summary-scroll" tabIndex="0" aria-label="Son işlemler">{recentRows.map(r=><div className="v8-debt recent-debt" key={r.id}><span>{r.tour || 'Kayıt'}<small>{r.type} · {r.date}</small></span><b>{money(r.amount, normalizeCurrency(r.currency))}</b></div>)}{!recentRows.length&&<p className="v8-muted">Henüz işlem yok.</p>}</div></article>
    </div>
    <div className="v8-suite-actions"><button className="btn secondary" onClick={()=>document.documentElement.classList.toggle("v8-colorblind")}>Erişilebilir renkler</button></div>
  </section>;
}

function MonthlySummary({ rows, currency, convert }) {
  const [month, setMonth] = useState(today().slice(0, 7));
  const monthRows = rows.filter((r) => String(r.date || "").startsWith(month));
  const paid = monthRows.filter((r) => r.status === "Ödendi");
  const incomeValue = paid.filter(isIncome).reduce((sum, row) => sum + convert(row), 0);
  const expenseValue = paid.filter(isExpense).reduce((sum, row) => sum + convert(row), 0);
  const pendingIncomeRows = monthRows.filter((r) => r.status === "Ödenmedi" && isIncome(r));
  const pendingValue = pendingIncomeRows.reduce((sum, row) => sum + convert({ ...row, amount: Math.max(0, Number(row.amount || 0) - Number(row.paid_amount || 0)) }), 0);
  const byAgency = {};
  paid.forEach((row) => {
    const key = row.agency || row.tour || "Diğer";
    byAgency[key] = (byAgency[key] || 0) + (isExpense(row) ? -convert(row) : convert(row));
  });
  const topAgency = Object.entries(byAgency).sort((a, b) => b[1] - a[1])[0] || ["—", 0];
  const categories = TYPES.map((type) => ({
    type,
    value: monthRows.filter((row) => row.type === type).reduce((sum, row) => sum + Math.abs(convert(row)), 0),
  }));
  const max = Math.max(...categories.map((item) => item.value), 1);
  return (
    <section className="monthly-summary">
      <div className="monthly-summary-head">
        <div>
          <span className="eyebrow">AYLIK ÖZET</span>
          <h3>Bu ayın net resmi</h3>
        </div>
        <input type="month" min="2026-04" value={month} onChange={(event) => setMonth(event.target.value)} />
      </div>
      <div className="monthly-summary-grid">
        <article><span>Kazanç</span><strong>{money(incomeValue, currency)}</strong><small>{paid.filter(isIncome).length} gelir kaydı</small></article>
        <article><span>Masraf</span><strong>{money(expenseValue, currency)}</strong><small>{paid.filter(isExpense).length} masraf kaydı</small></article>
        <article><span>Net</span><strong>{money(incomeValue - expenseValue, currency)}</strong><small>{monthRows.length} toplam kayıt</small></article>
        <article><span>Alacak</span><strong>{money(pendingValue, currency)}</strong><small>{pendingIncomeRows.length} bekleyen</small></article>
        <article className="wide"><span>En iyi kaynak</span><strong>{topAgency[0]}</strong><small>{money(topAgency[1], currency)}</small></article>
      </div>
      <div className="monthly-category-bars">
        {categories.map((item) => (
          <div key={item.type}>
            <span>{item.type}</span>
            <i><b style={{ width: `${Math.max(5, (item.value / max) * 100)}%` }} /></i>
            <strong>{money(item.value, currency)}</strong>
          </div>
        ))}
      </div>
    </section>
  );
}

function DailyGreeting({rows,currency,convert}){
 const now=new Date(),hour=now.getHours(),greeting=hour<12?'Günaydın':hour<18?'İyi günler':'İyi akşamlar',todayKey=localISO(now),todayRows=rows.filter(r=>r.date===todayKey&&r.status==='Ödendi');
 const todayIncome=todayRows.filter(isIncome).reduce((s,r)=>s+convert(r),0),todayTours=todayRows.filter(r=>normalizeType(r.type)==='Tur Geliri').length;
 return <article className="daily-hello summary-greeting"><div><span className="eyebrow">GÜNÜN ÖZETİ</span><h2>{greeting}, Ekrem</h2><p>Bugün <b>{todayTours} tur</b> ve <b>{money(todayIncome,currency)}</b> kayıtlı kazanç var.</p></div><div className="daily-orbit"><i/><strong>{now.getDate()}</strong><small>{now.toLocaleDateString('tr-TR',{month:'short'}).toUpperCase()}</small></div></article>;
}

function DashboardCommandCenter({ net, pending, cashValue, cashBreakdown, tourIncome, tourCount, currency, rows, convert, homeCash, onSaveHomeCash, rates, cashMovements, onCashMovementsChange }) {
  const [detail,setDetail]=useState(null);
  const [netReplay,setNetReplay]=useState(0);
  const [netProgress,setNetProgress]=useState(0);
  const [tourReplay,setTourReplay]=useState(0);
  const [tourProgress,setTourProgress]=useState(0);
  const netAnimatedRef=useRef(false);
  const lastNetReplayRef=useRef(0);
  useEffect(()=>{
    const manualReplay=netReplay!==lastNetReplayRef.current;
    lastNetReplayRef.current=netReplay;
    if(!manualReplay&&netAnimatedRef.current){
      setNetProgress(1);
      return;
    }
    if(!manualReplay&&(!Number.isFinite(net)||Math.abs(net)<0.01)) return;
    netAnimatedRef.current=true;
    let frame,start;
    setNetProgress(0);
    const tick=(now)=>{
      start??=now;
      const progress=Math.min(1,(now-start)/1800);
      setNetProgress(1-Math.pow(1-progress,2));
      if(progress<1) frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);
    return()=>cancelAnimationFrame(frame);
  },[net,netReplay]);
  useEffect(()=>{
    let frame,start;
    setTourProgress(0);
    const tick=(now)=>{
      start??=now;
      const progress=Math.min(1,(now-start)/1400);
      setTourProgress(1-Math.pow(1-progress,2));
      if(progress<1) frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);
    return()=>cancelAnimationFrame(frame);
  },[tourCount,tourReplay]);
  const unpaidExpenseItems = rows
    .filter((r) => isExpense(r) && r.status === "Ödenmedi")
    .map((r) => {
      const remaining = Math.max(0, Number(r.amount || 0) - Number(r.paid_amount || 0));
      return {
        title: r.tour || r.agency || "Tur masrafı",
        date: r.date,
        meta: "Ödenmedi · İade alınacak",
        value: convert({ ...r, amount: remaining }),
      };
    });
  const unpaidExpenseValue = unpaidExpenseItems.reduce((sum, item) => sum + item.value, 0);
  const values = [
    { label: "Tur gelirleri", value: tourIncome, tone: "income", items: rows.filter(r=>r.status==='Ödendi'&&normalizeType(r.type)==='Tur Geliri').map(r=>({title:r.tour||r.agency||'Tur geliri',date:r.date,meta:r.status,value:convert(r)})) },
    { label: "EV KASA (güncel kur)", value: cashValue, tone: "cash", items:(cashBreakdown||[]).map(r=>({title:r.label||r.code,date:'Güncel',meta:`${r.amount.toLocaleString('tr-TR')} ${r.code} · Kur ${r.rate.toLocaleString('tr-TR')}`,value:r.tryValue})) },
    { label: "Bekleyen", value: pending, tone: "pending", items:rows.filter(r=>r.status==='Ödenmedi'&&isIncome(r)).map(r=>({title:r.tour||r.agency||r.type,date:r.date,meta:r.type,value:convert({...r,amount:Math.max(0,r.amount-r.paid_amount)} )})) },
    { label: "Masraflar", value: unpaidExpenseValue, tone: "expense", items: unpaidExpenseItems },
  ];
  const max = Math.max(1, ...values.map((item) => Math.abs(item.value)));
  const cashflowMonths = useMemo(() => {
    const byMonth = new Map();
    rows.forEach((r) => {
      const key = String(r.date || "").slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(key) || r.status !== "Ödendi") return;
      const entry = byMonth.get(key) || { income: 0, expense: 0 };
      if (isIncome(r)) entry.income += convert(r);
      else if (isExpense(r)) entry.expense += convert(r);
      byMonth.set(key, entry);
    });
    const keys = [...byMonth.keys()].sort();
    if (!keys.length) return [];
    // Fill the gaps between the first and last month so the curve is honest.
    const [fy, fm] = keys[0].split("-").map(Number);
    const [ly, lm] = keys[keys.length - 1].split("-").map(Number);
    const all = [];
    for (let y = fy, m = fm; y < ly || (y === ly && m <= lm); m === 12 ? (y++, m = 1) : m++)
      all.push(`${y}-${String(m).padStart(2, "0")}`);
    return all.map((key) => {
      const [y, m] = key.split("-").map(Number);
      const label = new Date(y, m - 1, 1).toLocaleDateString("tr-TR", { month: "short" });
      return { key, label, ...(byMonth.get(key) || { income: 0, expense: 0 }) };
    });
  }, [rows, convert]);
  const cashflowDays = useMemo(() => {
    const byDay = new Map();
    rows.forEach((r) => {
      const date = String(r.date || "").slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || r.status !== "Ödendi") return;
      const entry = byDay.get(date) || { date, income: 0, expense: 0 };
      if (isIncome(r)) entry.income += convert(r);
      else if (isExpense(r)) entry.expense += convert(r);
      byDay.set(date, entry);
    });
    return [...byDay.values()];
  }, [rows, convert]);
  // Last 6 months per KPI for the sparkline, and change vs the previous month.
  const kpiTrends = useMemo(() => {
    const recent = cashflowMonths.slice(-6);
    const pendingBy = new Map();
    rows.forEach((r) => {
      if (r.status === "Ödendi" || !isIncome(r)) return;
      const key = String(r.date || "").slice(0, 7);
      pendingBy.set(key, (pendingBy.get(key) || 0) + convert(r));
    });
    const change = (values) => {
      if (values.length < 2) return null;
      const prev = values[values.length - 2], last = values[values.length - 1];
      // A tiny base month makes the percentage meaningless (e.g. +6000%), so skip it.
      const avg = values.reduce((sum, v) => sum + v, 0) / values.length;
      if (!(prev > 0) || prev < avg * 0.15) return null;
      return Math.max(-999, Math.min(999, Math.round(((last - prev) / prev) * 100)));
    };
    const build = (values) => ({ values, change: change(values) });
    return {
      income: build(recent.map((m) => m.income)),
      expense: build(recent.map((m) => m.expense)),
      pending: build(recent.map((m) => pendingBy.get(m.key) || 0)),
    };
  }, [cashflowMonths, rows, convert]);
  const hello = useMemo(() => {
    const now = new Date();
    const hour = now.getHours();
    const todayKey = localISO(now);
    return {
      greeting: hour < 6 ? 'İyi geceler' : hour < 12 ? 'Günaydın' : hour < 18 ? 'İyi günler' : 'İyi akşamlar',
      dateLabel: now.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' }),
      todayTours: rows.filter((r) => r.date === todayKey && normalizeType(r.type) === 'Tur Geliri').length,
      pendingCount: rows.filter((r) => r.status !== 'Ödendi').length,
    };
  }, [rows]);
  const KPI_META = {
    income: { badge: "Tahsil edildi", icon: <><circle cx="12" cy="12" r="9"/><path d="M9.5 6.5v11M7.7 10.2l6.7-2M7.7 13.1l6.7-2M9.5 17.5c3.9 0 6.4-1.9 6.8-5.1"/></> },
    cash: { badge: "Güncel kur", icon: <><path d="M3 10h18M5 10V20h14V10M3 10l9-6 9 6"/><path d="M9 14v3m3-3v3m3-3v3"/></> },
    pending: { badge: "Bekliyor", icon: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></> },
    expense: { badge: "İade alınacak", icon: <><path d="M4 7h16v12H4z"/><path d="M4 7l2-3h12l2 3M9 12h6"/></> },
  };
  return (
    <section className="command-dashboard ab-dashboard" aria-label="Sezon özeti">
      <div className="ab-hello">
        <div>
          <h2>{hello.greeting}, Ekrem <span className="ab-hello-wave" aria-hidden="true">👋</span></h2>
          <p>{hello.dateLabel} · {hello.todayTours ? <>Bugün <b>{hello.todayTours} tur</b> kaydın var.</> : hello.pendingCount ? <><b>{hello.pendingCount} bekleyen</b> ödemeyi takip etmeyi unutma.</> : <>Bugün için kayıtlı tur yok, keyfine bak.</>}</p>
        </div>
        <button type="button" className="ab-cmdk" onClick={() => window.dispatchEvent(new Event(PALETTE_EVENT))} aria-label="Komut paletini aç (Ctrl+K)">
          Hızlı komut <kbd>Ctrl K</kbd>
        </button>
      </div>
      <div className="ab-kpi-grid" aria-label="Gelir, kasa, bekleyen ve masraf dağılımı">
        {values.map((item) => {
          const meta = KPI_META[item.tone];
          const share = Math.round((Math.abs(item.value) / max) * 100);
          return <button type="button" onClick={()=>setDetail(item)} key={item.label} className={`ab-kpi ab-tone-${item.tone}`} aria-label={`${item.label}: ${money(item.value, currency)}. Detayları aç`}>
            <span className="ab-kpi-top">
              <span className="ab-kpi-icon" aria-hidden="true"><svg viewBox="0 0 24 24">{meta.icon}</svg></span>
              <span className="ab-badge">{meta.badge}</span>
            </span>
            <small className="ab-kpi-label">{item.label}</small>
            <span className="ab-kpi-mid">
              <strong className="ab-kpi-value"><CountUp value={item.value} format={(v) => money(v, currency)} /></strong>
              {kpiTrends[item.tone] && <Sparkline values={kpiTrends[item.tone].values} label={`${item.label}: son ${kpiTrends[item.tone].values.length} ayın eğilimi`} />}
            </span>
            {Number.isFinite(kpiTrends[item.tone]?.change) && (() => {
              const change = kpiTrends[item.tone].change;
              const good = item.tone === "income" ? change >= 0 : change <= 0;
              return <span className={`ab-kpi-trend ${good ? "good" : "bad"}`}><b aria-hidden="true">{change >= 0 ? "↑" : "↓"}</b> %{Math.abs(change)} <small>önceki aya göre</small></span>;
            })()}
            <span className="ab-kpi-foot">
              <span className="ab-kpi-bar" aria-hidden="true"><i style={{ width: `${Math.max(item.value ? 4 : 0, share)}%` }} /></span>
              <em>{item.items.length} kayıt</em>
            </span>
          </button>;
        })}
      </div>
      <div className="ab-hero-grid">
      <CashflowChart days={cashflowDays} currency={currency} money={money} />
      <article className="command-net">
        <header className="season-net-head">
          <span>SEZON NET GELİR</span>
          <button type="button" className="season-tour-counter" onClick={()=>setTourReplay(value=>value+1)} aria-label={`${tourCount} tur. Animasyonu yeniden başlat`} title="Tur sayacını yeniden oynat">
            <svg viewBox="0 0 44 44" aria-hidden="true">
              <circle className="season-tour-track" cx="22" cy="22" r="18" />
              <circle className="season-tour-fill" cx="22" cy="22" r="18" pathLength="100" strokeDasharray="100" strokeDashoffset={100-tourProgress*100} />
            </svg>
            <span><strong>{Math.round(tourCount*tourProgress)}</strong><small>TUR</small></span>
          </button>
        </header>
        <button className="season-net-dial" onClick={(event)=>{setNetReplay(value=>value+1);celebrate(event.clientX,event.clientY)}} aria-label={`${money(net,currency)} sezon net geliri. Animasyonu yeniden başlat`} title="Dolumu yeniden başlat">
          <svg viewBox="0 0 120 120" aria-hidden="true"><circle className="season-net-track" cx="60" cy="60" r="50"/><circle className="season-net-fill" cx="60" cy="60" r="50" pathLength="100" strokeDasharray="100" strokeDashoffset={100-netProgress*100}/></svg>
          <span aria-hidden="true"><strong>{money(net*netProgress,currency)}</strong><small>NET GELİR</small></span>
        </button>
        <p>Daireye dokunarak yeniden oynat</p>
      </article>
      </div>
        <div className="ab-mid-grid">
        <FintechInsights rows={rows} convert={convert} currency={currency} money={money} isIncome={isIncome} normalizeType={normalizeType} onDetail={setDetail} />
        <div className="command-pulse-actions ab-actions-row">
          <article className="pulse-cash-card home-cash-kasa-card">
            <span className="pulse-action-ring" aria-hidden="true">₺</span>
            <span className="pulse-action-copy"><small>EV KASA</small><b>{homeCash.map((item)=>money(item.amount,item.code)).join(' · ')}</b></span>
            <HomeCashEditor balances={homeCash} onSave={onSaveHomeCash} rates={rates}/>
          </article>
          <FinanceOperations rates={rates} movements={cashMovements} onMovementsChange={onCashMovementsChange}/>
        </div>
        </div>
      {detail&&<div className="pulse-detail-backdrop" role="dialog" aria-modal="true" onMouseDown={e=>e.target===e.currentTarget&&setDetail(null)}><section className="pulse-detail"><header><div><span>FİNANS PULSU</span><h3>{detail.label}</h3><b>{money(detail.value,currency)}</b></div><button onClick={()=>setDetail(null)}>×</button></header><div className="pulse-detail-list">{[...detail.items].sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))).map((item,index)=><article key={`${item.title}-${index}`}><time>{item.date==='Güncel'?'Güncel':fmtDate(item.date)}</time><span><b>{item.title}</b><small>{item.meta}</small></span><strong>{money(item.value,currency)}</strong></article>)}{!detail.items.length&&<p>Kayıt bulunamadı.</p>}</div></section></div>}
    </section>
  );
}

function VisualExperience({rows,income,expense,pending,tourCount,currency,convert}){
  const agencies={};rows.filter(r=>r.status==='Ödendi').forEach(r=>{const key=r.agency||r.tour||'Diğer';agencies[key]=(agencies[key]||0)+(isExpense(r)?-convert(r):convert(r))});
  const top=Object.entries(agencies).sort((a,b)=>b[1]-a[1]).slice(0,4);
  return <section className="visual-experience visual-experience-compact"><article className="agency-showcase"><span>ACENTA PROFİLLERİ</span><div>{top.map(([name,value],index)=><div key={name}><i>{String(name).split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase()}</i><span><b>{name}</b><small>{money(value,currency)}</small></span><em>#{index+1}</em></div>)}</div></article></section>
}

function CompactReceivables({rows,currency,convertOutstanding,keepNativeCurrency,onPaid}){
 const open=rows.filter(r=>r.status==='Ödenmedi'&&isIncome(r)).sort((a,b)=>convertOutstanding(b)-convertOutstanding(a)),total=open.reduce((s,r)=>s+convertOutstanding(r),0);
  return <section className="compact-receivables"><div className="panel-title"><div><span className="eyebrow">ALACAKLAR</span><h2>{money(total,currency)}</h2></div><span>{open.length} kayıt</span></div><div className="compact-receivable-list">{open.slice(0,6).map(r=><article key={r.id}><div><strong>{receivableTitle(r)}</strong><small>{r.type} · {fmtDate(r.date)}</small></div><div><b>{keepNativeCurrency(r)?money(Math.max(0,r.amount-r.paid_amount),r.currency):money(convertOutstanding(r),currency)}</b><button onClick={()=>onPaid(r)}>Ödendi yap</button></div></article>)}{!open.length&&<p className="empty-mini">Bekleyen alacak yok.</p>}</div></section>
}

function Dashboard({ onSignedOut }) {
  const [rows, setRows] = useState([]),
    [events, setEvents] = useState([]),
    [currency, setCurrency] = useState("TRY"),
    [rates, setRates] = useState({ TRY: 1, USD: 46.3, EUR: 53, GBP: 62.3 }),
    [ratesUpdatedAt, setRatesUpdatedAt] = useState(null),
    [homeCash, setHomeCash] = useState(CASH_FX_BALANCES),
    [cashMovements, setCashMovements] = useState([]),
    [activeSeason, setActiveSeason] = useState({title:'Aktif Sezon',startDate:MIN_DATE}),
    [entryDate, setEntryDate] = useState(""),
    [typeFilter, setTypeFilter] = useState("Tümü"),
    [statusFilter, setStatusFilter] = useState("Tümü"),
    [currencyFilter, setCurrencyFilter] = useState("Tümü"),
    [agencyFilter, setAgencyFilter] = useState("Tümü"),
    [amountMin, setAmountMin] = useState(""),
    [amountMax, setAmountMax] = useState(""),
    [sortOrder, setSortOrder] = useState("desc"),
    [search, setSearch] = useState(""),
    [datePreset, setDatePreset] = useState("all"),
    [customFrom, setCustomFrom] = useState(MIN_DATE),
    [customTo, setCustomTo] = useState(today()),
    [page, setPage] = useState(1),
    [modal, setModal] = useState(null),
    [reportOpen, setReportOpen] = useState(false),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [selected, setSelected] = useState([]),
    [toolTab, setToolTab] = useState(""),
    [backups, setBackups] = useState([]),
    [history, setHistory] = useState([]),
    [trash, setTrash] = useState([]),
    [undo, setUndo] = useState(null),
    [installPrompt, setInstallPrompt] = useState(null),
    [recordToolsOpen, setRecordToolsOpen] = useState(false),
    [recordsCollapsed, setRecordsCollapsed] = useState(() => {
      try {
        return localStorage.getItem("records-collapsed") === "1";
      } catch {
        return false;
      }
    });
  const [expandedMobileRecord, setExpandedMobileRecord] = useState(null);
  const undoTimer = useRef(null);

  const refresh = async () => {
    setLoading(true);
    setError("");
    try {
      const [r, s, b, h, e, movements, seasons] = await Promise.all([
        loadRecords(),
        loadSettings(),
        loadBackups(),
        loadHistory(50),
        loadEvents(),
        loadCashMovements(),
        loadSeasonArchives(),
      ]);
      const seasonStart=seasons?.active?.startDate||MIN_DATE;
      setActiveSeason(seasons?.active||{title:'Aktif Sezon',startDate:MIN_DATE});
      setCustomFrom(seasonStart);
      setRows(r.map(normalizeRecord));
      setEvents(e);
      setRates(s.rates);
      setRatesUpdatedAt(s.updatedAt);
      setHomeCash((await loadHomeCash()).balances);
      setCashMovements(movements);
      setBackups(b.backups || []);
      setHistory(h.history || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    refresh();
  }, []);
  useEffect(() => {
    const handler = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);
  const convertAmount = (amount, from, to) => {
    const value = Number(amount || 0),
      src = normalizeCurrency(from),
      dst = normalizeCurrency(to);
    if (src === dst) return value;
    const tryValue = value * (Number(rates[src]) || 1);
    return dst === "TRY" ? tryValue : tryValue / (Number(rates[dst]) || 1);
  };
  const converted = (r) => convertAmount(r.amount, r.currency, currency);
  const convertedOutstanding = (r) =>
    convertAmount(Math.max(0, r.amount - r.paid_amount), r.currency, currency);
  const keepNativeCurrency = (r) =>
    ["Bahşiş", "Komisyon"].includes(normalizeType(r.type)) &&
    normalizeCurrency(r.currency) !== currency;
  const accountingValue = (r) => converted(r);
  const accountingOutstanding = (r) => convertedOutstanding(r);

  const dateRange = useMemo(() => {
    const now = new Date(),
      to = today();
    if (datePreset === "today") return [to, to];
    if (datePreset === "week") {
      const d = new Date(now),
        offset = (d.getDay() + 6) % 7;
      d.setDate(d.getDate() - offset);
      return [localISO(d), to];
    }
    if (datePreset === "month")
      return [`${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`, to];
    if (datePreset === "year") return [`${now.getFullYear()}-01-01`, to];
    if (datePreset === "custom")
      return [customFrom || activeSeason.startDate || MIN_DATE, customTo || to];
    return ["0001-01-01", "9999-12-31"];
  }, [datePreset, customFrom, customTo, activeSeason.startDate]);
  const seasonRows = useMemo(
    () => rows.filter((r) => r.date >= (activeSeason.startDate||MIN_DATE)),
    [rows,activeSeason.startDate],
  );
  const calendarEvents = useMemo(
    () => withTourPlans(events, seasonRows),
    [events, seasonRows],
  );
  // The server keeps records and calendar events in step; refresh the events
  // after any record change so "Yaklaşan etkinlikler" never shows stale plans.
  const eventsSynced = useRef(false);
  useEffect(() => {
    if (loading) return undefined;
    if (!eventsSynced.current) { eventsSynced.current = true; return undefined; }
    const timer = setTimeout(() => { loadEvents().then(setEvents).catch(() => {}); }, 700);
    return () => clearTimeout(timer);
  }, [rows, loading]);
  useEffect(() => { if (!loading) syncTourReminders(calendarEvents); }, [calendarEvents, loading]);
  // Android: her pazartesi 10:00 tahsilat hatırlatması için özet.
  useEffect(() => {
    if (loading) return;
    syncCollectReminder(collectSummary(rows, {
      isIncome,
      outstandingTRY: (r) => convertAmount(Math.max(0, Number(r.amount || 0) - Number(r.paid_amount || 0)), r.currency, "TRY"),
    }));
  }, [rows, rates, loading]);
  // Android: ana ekran widget'ı ve pazar 20:00 haftalık özet.
  const [maskTick, setMaskTick] = useState(0);
  useEffect(() => {
    const onMask = () => setMaskTick((n) => n + 1);
    window.addEventListener("muhasebe:privacy-change", onMask);
    return () => window.removeEventListener("muhasebe:privacy-change", onMask);
  }, []);
  useEffect(() => {
    if (loading) return;
    const valueTRY = (r) => convertAmount(r.amount, r.currency, "TRY");
    const outstandingTRY = (r) => convertAmount(Math.max(0, Number(r.amount || 0) - Number(r.paid_amount || 0)), r.currency, "TRY");
    syncWidget(widgetData(rows, calendarEvents, { isIncome, isExpense, valueTRY, outstandingTRY, hidden: privacyHidden() }));
    syncCalendarWidget(calendarWidgetData(calendarEvents));
    syncNotice("weekly", weeklyNotice(rows, { isIncome, isTour: (r) => normalizeType(r.type) === "Tur Geliri", valueTRY, outstandingTRY }));
  }, [rows, calendarEvents, rates, loading, maskTick]);
  // Android: haftada bir en yeni yedeği telefona kaydet (sessizce, hata olursa sonra yine dener).
  const phoneBackupTried = useRef(false);
  useEffect(() => {
    if (loading || phoneBackupTried.current) return;
    phoneBackupTried.current = true;
    const t = setTimeout(() => { savePhoneBackup({ loadBackups, exportBackup, createBackup }).catch(() => {}); }, 4000);
    return () => clearTimeout(t);
  }, [loading]);
  const accountingRows = useMemo(
    () =>
      rows.filter(
        (r) =>
          r.date >= dateRange[0] &&
          r.date <= dateRange[1],
      ),
    [rows, dateRange],
  );
  const filteredRows = useMemo(() => {
    const q = tidy(search);
    const min = amountMin === "" ? null : Number(amountMin);
    const max = amountMax === "" ? null : Number(amountMax);
    return accountingRows
      .filter(
        (r) => {
          const value = Math.abs(accountingValue(r));
          return (
          (!entryDate || r.date.slice(0, 10) === entryDate) && (typeFilter === "Tümü" || r.type === typeFilter) &&
          (statusFilter === "Tümü" || r.status === statusFilter) &&
          (currencyFilter === "Tümü" || normalizeCurrency(r.currency) === currencyFilter) &&
          (agencyFilter === "Tümü" || (r.agency || "Acentasız") === agencyFilter) &&
          (min === null || value >= min) &&
          (max === null || value <= max) &&
          (!q ||
            [r.tour, r.guest, r.agency, r.ship, r.note, r.tags, r.type, r.status].some(
              (v) => tidy(Array.isArray(v) ? v.join(" ") : v).includes(q),
            ))
          );
        },
      )
      .sort((a, b) =>
        sortOrder === "asc"
          ? a.date.localeCompare(b.date)
          : b.date.localeCompare(a.date),
      );
  }, [accountingRows, entryDate, typeFilter, statusFilter, currencyFilter, agencyFilter, amountMin, amountMax, sortOrder, search, currency, rates]);
  useEffect(() => { setPage(1); }, [search, entryDate, typeFilter, statusFilter, currencyFilter, agencyFilter, amountMin, amountMax, datePreset, customFrom, customTo]);
  const paid = seasonRows.filter((r) => r.status === "Ödendi"),
    metrics = seasonMetrics(seasonRows, accountingValue, accountingOutstanding),
    tourIncome = metrics.tourIncome,
    postJulyTipCommissionIncome = paid
      .filter((r) =>
        r.date >= TIP_COMMISSION_NET_START_DATE &&
        (r.currency || "TRY") === "TRY" &&
        ["Bahşiş", "Komisyon"].includes(normalizeType(r.type))
      )
      .reduce((s, r) => s + accountingValue(r), 0),
    expense = metrics.expense,
    pending = metrics.pending,
    // Yalnızca girdi tur gelirleri eksi masraflar; döviz satışı burada yoktur.
    operatingNet = tourIncome - expense,
    // Sezon sayacı takvimdeki aylık sayaçlarla aynı birleşik kaynağı kullanır.
    // Böylece eski muhasebe kayıtlarından üretilen planlar da eksiksiz sayılır.
    tourCount = calendarEvents
      .filter((event) => event.status !== "İptal" && String(event.date || "").slice(0, 10) >= (activeSeason.startDate||MIN_DATE))
      .reduce((sum, event) => sum + Math.max(0, Number(event.tourCount ?? 1)), 0),
    average = tourCount ? operatingNet / tourCount : 0;
  const tipTotals = currencyTotals(seasonRows, 'Bahşiş', true);
  const commissionTotals = currencyTotals(seasonRows, 'Komisyon', true);
  const cashFxTotals = homeCash.map((item) => ({ ...item }));
  const cashFxTryBreakdown = homeCash.map((item) => {
    const rate = Number(rates?.[item.code]) || 0;
    return { ...item, rate, tryValue: item.amount * rate };
  });
  const cashFxTryValue = cashFxTryBreakdown.reduce(
    (sum, item) => sum + item.tryValue,
    0,
  );
  const cashFxValue = convertAmount(cashFxTryValue, "TRY", currency),
    legacySeasonAdjustments = (activeSeason.startDate||MIN_DATE) <= '2026-07-10',
    realizedFxValue = legacySeasonAdjustments ? convertAmount(REALIZED_FX_TRY, "TRY", currency) : 0,
    spentRodosValue = legacySeasonAdjustments ? convertAmount(SPENT_RODOS_EUR, "EUR", currency) : 0,
    // Döviz bozumları gelir değildir; yalnızca mevcut paranın para birimini değiştirir.
    // 10 Temmuz sabit başlangıç tutarı korunur, yeni kasa hareketleri net gelire eklenmez.
    income = tourIncome + realizedFxValue + postJulyTipCommissionIncome + spentRodosValue,
    net = income - expense;
  const topTour = useMemo(() => {
    const m = {};
    paid
      .filter((r) => normalizeType(r.type) === "Tur Geliri")
      .forEach((r) => (m[r.tour] = (m[r.tour] || 0) + accountingValue(r)));
    return Object.entries(m).sort((a, b) => b[1] - a[1])[0] || ["—", 0];
  }, [paid, currency, rates]);
  const topCommission = useMemo(() => {
    const m = {};
    paid
      .filter((r) => r.type === "Komisyon")
      .forEach((r) => {
        const k = r.agency || r.guest || r.ship || "Diğer";
        m[k] = (m[k] || 0) + accountingValue(r);
      });
    return Object.entries(m).sort((a, b) => b[1] - a[1])[0] || ["—", 0];
  }, [paid, currency, rates]);
  const monthDelta = useMemo(() => {
    const now = new Date(),
      current = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`,
      prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1),
      prev = `${prevDate.getFullYear()}-${pad(prevDate.getMonth() + 1)}`;
    const calc = (m) =>
      rows
        .filter((r) => r.date.startsWith(m) && r.status === "Ödendi")
        .reduce((s, r) => {
          const type = normalizeType(r.type);
          if (type === "Tur Masrafı") return s - accountingValue(r);
          if (type === "Tur Geliri") return s + accountingValue(r);
          return s;
        }, 0);
    const a = calc(current),
      b = calc(prev);
    return b === 0 ? (a ? 100 : 0) : ((a - b) / Math.abs(b)) * 100;
  }, [rows, currency, rates]);
  const receivables = useMemo(
    () =>
      seasonRows
        .filter((r) => r.status === "Ödenmedi" && isIncome(r))
        .sort((a, b) => convertedOutstanding(b) - convertedOutstanding(a)),
    [seasonRows, currency, rates],
  );
  const cashForecast = useMemo(() => {
    const end = new Date();
    end.setDate(end.getDate() + 30);
    const endKey = localISO(end);
    const expectedIn = rows.filter((r) => isIncome(r) && r.status === "Ödenmedi" && (r.due_date || r.date) <= endKey).reduce((s, r) => s + accountingOutstanding(r), 0);
    const expectedOut = rows.filter((r) => isExpense(r) && r.status === "Ödenmedi" && (r.due_date || r.date) <= endKey).reduce((s, r) => s + accountingOutstanding(r), 0);
    return { expectedIn, expectedOut, net: expectedIn - expectedOut };
  }, [rows, currency, rates]);
  const pageCount = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  useEffect(
    () => setPage(1),
    [
      typeFilter,
      statusFilter,
      sortOrder,
      search,
      datePreset,
      customFrom,
      customTo,
    ],
  );
  useEffect(() => {
    if (page > pageCount) setPage(pageCount);
  }, [page, pageCount]);
  const pageRows = filteredRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    ids = filteredRows.map((r) => r.id),
    all = ids.length > 0 && ids.every((id) => selected.includes(id));
  const agencyOptions = useMemo(() => topValues(rows, "agency", 8), [rows]);
  const quickDefaults = useMemo(() => ({
    agency: agencyOptions[0] || "",
    type: topValues(rows, "type", 1)[0] || "Tur Geliri",
    currency: topValues(rows, "currency", 1)[0] || currency,
  }), [rows, agencyOptions, currency]);
  const reloadSide = async (tab) => {
    setToolTab(tab);
    try {
      if (tab === "trash")
        setTrash((await loadRecords(true)).map(normalizeRecord));
      if (tab === "backups") setBackups((await loadBackups()).backups || []);
      if (tab === "history") setHistory((await loadHistory(100)).history || []);
    } catch (e) {
      setError(e.message);
    }
  };
  const persist = async (r) => {
    const record = normalizeRecord(r);
    try {
      const isUpdate = Boolean(record.id && rows.some((x) => x.id === record.id));
      const saved = isUpdate
          ? await updateRecord(record)
          : await createRecord(record);
      setRows((x) => [
        normalizeRecord(saved),
        ...x.filter((a) => a.id !== record.id && a.id !== saved.id),
      ]);
      setModal(null);
      window.dispatchEvent(new CustomEvent(RECORD_ADDED_EVENT, { detail: { id: saved.id, isUpdate } }));
      const wasPaid = isUpdate && rows.some((x) => x.id === record.id && x.status === "Ödendi");
      if (record.status === "Ödendi" && INCOME_TYPES.has(record.type) && !wasPaid) celebrate();
      setHistory((await loadHistory(50)).history || []);
    } catch (e) {
      setError(e.message);
      throw e;
    }
  };
  const persistEvent = async (event) => {
    try {
      const saved = event.id
        ? await updateEvent(event)
        : await createEvent(event);
      setEvents((current) => [
        saved,
        ...current.filter((item) => item.id !== saved.id),
      ]);
      // Calendar writes create/update the linked accounting row on the server.
      // Refresh the visible ledger immediately so Girdiler and Alacaklar stay in sync.
      const refreshedRows = await loadRecords();
      setRows(refreshedRows.map(normalizeRecord));
      setHistory((await loadHistory(50)).history || []);
      return saved;
    } catch (e) {
      setError(e.message);
      throw e;
    }
  };
  const removeEvent = async (id) => {
    try {
      await deleteEvent(id);
      setEvents((current) => current.filter((event) => event.id !== id));
      setHistory((await loadHistory(50)).history || []);
    } catch (e) {
      setError(e.message);
      throw e;
    }
  };
  const convertEventToRecord = async (event) => {
    if (event.linked_record_id) return null;
    const record = normalizeRecord({
      id: uid(), date: event.date, due_date: event.date,
      tour: event.title, guest: "", agency: event.company || "", ship: "",
      type: ["Tur Geliri", "Bahşiş", "Komisyon", "Tur Masrafı"].includes(event.category)
        ? event.category
        : event.category === "Gider" ? "Tur Masrafı" : event.category === "Tahsilat" ? "Komisyon" : "Tur Geliri",
      amount: Number(event.amount), currency: event.currency || "TRY",
      status: "Ödenmedi", paid_amount: 0, tags: "",
      source_event_id: event.id, note: event.note || "",
    });
    const saved = await createRecord(record);
    const updatedEvent = await updateEvent({ ...event, status: "Kesinleşti", linked_record_id: saved.id });
    setRows((current) => [normalizeRecord(saved), ...current]);
    setEvents((current) => current.map((item) => item.id === updatedEvent.id ? updatedEvent : item));
    return saved;
  };
  const setRecordStatus = async (r, next) => {
    const old = r;
    setRows((x) => x.map((a) => (a.id === r.id ? { ...a, status: next, paid_amount: next === "Ödendi" ? a.amount : 0 } : a)));
    try {
      await updateRecordStatus(r.id, next);
      if (next === "Ödendi") { haptic("success"); celebrate(); }
      setHistory((await loadHistory(50)).history || []);
    } catch (e) {
      setRows((x) => x.map((a) => (a.id === r.id ? old : a)));
      setError(e.message);
    }
  };
  const status = async (r) => {
    const next = r.status === "Ödendi" ? "Ödenmedi" : "Ödendi";
    await setRecordStatus(r, next);
  };
  const armUndo = (deletedRows) => {
    haptic("warning");
    if (undoTimer.current) clearTimeout(undoTimer.current);
    setUndo({ rows: deletedRows, seconds: 10 });
    undoTimer.current = setTimeout(() => setUndo(null), 10000);
  };
  useEffect(() => {
    if (!undo) return;
    const i = setInterval(
      () =>
        setUndo((u) => (u ? { ...u, seconds: Math.max(0, u.seconds - 1) } : u)),
      1000,
    );
    return () => clearInterval(i);
  }, [Boolean(undo)]);
  const remove = async (r) => {
    if (!window.confirm("Kayıt çöp kutusuna taşınsın mı?")) return;
    setRows((x) => x.filter((a) => a.id !== r.id));
    try {
      await deleteRecord(r.id);
      armUndo([r]);
    } catch (e) {
      setRows((x) => [r, ...x]);
      setError(e.message);
    }
  };
  const removeSelected = async () => {
    if (
      !selected.length ||
      !window.confirm(`${selected.length} kayıt çöp kutusuna taşınsın mı?`)
    )
      return;
    const gone = rows.filter((r) => selected.includes(r.id));
    setRows((x) => x.filter((a) => !selected.includes(a.id)));
    setSelected([]);
    try {
      await deleteRecords(gone.map((r) => r.id));
      armUndo(gone);
    } catch (e) {
      setRows((x) => [...gone, ...x]);
      setError(e.message);
    }
  };
  const undoDelete = async () => {
    if (!undo) return;
    const copy = undo.rows;
    if (undoTimer.current) clearTimeout(undoTimer.current);
    setUndo(null);
    try {
      for (const r of copy) await restoreRecord(r.id);
      setRows((x) => [...copy, ...x]);
    } catch (e) {
      setError(e.message);
      refresh();
    }
  };
  const restoreTrashItem = async (r) => {
    await restoreRecord(r.id);
    setTrash((x) => x.filter((a) => a.id !== r.id));
    setRows((x) => [r, ...x]);
    setHistory((await loadHistory(50)).history || []);
  };
  const purgeTrashItem = async (r) => {
    if (
      !window.confirm(
        "Bu kayıt kalıcı olarak silinsin mi? Bu işlem geri alınamaz.",
      )
    )
      return;
    await permanentDeleteRecord(r.id);
    setTrash((x) => x.filter((a) => a.id !== r.id));
  };
  const saveRateSettings = async () => {
    try {
      const s = await saveRates(rates);
      setRates(s.rates);
      setRatesUpdatedAt(s.updatedAt);
      setToolTab("");
    } catch (e) {
      setError(e.message);
    }
  };
  const refreshRateSettings = async () => {
    try {
      const s = await refreshRates();
      setRates(s.rates);
      setRatesUpdatedAt(s.updatedAt);
      setError("");
    } catch (e) {
      setError(e.message || "Güncel kurlar alınamadı.");
    }
  };
  const doBackup = async () => {
    await createBackup(
      `Manuel yedek — ${fmtDateTime(new Date().toISOString())}`,
    );
    setBackups((await loadBackups()).backups || []);
  };
  const doRestoreBackup = async (b) => {
    if (
      !window.confirm(
        `${b.title} geri yüklensin mi? Mevcut durum önce otomatik yedeklenecek.`,
      )
    )
      return;
    await restoreBackup(b.id);
    await refresh();
    setToolTab("");
  };
  const doExportBackup = async (b) => {
    const data = await exportBackup(b.id),
      blob = new Blob([JSON.stringify(data.backup, null, 2)], {
        type: "application/json",
      }),
      url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = `Muhasebe-Yedek-${b.created_at.slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const excel = ({ rows: reportRows = rows, month: reportMonth = today().slice(0, 7) } = {}) => {
    const columns = [
      ["Tarih", "date"],
      ["Tur", "tour"],
      ["Misafir / Kaynak", "guest"],
      ["Acenta", "agency"],
      ["Gemi / Kaynak", "ship"],
      ["Tür", "type"],
      ["Tutar", "amount"],
      ["Para Birimi", "currency"],
      ["Durum", "status"],
      ["Not", "note"],
    ];
    const safe = (value) => {
      const raw = String(value ?? "");
      const guarded = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
      return `"${guarded.replaceAll('"', '""')}"`;
    };
    const csv =
      "\uFEFF" +
      [
        columns.map(([label]) => safe(label)).join(";"),
        ...reportRows.map((row) =>
          columns
            .map(([, key]) =>
              safe(key === "amount" ? Number(row[key] || 0) : row[key]),
            )
            .join(";"),
        ),
      ].join("\r\n");
    const bytes = new TextEncoder().encode(csv);
    if (window.AndroidAuth?.shareFileBase64) {
      let binary = "";
      bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
      window.AndroidAuth.shareFileBase64(`Muhasebe-${reportMonth}.csv`, "application/vnd.ms-excel", btoa(binary));
      return;
    }
    if (navigator.share) {
      const file = new File([bytes], `Muhasebe-${reportMonth}.csv`, { type: "application/vnd.ms-excel" });
      navigator.share({ title: "Muhasebe raporu", files: [file] }).catch(() => {});
      return;
    }
    const url = URL.createObjectURL(
        new Blob([csv], { type: "text/csv;charset=utf-8" }),
      ),
      a = document.createElement("a");
    a.href = url;
    a.download = `Muhasebe-${reportMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const install = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };
  const signOut = async () => {
    await logout();
    onSignedOut();
  };
  const sharePdf = ({ text, month: reportMonth, print } = {}) => {
    if (print) {
      print();
      return;
    }
    if (window.AndroidAuth?.sharePdfText) {
      window.AndroidAuth.sharePdfText(`Muhasebe-${reportMonth || today()}`, text || "Muhasebe raporu");
      return;
    }
    window.print();
  };
  const shareWhatsApp = ({ text } = {}) => {
    const message = text || "Rehberlik Muhasebe raporu";
    if (window.AndroidAuth?.shareText) {
      window.AndroidAuth.shareText(message);
      return;
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
  };
  const changePinAndKeepSession = async (pin) => {
    await changePin(pin);
    try { window.AndroidAuth?.savePin(pin); } catch {}
  };
  const signOutAll = async () => {
    if (!window.confirm("Tüm cihazlardaki oturumlar kapatılsın mı?")) return;
    await logoutAllSessions();
    try { window.AndroidAuth?.clearPin(); } catch {}
    onSignedOut();
  };
  const pageStart = filteredRows.length ? (page - 1) * PAGE_SIZE + 1 : 0,
    pageEnd = Math.min(page * PAGE_SIZE, filteredRows.length);

  return (
    <>
      <header className="v7-header home-v7-header">
        <div className="brand home-brand">
          <div className="brand-mark brand-logo-mark">
            <img className="brand-logo-image" src="/ek-logo-clean.png" alt="EK" />
          </div>
        </div>
        <div className="header-actions home-header-actions">
          {installPrompt && (
            <button className="btn secondary desktop" onClick={install}>
              Uygulamayı kur
            </button>
          )}
          <HeaderSettings>
          <div className="system-shortcuts" aria-label="Sistem araçları">
            <button className="system-shortcut-card" onClick={() => reloadSide("backups")} title="Yedekler"><Icon name="backup" /><span>Yedekler</span></button>
            <button className="system-shortcut-card" onClick={() => reloadSide("history")} title="İşlem geçmişi"><Icon name="history" /><span>Geçmiş</span></button>
            <button className="system-shortcut-card" onClick={() => reloadSide("rates")} title="Kur güncellemesi"><Icon name="settings" /><span>Kurlar</span></button>
            <button className="system-shortcut-card" onClick={() => reloadSide("trash")} title="Çöp kutusu"><Icon name="box" /><span>Çöp</span></button>
            <button className="system-shortcut-card" onClick={() => reloadSide("security")} title="Güvenlik"><Icon name="settings" /><span>Güvenlik</span></button>
            <ArchiveCard />
            <PhoneBackupCard />
            <AppUpdateCard />
          </div></HeaderSettings>

          <button
            className="btn secondary"
            onClick={() => setReportOpen(true)}
          >
            <Icon name="report" />
            Aylık rapor
          </button>
          <button
            className="icon-btn header-tool"
            onClick={signOut}
            title="Çıkış"
            aria-label="Çıkış yap"
          >
            <Icon name="logout" />
          </button>
        </div>
      </header>
      <MarketTicker />
      <main className={`main-dashboard v7-dashboard${loading ? " is-loading" : ""}`} aria-busy={loading}>
        {error && (
          <p className="system-error" onClick={() => setError("")}>
            {error}
          </p>
        )}
        <SystemPanel
          tab={toolTab}
          onClose={() => setToolTab("")}
          rates={rates}
          setRates={setRates}
          ratesUpdatedAt={ratesUpdatedAt}
          onSaveRates={saveRateSettings}
          onRefreshRates={refreshRateSettings}
          backups={backups}
          onCreateBackup={doBackup}
          onRestoreBackup={doRestoreBackup}
          onExportBackup={doExportBackup}
          onDeleteBackup={async (backup) => {
            if (!window.confirm("Bu yedek kalıcı olarak silinsin mi?")) return;
            await deleteBackup(backup.id);
            setBackups((items) => items.filter((item) => item.id !== backup.id));
          }}
          onDeleteAllBackups={async () => {
            if (!window.confirm("Tüm yedekler kalıcı olarak silinsin mi? Bu işlem geri alınamaz.")) return;
            await deleteAllBackups();
            setBackups([]);
          }}
          history={history}
          onDeleteHistory={async (entry) => {
            if (!window.confirm("Bu işlem geçmişten kalıcı olarak silinsin mi?")) return;
            await deleteHistory(entry.id);
            setHistory((items) => items.filter((item) => item.id !== entry.id));
          }}
          onDeleteAllHistory={async () => {
            if (!window.confirm("Tüm işlem geçmişi kalıcı olarak silinsin mi? Bu işlem geri alınamaz.")) return;
            await deleteAllHistory();
            setHistory([]);
          }}
          trash={trash}
          onRestoreTrash={restoreTrashItem}
          onPurgeTrash={purgeTrashItem}
          onPurgeAllTrash={async () => {
            if (!window.confirm("Çöp kutusundaki tüm kayıtlar kalıcı olarak silinsin mi? Bu işlem geri alınamaz.")) return;
            await permanentDeleteAllTrash();
            setTrash([]);
          }}
          onChangePin={changePinAndKeepSession}
          onLogoutAll={signOutAll}
        />
        <div className="accounting-overview-row">
          <div className="accounting-primary-summary">
        <DashboardCommandCenter
          net={loading ? 0 : net}
          pending={loading ? 0 : pending}
          cashValue={loading ? 0 : cashFxTryValue}
          cashBreakdown={loading ? [] : cashFxTryBreakdown}
          tourIncome={loading ? 0 : tourIncome}
          tourCount={tourCount}
          currency={currency}
          rows={seasonRows}
          convert={accountingValue}
          homeCash={homeCash}
          onSaveHomeCash={setHomeCash}
          rates={rates}
          cashMovements={cashMovements}
          onCashMovementsChange={setCashMovements}
        />
        <div className="accounting-currency-pair">
          <article className="accounting-currency-panel combined-currency-panel">
            <section className="combined-currency-row" onClick={() => { setTypeFilter("Komisyon"); setStatusFilter("Tümü"); }}>
              <span className="ccr-title"><i aria-hidden="true">🤝</i>Komisyon<small>Kayıtları süz →</small></span>
              <CurrencyDonuts totals={commissionTotals} money={money} fast />
            </section>
            <section className="combined-currency-row" onClick={() => { setTypeFilter("Bahşiş"); setStatusFilter("Tümü"); }}>
              <span className="ccr-title"><i aria-hidden="true">🪙</i>Bahşiş<small>Kayıtları süz →</small></span>
              <CurrencyDonuts totals={tipTotals} money={money} fast />
            </section>
          </article>
        </div>
          </div>
        </div>
        <div className="v7-layout unified-accounting-layout">
          <div className="v7-left">
            <section className="records workspace-records">
              <div className="records-head">
                <div>
                  
                  <div className="records-title-line">
                    <h2>GİRDİLER</h2>
                    <button
                      className={`records-collapse${recordsCollapsed ? " is-collapsed" : ""}`}
                      onClick={() => setRecordsCollapsed((collapsed) => {
                        const next = !collapsed;
                        try { localStorage.setItem("records-collapsed", next ? "1" : "0"); } catch {}
                        return next;
                      })}
                      aria-expanded={!recordsCollapsed}
                      aria-label={recordsCollapsed ? "Muhasebe kayıtlarını aç" : "Muhasebe kayıtlarını küçült"}
                      title={recordsCollapsed ? "Kayıtları aç" : "Kayıtları küçült"}
                    >
                      <Icon name="chevron" size={18} />
                    </button>
                    <button
                      className="mobile-new-record"
                      onClick={() => setModal({ currency })}
                      aria-label="Yeni kayıt"
                      title="Yeni kayıt"
                    >
                      <Icon name="plus" size={18} />
                      <span>Yeni kayıt</span>
                    </button>
                  </div>
                  {recordsCollapsed && <small className="records-collapsed-summary">{filteredRows.length} kayıt · Açmak için oka tıkla</small>}
                </div>
                {!recordsCollapsed && <div className="records-tools rt-compact">
                  <div className="rt-main">
                    <label className="searchbox records-search"><Icon name="search" size={16} /><input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Girdilerde ara…" aria-label="Muhasebe kayıtlarında ara" />{search && <button type="button" className="search-clear-btn" onClick={() => setSearch("")} aria-label="Aramayı temizle" title="Temizle">×</button>}</label>
                    <label className={`entry-date-filter rt-icon${entryDate ? " has-value" : ""}`} title="Girdileri tarihe göre filtrele"><svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4M17 3v4M3 11h18M7 15h3M14 15h3"/></svg><input type="date" aria-label="Girdi tarihi" value={entryDate} onChange={e => { setEntryDate(e.target.value); if(e.target.value) setDatePreset("all"); setSelected([]); }} /></label>
                    {(() => { const n = (typeFilter !== "Tümü") + (statusFilter !== "Tümü") + (sortOrder !== "desc"); return (
                      <button type="button" className={`rt-icon rt-filter-btn${recordToolsOpen ? " on" : ""}${n ? " active" : ""}`} onClick={() => setRecordToolsOpen((o) => !o)} aria-expanded={recordToolsOpen} aria-label="Filtre ve seçenekler" title="Filtre ve seçenekler">
                        <Icon name="filter" size={18} />{n > 0 && <b>{n}</b>}
                      </button>); })()}
                    <button className="btn primary rt-new" onClick={() => setModal({ currency })} aria-label="Yeni kayıt" title="Yeni kayıt"><Icon name="plus" />Yeni kayıt</button>
                  </div>
                  {entryDate && <div className="rt-active"><button type="button" className="rt-chip on" onClick={() => setEntryDate("")} aria-label="Tarih filtresini temizle">{new Date(`${entryDate}T12:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "short", year: "numeric" })} ×</button></div>}
                  {recordToolsOpen && <div className="rt-more">
                    <div className="rt-group"><span>Tür</span><div className="rt-chips">{["Tümü", ...TYPES].map((t) => <button key={t} type="button" className={`rt-chip${typeFilter === t ? " on" : ""}`} aria-pressed={typeFilter === t} onClick={() => setTypeFilter(t)}>{t}</button>)}</div></div>
                    <div className="rt-group"><span>Durum</span><div className="rt-chips">{["Tümü", "Ödendi", "Ödenmedi", "İade edildi"].map((t) => <button key={t} type="button" className={`rt-chip${statusFilter === t ? " on" : ""}`} aria-pressed={statusFilter === t} onClick={() => setStatusFilter(t)}>{t}</button>)}</div></div>
                    <div className="rt-group"><span>Sıra</span><div className="rt-chips">{[["desc", "En yeni"], ["asc", "En eski"]].map(([v, l]) => <button key={v} type="button" className={`rt-chip${sortOrder === v ? " on" : ""}`} aria-pressed={sortOrder === v} onClick={() => setSortOrder(v)}>{l}</button>)}</div></div>
                    <div className="rt-actions">
                      <button type="button" className="rt-chip" onClick={() => setSelected(all ? [] : ids)}>{all ? "Seçimi kaldır" : "Tümünü seç"}</button>
                      {(typeFilter !== "Tümü" || statusFilter !== "Tümü" || sortOrder !== "desc") && <button type="button" className="rt-chip" onClick={() => { setTypeFilter("Tümü"); setStatusFilter("Tümü"); setSortOrder("desc"); }}>Filtreleri sıfırla</button>}
                    </div>
                  </div>}
                  {selected.length > 0 && <div className="rt-selbar" role="status"><span>{selected.length} kayıt seçildi</span><button type="button" className="rt-chip" onClick={() => setSelected([])}>Vazgeç</button><button type="button" className="rt-chip danger" onClick={removeSelected} aria-label="Seçilenleri sil"><Icon name="trash" size={15} />Sil</button></div>}
                </div>}
              </div>
              {!recordsCollapsed && <>
              <div className="table-scroll">
                <table className="records-table" role="table" aria-label="Muhasebe kayıtları">
                  <thead>
                    <tr>
                      <th />
                      <th>Tarih {selected.length > 0 && <span className="selection-count" role="status">{selected.length} seçildi</span>}</th>
                      <th>Tur / Kaynak</th>
                      <th>Tür</th>
                      <th>Durum</th>
                      <th className="right">Tutar</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {pageRows.map((r) => (
                      <tr key={r.id} data-record-id={r.id} className={`${r.due_date && r.due_date < today() && r.status === "Ödenmedi" ? "record-overdue " : ""}${expandedMobileRecord === r.id ? "mobile-record-expanded" : "mobile-record-collapsed"}`}>
                        <td className="record-select">
                          <input
                            type="checkbox"
                            aria-label={`${r.agency || r.tour || 'Muhasebe'} kaydını seç`}
                            checked={selected.includes(r.id)}
                            onChange={() =>
                              setSelected((x) =>
                                x.includes(r.id)
                                  ? x.filter((i) => i !== r.id)
                                  : [...x, r.id],
                              )
                            }
                          />
                        </td>
                        <td className="record-date" data-label="Tarih">
                          {fmtDate(r.date)}
                          <button
                            type="button"
                            className="mobile-record-toggle"
                            aria-label={`${fmtDate(r.date)} kaydının detaylarını ${expandedMobileRecord === r.id ? "kapat" : "aç"}`}
                            aria-expanded={expandedMobileRecord === r.id}
                            onClick={() => setExpandedMobileRecord((value) => value === r.id ? null : r.id)}
                          >⌄</button>
                        </td>
                        <td className="record-source" data-label="Tur / Kaynak">
                          <strong>{recordPrimary(r)}</strong>
                          <span>
                            {recordSecondary(r) || "—"}
                          </span>
                          {((!r.source_event_id && r.due_date) || cleanRecordTags(r)) && <small>{[!r.source_event_id && r.due_date && `Vade: ${fmtDate(r.due_date)}`, cleanRecordTags(r)].filter(Boolean).join(" · ")}</small>}
                        </td>
                        <td className="record-type" data-label="Tür">
                          <span
                            className={"type type-" + TYPES.indexOf(r.type)}
                          >
                            {r.type}
                          </span>
                        </td>
                        <td className="record-status" data-label="Durum">
                          <button className={"status " + (r.status === "Ödendi" ? "done" : r.status === "İade edildi" ? "refunded" : "open")} onClick={() => status(r)}>
                            {r.paid_amount > 0 && r.paid_amount < r.amount ? "Kısmi" : r.status}
                          </button>
                          {r.paid_amount > 0 && r.paid_amount < r.amount && <small>{money(r.paid_amount, r.currency)} tahsil</small>}
                        </td>
                        <td className="right amount record-amount" data-label="Tutar">
                          <strong>{keepNativeCurrency(r) ? money(r.amount, r.currency) : money(converted(r), currency)}</strong>
                          {r.status === "Ödenmedi" && <small>Kalan: {keepNativeCurrency(r) ? money(Math.max(0, r.amount - r.paid_amount), r.currency) : money(convertedOutstanding(r), currency)}</small>}
                          {r.currency !== currency && !keepNativeCurrency(r) && (
                            <small>{money(r.amount, r.currency)}</small>
                          )}
                        </td>
                        <td className="row-actions" data-label="İşlemler">
                          <button
                            className="edit"
                            onClick={() => setModal(r)}
                            aria-label="Düzenle"
                          >
                            <Icon name="edit" />
                          </button>
                          <button
                            className="delete"
                            onClick={() => remove(r)}
                            aria-label="Sil"
                          >
                            <Icon name="trash" />
                          </button>
                        </td>
                      </tr>
                    ))}
                    {loading && (
                      <tr>
                        <td colSpan="7" className="empty">
                          Kayıtlar yükleniyor...
                        </td>
                      </tr>
                    )}
                    {!loading && !filteredRows.length && (
                      <tr>
                        <td colSpan="7" className="empty">
                          Bu filtrede kayıt yok.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              {!loading && filteredRows.length > 0 && (
                <div className="records-pagination">
                  <span>
                    {pageStart}-{pageEnd} / {filteredRows.length} kayıt
                  </span>
                  <div className="page-buttons">
                    <button
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      disabled={page === 1}
                    >
                      ‹
                    </button>
                    {Array.from({ length: pageCount }, (_, i) => i + 1).map(
                      (n) => (
                        <button
                          key={n}
                          className={n === page ? "active" : ""}
                          onClick={() => setPage(n)}
                        >
                          {n}
                        </button>
                      ),
                    )}
                    <button
                      onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
                      disabled={page === pageCount}
                    >
                      ›
                    </button>
                  </div>
                </div>
              )}
              </>}
            </section>
          </div>
          <aside className="v7-right">
            <div className="compact-finance-side entries-side-cards">
              <CompactReceivables rows={seasonRows} currency={currency} convertOutstanding={accountingOutstanding} keepNativeCurrency={keepNativeCurrency} onPaid={r=>setRecordStatus(r,'Ödendi')}/>
              <UpcomingEvents events={calendarEvents} onOpenCalendar={() => navigateTo("/takvim/")} />
            </div>
            <section className="receivables-panel legacy-receivables-panel">
              <div className="panel-title">
                <div>
                  <span className="eyebrow">ALACAKLAR</span>
                  <h2>
                    {money(pending, currency)}
                  </h2>
                </div>
                <span>
                  {
                    receivables.length
                  }{" "}
                  kayıt
                </span>
              </div>
              <div className="receivable-list">
                {receivables.map((r) => (
                  <article key={r.id}>
                    <div>
                      <strong>{receivableTitle(r)}</strong>
                      <span>{r.type} · {fmtDate(r.date)}</span>
                    </div>
                    <div>
                      <strong>{keepNativeCurrency(r) ? money(Math.max(0, r.amount - r.paid_amount), r.currency) : money(convertedOutstanding(r), currency)}</strong>
                      <button onClick={() => status(r)}>Ödendi yap</button>
                    </div>
                  </article>
                ))}
                {!receivables.length && (
                  <p className="empty-mini">Bekleyen alacak yok.</p>
                )}
              </div>
            </section>
            <PlanningInsights
              rows={seasonRows}
              allRows={rows}
              convert={accountingValue}
              income={income}
              expense={expense}
              pending={pending}
              currency={currency}
              tourCount={tourCount}
              net={net}
            />
          </aside>
        </div>
      </main>
      <QuickEntry rows={rows} currency={currency} onSave={(r) => persist({ ...r, id: uid() })} onOpenFull={() => setModal({ currency })} />
      {modal && (
        <EntryModal
          record={modal?.id ? modal : null}
          currency={modal.currency || currency}
          onClose={() => setModal(null)}
          onSave={persist}
          quickDefaults={quickDefaults}
          agencyOptions={agencyOptions}
        />
      )}{" "}
      {reportOpen && (
        <ReportModal
          rows={rows}
          currency={currency}
          convert={accountingValue}
          onExcel={excel}
          onPdf={sharePdf}
          onWhatsApp={shareWhatsApp}
          onClose={() => setReportOpen(false)}
        />
      )}{" "}
      {undo && (
        <div className="undo-toast strong-undo">
          <span><b>{undo.rows.length} kayıt silindi.</b> Yanlışlık olduysa geri alabilirsin.</span>
          <button onClick={undoDelete}>GERİ AL</button>
          <b>{undo.seconds}</b>
        </div>
      )}
    </>
  );
}

export default function App() {
  const [state, setState] = useState({
    loading: true,
    configured: false,
    authenticated: false,
    error: "",
  });
  const loadAuth = useCallback(() => {
    setState((s) => ({ ...s, loading: true, error: "" }));
    getAuthStateWithRetry()
      .then((s) => setState({ loading: false, ...s, error: "" }))
      .catch((error) =>
        setState((s) => ({ ...s, loading: false, error: error.message || "Sunucuya bağlanılamadı." })),
      );
  }, []);
  useEffect(() => {
    loadAuth();
  }, []);
  if (state.loading)
    return (
      <div className="auth-shell">
        <div className="auth-card">
          <h2>Yükleniyor...</h2>
        </div>
      </div>
    );
  if (state.error) return <ServerWait error={state.error} onRetry={loadAuth} />;
  if (!state.authenticated)
    return (
      <AuthScreen
        configured={state.configured}
        onDone={() =>
          setState((s) => ({ ...s, configured: true, authenticated: true }))
        }
      />
    );
  return (
    <Dashboard
      onSignedOut={() => setState((s) => ({ ...s, authenticated: false }))}
    />
  );
}





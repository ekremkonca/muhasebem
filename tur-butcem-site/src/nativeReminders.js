// Hands the upcoming calendar plan to the Android app, which shows a reminder
// at 21:00 when there is a tour the next day. No-op on the website.
const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function tourPlanForReminders(events = [], now = new Date()) {
  const from = isoDay(now);
  const until = new Date(now); until.setDate(until.getDate() + 60);
  const to = isoDay(until);
  return events
    .filter((e) => e && e.status !== 'İptal' && /^\d{4}-\d{2}-\d{2}$/.test(String(e.date || '').slice(0, 10)))
    .map((e) => ({ date: String(e.date).slice(0, 10), title: String(e.title || 'Tur').slice(0, 80), company: String(e.company || '').slice(0, 60), time: String(e.time || '').slice(0, 5) }))
    .filter((e) => e.date >= from && e.date <= to)
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
    .slice(0, 200);
}

let lastSent = '';
export function syncTourReminders(events) {
  if (typeof window === 'undefined' || !window.AndroidAuth?.setTourPlan) return;
  const json = JSON.stringify(tourPlanForReminders(events));
  if (json === lastSent) return;
  lastSent = json;
  try { window.AndroidAuth.setTourPlan(json); } catch { /* bridge unavailable */ }
}

// ---- Tahsilat hatırlatması: ödemesi 30 günü geçen gelirler (her pazartesi 10:00) ----
const DAY = 864e5;
const tl = (v) => `₺${Math.round(v).toLocaleString('tr-TR')}`;

/** rows: normalized records; outstandingTRY(r) → unpaid TRY value; isIncome(r) → bool. */
export function collectSummary(rows = [], { isIncome, outstandingTRY, now = new Date(), days = 30 } = {}) {
  const limit = isoDay(new Date(now.getTime() - days * DAY));
  const open = rows
    .filter((r) => r && r.status === 'Ödenmedi' && isIncome(r) && String(r.date || '').slice(0, 10) <= limit)
    .map((r) => ({ r, value: outstandingTRY(r), age: Math.floor((now - new Date(`${String(r.date).slice(0, 10)}T12:00:00`)) / DAY) }))
    .filter((x) => x.value > 0)
    .sort((a, b) => b.age - a.age);
  if (!open.length) return { count: 0, title: '', body: '' };
  const total = open.reduce((s, x) => s + x.value, 0);
  const lines = open.slice(0, 4).map((x) => `${x.r.tour || x.r.agency || x.r.type} · ${x.age} gün · ${tl(x.value)}`);
  if (open.length > 4) lines.push(`+${open.length - 4} kayıt daha`);
  return {
    count: open.length,
    title: `${open.length} tahsilat ${days} günü geçti · ${tl(total)}`,
    body: lines.join('\n'),
  };
}

let lastCollect = '';
export function syncCollectReminder(summary) {
  if (typeof window === 'undefined' || !window.AndroidAuth?.setCollectReminder) return;
  const json = JSON.stringify(summary);
  if (json === lastCollect) return;
  lastCollect = json;
  try { window.AndroidAuth.setCollectReminder(json); } catch { /* bridge unavailable */ }
}

// ---- Haftalık yedek: en yeni sunucu yedeği telefonun İndirilenler klasörüne ----
const BACKUP_KEY = 'muhasebe:phone-backup-at';
export const phoneBackupAvailable = () => typeof window !== 'undefined' && !!window.AndroidAuth?.saveBackupFile;
export const lastPhoneBackup = () => { try { return Number(localStorage.getItem(BACKUP_KEY) || 0); } catch { return 0; } };

const toBase64 = (text) => {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(binary);
};

/** Saves the newest backup to the phone. force=true ignores the weekly timer. Returns the location or "". */
let inFlight = null;
export function savePhoneBackup(api, opts = {}) {
  if (!inFlight) inFlight = runPhoneBackup(api, opts).finally(() => { inFlight = null; });
  return inFlight;
}
async function runPhoneBackup({ loadBackups, exportBackup, createBackup }, { force = false } = {}) {
  if (!phoneBackupAvailable()) return '';
  if (!force && Date.now() - lastPhoneBackup() < 7 * DAY) return '';
  let list = (await loadBackups())?.backups || [];
  let newest = list[0];
  // Bugünün yedeği yoksa (ya da hiç yoksa) önce bir tane oluştur.
  if (!newest || String(newest.created_at || '').slice(0, 10) !== isoDay(new Date())) {
    await createBackup('Haftalık telefon yedeği');
    list = (await loadBackups())?.backups || [];
    newest = list[0];
  }
  if (!newest?.id) return '';
  const data = await exportBackup(newest.id);
  if (!data?.backup) return '';
  const name = `Muhasebe-Haftalik-Yedek-${isoDay(new Date())}.json`;
  const where = window.AndroidAuth.saveBackupFile(name, toBase64(JSON.stringify(data.backup)));
  if (where) { try { localStorage.setItem(BACKUP_KEY, String(Date.now())); } catch { /* ignore */ } }
  return where || '';
}

// ---- Ana ekran widget'ı ve akıllı bildirimler ----
const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const SHORT = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
const day = (r) => String(r?.date || '').slice(0, 10);
const signed = (v) => (v < 0 ? `-${tl(-v)}` : tl(v));
const shortDate = (iso) => { const [, m, d] = iso.split('-').map(Number); return `${d} ${SHORT[m - 1]}`; };
const hhmm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** Texts for the Android home screen widget. hidden=true masks every amount. */
export function widgetData(rows = [], events = [], { isIncome, isExpense, valueTRY, outstandingTRY, hidden = false, now = new Date() } = {}) {
  const month = isoDay(now).slice(0, 7);
  let net = 0, gross = 0, pending = 0, pendingCount = 0;
  // Nakit akışı: son 12 ay, tahsil edilen gelir − ödenen masraf (sitedeki grafikle aynı kural).
  const flowKeys = Array.from({ length: 12 }, (_, i) => isoDay(new Date(now.getFullYear(), now.getMonth() - 11 + i, 1)).slice(0, 7));
  const flow = flowKeys.map(() => 0);
  for (const r of rows) {
    if (!r) continue;
    const income = isIncome(r);
    const expense = !income && isExpense(r);
    if (day(r).startsWith(month)) {
      if (income) net += valueTRY(r);
      else if (expense) net -= valueTRY(r);
      if (income && r.status !== 'İade edildi') gross += valueTRY(r);
    }
    if (r.status === 'Ödendi' && (income || expense)) {
      const k = flowKeys.indexOf(day(r).slice(0, 7));
      if (k >= 0) flow[k] += income ? valueTRY(r) : -valueTRY(r);
    }
    if (income && r.status === 'Ödenmedi') {
      const open = outstandingTRY(r);
      if (open > 0) { pending += open; pendingCount += 1; }
    }
  }
  const today = isoDay(now);
  const tomorrow = isoDay(new Date(now.getTime() + DAY));
  const next = events
    .filter((e) => e && e.status !== 'İptal' && day(e) >= today)
    .sort((a, b) => `${day(a)} ${a.time || ''}`.localeCompare(`${day(b)} ${b.time || ''}`))[0];
  const when = !next ? '' : day(next) === today ? 'Bugün' : day(next) === tomorrow ? 'Yarın' : shortDate(day(next));
  const mask = (text) => (hidden ? '••••' : text);
  return {
    month: MONTHS[now.getMonth()],
    net: mask(signed(net)),
    netLabel: 'Bu ay net',
    income: mask(tl(gross)),
    flow: hidden ? [] : flow.map((v) => Math.round(v)),
    pending: pendingCount ? `${pendingCount} işlem` : 'Yok',
    pendingCount,
    next: next ? `${when}${next.time ? ` ${String(next.time).slice(0, 5)}` : ''} · ${String(next.title || 'Tur').slice(0, 60)}` : '',
    updated: `Güncellendi ${shortDate(today)} ${hhmm(now)}`,
  };
}

let lastWidget = '';
export function syncWidget(data) {
  if (typeof window === 'undefined' || !window.AndroidAuth?.setWidgetData) return;
  const { updated, ...rest } = data;
  const key = JSON.stringify(rest);
  if (key === lastWidget) return;
  lastWidget = key;
  try { window.AndroidAuth.setWidgetData(JSON.stringify(data)); } catch { /* bridge unavailable */ }
}

/** Pazar 20:00 haftalık özet (o haftanın pazartesi–pazar kayıtları). */
export function weeklyNotice(rows = [], { isIncome, isTour, valueTRY, outstandingTRY, now = new Date() } = {}) {
  const at = new Date(now);
  at.setHours(20, 0, 0, 0);
  at.setDate(at.getDate() + ((7 - at.getDay()) % 7)); // bu haftanın pazarı
  if (at <= now) at.setDate(at.getDate() + 7);
  const monday = new Date(at); monday.setDate(monday.getDate() - 6);
  const from = isoDay(monday), to = isoDay(at);
  let income = 0, tours = 0, tips = 0, pending = 0;
  for (const r of rows) {
    if (!r || !isIncome(r)) continue;
    if (r.status === 'Ödenmedi') pending += Math.max(0, outstandingTRY(r));
    const d = day(r);
    if (d < from || d > to) continue;
    income += valueTRY(r);
    if (isTour(r)) tours += 1;
    else if (String(r.type).startsWith('Bah')) tips += valueTRY(r);
  }
  const lines = [];
  lines.push(tours ? `${tours} tur${tips > 0 ? ` · bahşiş ${tl(tips)}` : ''}` : 'Bu hafta tur kaydı yok.');
  if (pending > 0) lines.push(`Bekleyen tahsilat ${tl(pending)}`);
  return {
    at: at.getTime(),
    title: income > 0 ? `Bu hafta ${tl(income)} kazandın` : 'Haftalık özet',
    body: lines.join('\n'),
    path: '/muhasebe/',
  };
}

/** Mevduat vadesi: 3 gün önce ve vade günü 10:00. endDate: 'YYYY-MM-DD'. */
export function depositNotices({ bank = '', endDate = '', total = 0 } = {}, now = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(endDate)) return { 'deposit-3d': null, 'deposit-end': null };
  const at = (offset) => { const d = new Date(`${endDate}T10:00:00`); d.setDate(d.getDate() - offset); return d.getTime(); };
  const label = `${bank ? `${bank} · ` : ''}${tl(total)} · vade ${shortDate(endDate)}`;
  const soon = at(3), end = at(0);
  return {
    'deposit-3d': soon > now.getTime() ? { at: soon, title: 'Mevduat vadesine 3 gün kaldı', body: label, path: '/varliklar/' } : null,
    'deposit-end': end > now.getTime() ? { at: end, title: 'Mevduat vadesi bugün doluyor', body: `${label}\nYeni vadeyi Varlıklar'dan girebilirsin.`, path: '/varliklar/' } : null,
  };
}

const lastNotice = {};
export function syncNotice(id, notice) {
  if (typeof window === 'undefined' || !window.AndroidAuth?.setNotice) return;
  const json = notice ? JSON.stringify(notice) : '';
  if (lastNotice[id] === json) return;
  lastNotice[id] = json;
  try { window.AndroidAuth.setNotice(id, json); } catch { /* bridge unavailable */ }
}

// ---- Widget: canlı "Bugünkü kazanç" sayacı için günlük plan ----
let lastPlan = null, lastPlanSent = '', planListener = false;
const sendPlan = () => {
  if (!lastPlan || typeof window === 'undefined' || !window.AndroidAuth?.setEarningsPlan) return;
  let hidden = false;
  try { hidden = localStorage.getItem('muhasebe-balances-hidden') === '1'; } catch { /* ignore */ }
  const json = JSON.stringify({ hidden, days: lastPlan });
  if (json === lastPlanSent) return;
  lastPlanSent = json;
  try { window.AndroidAuth.setEarningsPlan(json); } catch { /* bridge unavailable */ }
};
export function syncEarningsPlan(plan) {
  lastPlan = plan;
  if (!planListener && typeof window !== 'undefined') {
    planListener = true;
    window.addEventListener('muhasebe:privacy-change', sendPlan);
  }
  sendPlan();
}

// ---- Takvim widget'ı: gün gün dolu/boş bilgisi ----
export function calendarWidgetData(events = [], now = new Date()) {
  const from = isoDay(new Date(now.getFullYear(), now.getMonth() - 2, 1));
  const to = isoDay(new Date(now.getFullYear(), now.getMonth() + 4, 0));
  const days = {};
  for (const e of events) {
    if (!e || e.status === 'İptal') continue;
    const d = day(e);
    if (d < from || d > to) continue;
    days[d] = (days[d] || 0) + 1;
  }
  const today = isoDay(now);
  const tomorrow = isoDay(new Date(now.getTime() + DAY));
  const upcoming = events
    .filter((e) => e && e.status !== 'İptal' && day(e) >= today)
    .sort((a, b) => `${day(a)} ${a.time || '99'}`.localeCompare(`${day(b)} ${b.time || '99'}`))
    .slice(0, 3)
    .map((e) => {
      const when = day(e) === today ? 'Bugün' : day(e) === tomorrow ? 'Yarın' : shortDate(day(e));
      return `${when}${e.time ? ` ${String(e.time).slice(0, 5)}` : ''} · ${String(e.title || 'Tur').slice(0, 40)}`;
    });
  return { days, upcoming };
}

let lastCalendar = '';
export function syncCalendarWidget(data) {
  if (typeof window === 'undefined' || !window.AndroidAuth?.setCalendarData) return;
  const json = JSON.stringify(data);
  if (json === lastCalendar) return;
  lastCalendar = json;
  try { window.AndroidAuth.setCalendarData(json); } catch { /* bridge unavailable */ }
}

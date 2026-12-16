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

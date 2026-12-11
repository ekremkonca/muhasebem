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

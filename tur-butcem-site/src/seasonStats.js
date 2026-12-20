// Pure helpers for the season report and agency performance views.
// Every money value goes through the caller's `convert` so totals match the
// rest of the app (same currency, same rates, same rules).

const DAY = 86400000;
const INCOME = new Set(['Tur Geliri', 'Bahşiş', 'Komisyon']);
const fold = (v) => String(v ?? '').toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i').trim();
const dayStart = (iso) => { const t = Date.parse(`${String(iso).slice(0, 10)}T12:00:00`); return Number.isFinite(t) ? t : NaN; };
const stamp = (value) => { if (!value) return NaN; const s = String(value); return Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : `${s.replace(' ', 'T')}Z`); };

export const monthKey = (iso) => String(iso || '').slice(0, 7);
export const monthLabel = (key, style = 'long') => {
  const [y, m] = String(key).split('-').map(Number);
  if (!y || !m) return key;
  return new Date(y, m - 1, 1).toLocaleDateString('tr-TR', style === 'short' ? { month: 'short' } : { month: 'long', year: 'numeric' });
};

/**
 * Month-by-month season summary.
 * metricsFor(rows) must return { tourIncome, expense, tourCount, pending } exactly
 * as the monthly report computes them; tips/commission are paid-only like there.
 */
export function seasonMonths(rows, metricsFor, convert) {
  const keys = [...new Set(rows.map((r) => monthKey(r.date)).filter((k) => /^\d{4}-\d{2}$/.test(k)))].sort();
  if (!keys.length) return [];
  // Fill gaps so the chart shows empty months too.
  const [fy, fm] = keys[0].split('-').map(Number);
  const [ly, lm] = keys[keys.length - 1].split('-').map(Number);
  const all = [];
  for (let y = fy, m = fm; y < ly || (y === ly && m <= lm); m === 12 ? (y++, m = 1) : m++) all.push(`${y}-${String(m).padStart(2, '0')}`);
  let prevNet = null;
  return all.map((key) => {
    const monthRows = rows.filter((r) => monthKey(r.date) === key);
    const m = metricsFor(monthRows);
    const paid = monthRows.filter((r) => r.status === 'Ödendi');
    const tips = paid.filter((r) => r.type === 'Bahşiş').reduce((s, r) => s + convert(r), 0);
    const commission = paid.filter((r) => r.type === 'Komisyon').reduce((s, r) => s + convert(r), 0);
    const income = Number(m.tourIncome) || 0, expense = Number(m.expense) || 0, net = income - expense;
    const change = prevNet !== null && prevNet !== 0 ? ((net - prevNet) / Math.abs(prevNet)) * 100 : null;
    prevNet = net;
    return { key, label: monthLabel(key), short: monthLabel(key, 'short'), income, expense, net, tips, commission, tourCount: Number(m.tourCount) || 0, pending: Number(m.pending) || 0, records: monthRows.length, change };
  });
}

export function seasonTotals(months) {
  const sum = (k) => months.reduce((s, m) => s + m[k], 0);
  const income = sum('income'), expense = sum('expense'), tourCount = sum('tourCount');
  const active = months.filter((m) => m.records > 0);
  const best = active.reduce((b, m) => (!b || m.net > b.net ? m : b), null);
  const worst = active.reduce((b, m) => (!b || m.net < b.net ? m : b), null);
  return {
    income, expense, net: income - expense, tips: sum('tips'), commission: sum('commission'), tourCount,
    pending: sum('pending'), records: sum('records'), perTour: tourCount ? income / tourCount : 0,
    margin: income > 0 ? Math.round(((income - expense) / income) * 100) : 0, best, worst, activeMonths: active.length,
  };
}

/**
 * Per-agency performance over income records (tour income, tips, commission).
 * Payment delay is an estimate: the app keeps no separate "paid on" date, so a
 * record marked paid after it was created counts as paid at its last update.
 */
export function agencyStats(rows, convert, now = Date.now()) {
  const map = new Map();
  for (const r of rows) {
    if (!INCOME.has(r.type) || r.status === 'İade edildi' || !(Number(r.amount) > 0)) continue;
    const name = String(r.agency || '').trim() || 'Acentasız';
    const key = fold(name);
    if (!map.has(key)) map.set(key, { key, name, total: 0, collected: 0, pending: 0, tours: 0, records: 0, delays: [], waits: [], last: '' });
    const a = map.get(key);
    const value = convert(r);
    const paidPart = r.status === 'Ödendi' ? value : convert({ ...r, amount: Math.min(Number(r.amount) || 0, Number(r.paid_amount) || 0) });
    a.total += value; a.collected += paidPart; a.pending += Math.max(0, value - paidPart); a.records += 1;
    if (r.type === 'Tur Geliri') a.tours += 1;
    if (String(r.date) > a.last) a.last = String(r.date);
    const tourDay = dayStart(r.date);
    if (r.status === 'Ödendi' && Number.isFinite(tourDay)) {
      const created = stamp(r.created_at), updated = stamp(r.updated_at);
      // Marked paid later → paid at the last update. Entered already paid →
      // counts only when entered within 3 days of the tour (paid on the spot);
      // later back-filled entries say nothing about payment speed and are skipped.
      if (Number.isFinite(updated) && Number.isFinite(created) && updated - created > 3600000) {
        a.delays.push(Math.max(0, Math.round((updated - tourDay) / DAY)));
      } else if (Number.isFinite(created) && created - tourDay <= 3.5 * DAY) {
        a.delays.push(Math.max(0, Math.round((created - tourDay) / DAY)));
      }
    } else if (r.status !== 'Ödendi') {
      const from = dayStart(r.due_date || r.date);
      if (Number.isFinite(from)) a.waits.push(Math.max(0, Math.round((now - from) / DAY)));
    }
  }
  const avg = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
  const list = [...map.values()].map((a) => ({
    ...a,
    perTour: a.tours ? a.total / a.tours : 0,
    avgDelay: avg(a.delays),
    oldestWait: a.waits.length ? Math.max(...a.waits) : null,
    openCount: a.waits.length,
    collectRate: a.total > 0 ? a.collected / a.total : 0,
  })).sort((x, y) => y.total - x.total);
  const grand = list.reduce((s, a) => s + a.total, 0);
  list.forEach((a) => { a.share = grand > 0 ? a.total / grand : 0; });
  return list;
}

export const speedTone = (days) => (days === null || days === undefined ? 'none' : days <= 7 ? 'fast' : days <= 30 ? 'mid' : 'slow');

/**
 * "En iyi acenta" puanı (0–100): getirdiği gelir %50, tahsil oranı %25,
 * ödeme hızı %25. Hızı bilinmeyen acenta hız puanının yarısını alır.
 * Sonuç puana göre sıralı yeni bir dizi döner; her öğeye score ve medal eklenir.
 */
export function rankAgencies(list) {
  const max = Math.max(0, ...list.map((a) => a.total));
  const speedPart = (d) => (d === null || d === undefined ? 0.5 : Math.max(0, Math.min(1, 1 - d / 30)));
  const scored = list.map((a) => {
    const income = max > 0 ? a.total / max : 0;
    const collect = Math.max(0, Math.min(1, a.collectRate || 0));
    const score = Math.round((income * 0.5 + collect * 0.25 + speedPart(a.avgDelay) * 0.25) * 100);
    return { ...a, score, scoreParts: { income: Math.round(income * 100), collect: Math.round(collect * 100), speed: Math.round(speedPart(a.avgDelay) * 100) } };
  });
  scored.sort((x, y) => y.score - x.score || y.total - x.total);
  scored.forEach((a, i) => { a.medal = i < 3 ? ['🥇', '🥈', '🥉'][i] : ''; });
  return scored;
}

/** Kayıtları dönem anahtarına göre süzer: 'season' | 'month' (bu ay) | '90' (son 90 gün). */
export function filterPeriod(rows, period, now = new Date()) {
  if (period === 'month') {
    const key = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    return rows.filter((r) => String(r.date || '').startsWith(key));
  }
  if (period === '90') {
    const from = new Date(now); from.setHours(0, 0, 0, 0); from.setDate(from.getDate() - 90);
    const fromKey = `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, '0')}-${String(from.getDate()).padStart(2, '0')}`;
    return rows.filter((r) => String(r.date || '') >= fromKey);
  }
  return rows;
}

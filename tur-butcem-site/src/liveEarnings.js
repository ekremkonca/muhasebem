// Live "earned today" estimate for the Varlıklar page.
// Money does not really grow every second: the bank books deposit interest
// once a day and TEFAS publishes one fund price per business day. This spreads
// each day's expected gain evenly over the day so the counter can tick.
const pad = (n) => String(n).padStart(2, '0');
export const isoDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const DAY = 86400000;
const noon = (iso) => new Date(`${iso}T12:00:00`);
const validIso = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
const daysBetween = (from, to) => Math.round((noon(to) - noon(from)) / DAY);
const isWeekend = (d) => d.getDay() === 0 || d.getDay() === 6;

/**
 * Fund gain per calendar day from the last two TEFAS prices.
 * Monday's price carries Saturday + Sunday + Monday, so the change is divided
 * by the calendar days between the two prices (holidays work the same way).
 */
export function fundDayRate({ units = 0, price = 0, history = [], fetchedDay = '', reportedDailyReturn = null } = {}) {
  const u = Math.max(0, Number(units) || 0);
  const p = Number(price) || 0;
  const rows = (Array.isArray(history) ? history : [])
    .map((r) => ({ date: String(r?.date || '').slice(0, 10), price: Number(r?.price) }))
    .filter((r) => validIso(r.date) && Number.isFinite(r.price) && r.price > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  const last = rows.at(-1);
  const matches = Boolean(last && Math.abs(last.price - p) < 0.0000005);
  const priceDate = matches ? last.date : (validIso(fetchedDay) ? fetchedDay : last?.date || '');
  const prev = matches ? rows.at(-2) : last;
  if (u > 0 && p > 0 && prev && priceDate && priceDate > prev.date) {
    const gap = Math.max(1, daysBetween(prev.date, priceDate));
    const lastGain = u * (p - prev.price);
    return { perDay: Math.max(0, lastGain / gap), lastGain: Math.max(0, lastGain), priceDate, gap, source: 'prices' };
  }
  const r = Number(reportedDailyReturn);
  const perDay = u > 0 && p > 0 && Number.isFinite(r) && r > -99 ? Math.max(0, u * p - (u * p) / (1 + r / 100)) : 0;
  return { perDay, lastGain: perDay, priceDate, gap: 1, source: 'rate' };
}

/**
 * deposit: { dailyNet, elapsedDays, days, startDate }
 * fund:    { perDay, lastGain, priceDate }  (from fundDayRate)
 */
export function liveEarnings({ now = new Date(), deposit = {}, fund = {} } = {}) {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const fraction = Math.min(1, Math.max(0, (now - midnight) / DAY));
  const today = isoDay(now);
  const weekend = isWeekend(now);

  // Deposit: from the start date until maturity, every day of the week. The
  // stored total already holds whole days; only today's part is added here.
  const depositDaily = Math.max(0, Number(deposit.dailyNet) || 0);
  const started = !validIso(deposit.startDate) || deposit.startDate <= today;
  const depositActive = depositDaily > 0 && started && Number(deposit.elapsedDays) < Number(deposit.days);
  const depositToday = depositActive ? depositDaily * fraction : 0;

  // Fund: the value uses the last TEFAS price. Business days after that price
  // accrue (a holiday counts fully, today by the clock); weekends are skipped
  // and arrive with the next published price.
  const fundDaily = Math.max(0, Number(fund.perDay) || 0);
  const priceDate = validIso(fund.priceDate) ? fund.priceDate : '';
  const publishedToday = Boolean(priceDate) && priceDate >= today;
  let fundAccrued = 0;
  let fundTodayPart = 0;
  if (fundDaily > 0 && priceDate && !publishedToday) {
    const cursor = noon(priceDate);
    for (let i = 0; i < 7; i += 1) {
      cursor.setDate(cursor.getDate() + 1);
      const day = isoDay(cursor);
      if (day > today) break;
      if (isWeekend(cursor)) continue;
      const share = day === today ? fraction : 1;
      fundAccrued += fundDaily * share;
      if (day === today) fundTodayPart = fundDaily * share;
    }
  }
  const fundActive = fundDaily > 0 && !weekend && !publishedToday;
  const fundToday = publishedToday && !weekend ? Math.max(0, Number(fund.lastGain) || 0) : fundTodayPart;

  const perSecond = ((depositActive ? depositDaily : 0) + (fundActive ? fundDaily : 0)) / 86400;
  return {
    extraOnTotal: depositToday + fundAccrued,
    today: depositToday + fundToday,
    depositToday,
    fundToday,
    perSecond,
    depositActive,
    fundActive,
    publishedToday,
    weekend,
    running: perSecond > 0,
  };
}

/** Daily rate and simple forward estimates at today's rates. */
export function assetForecast({ deposit = {}, fund = {}, today = isoDay(new Date()) } = {}) {
  const depositDaily = Math.max(0, Number(deposit.dailyNet) || 0);
  const started = !validIso(deposit.startDate) || deposit.startDate <= today;
  const depositActive = depositDaily > 0 && Number(deposit.elapsedDays) < Number(deposit.days);
  const daysLeft = depositActive ? Math.max(0, Number(deposit.days) - Number(deposit.elapsedDays)) : 0;
  const fundDaily = Math.max(0, Number(fund.perDay) || 0);
  const daily = (depositActive && started ? depositDaily : 0) + fundDaily;
  // Deposit counts until maturity only; the fund keeps earning every calendar day.
  const horizon = (n) => depositDaily * Math.min(n, daysLeft) + fundDaily * n;
  return { daily, month: horizon(30), year: horizon(365), depositActive, daysLeft };
}

/**
 * Odometer wheel positions for every digit of `text` (value given in kuruş).
 * The last digit turns continuously; a higher digit only turns while every
 * digit to its right is passing 9 → 0, exactly like a car's odometer.
 */
export function wheelPositions(text, cents, smooth = true) {
  const pos = new Array(text.length).fill(null);
  let place = 0;
  let carry = 0;
  let prevDigit = null;
  for (let i = text.length - 1; i >= 0; i -= 1) {
    if (!/\d/.test(text[i])) continue;
    const u = cents / 10 ** place;
    const d = Math.floor(u) % 10;
    const c = !smooth ? 0 : place === 0 ? u - Math.floor(u) : prevDigit === 9 ? carry : 0;
    pos[i] = d + c;
    carry = c;
    prevDigit = d;
    place += 1;
  }
  return pos;
}

/**
 * Plan for the Android widget's ticking counter: for each of the next `days` days,
 * today's-earnings value at midnight and the per-second rate during that day.
 * The widget advances it on its own, without the app running.
 */
export function earningsPlan({ deposit = {}, fund = {}, now = new Date(), days = 8 } = {}) {
  const out = [];
  for (let d = 0; d < days; d += 1) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d);
    const dep = { ...deposit, elapsedDays: Number(deposit.elapsedDays || 0) + d };
    const from = new Date(day.getTime() + 500);
    const to = new Date(day.getTime() + DAY - 500);
    const a = liveEarnings({ now: from, deposit: dep, fund }).today;
    const b = liveEarnings({ now: to, deposit: dep, fund }).today;
    out.push({ date: isoDay(day), start: Math.round(a * 100) / 100, perSecond: Math.max(0, (b - a) / ((to - from) / 1000)) });
  }
  return out;
}

// Live "earned today" estimate for the Varlıklar page.
// Money does not really grow every second: the bank books deposit interest
// once a day and TEFAS publishes one fund price a day. This spreads each day's
// expected gain evenly over the day so the counter can tick every second.
const pad = (n) => String(n).padStart(2, '0');
export const isoDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function liveEarnings({ now = new Date(), deposit = {}, fund = {} } = {}) {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const fraction = Math.min(1, Math.max(0, (now - midnight) / 86400000));
  const today = isoDay(now);
  const weekday = now.getDay();
  const weekend = weekday === 0 || weekday === 6;

  // Deposit: runs from the start date until maturity, every day of the week.
  const depositDaily = Math.max(0, Number(deposit.dailyNet) || 0);
  const started = !deposit.startDate || String(deposit.startDate) <= today;
  const depositActive = depositDaily > 0 && started && Number(deposit.elapsedDays) < Number(deposit.days);
  const depositToday = depositActive ? depositDaily * fraction : 0;

  // Fund: weekdays only. Once today's TEFAS price is published the whole day is
  // already in the fund value, so the counter stops adding it separately.
  const fundDaily = Math.max(0, Number(fund.dailyRate) || 0);
  const publishedToday = String(fund.publishedDate || '').slice(0, 10) >= today;
  const fundActive = fundDaily > 0 && !weekend && !publishedToday;
  const fundAccrued = fundActive ? fundDaily * fraction : 0;
  const fundToday = !weekend && publishedToday ? fundDaily : fundAccrued;

  const perSecond = ((depositActive ? depositDaily : 0) + (fundActive ? fundDaily : 0)) / 86400;
  return {
    // Added on top of the stored total (deposit counts whole days, fund uses the last price).
    extraOnTotal: depositToday + fundAccrued,
    // Shown as "Bugünkü kazanç".
    today: depositToday + fundToday,
    perSecond,
    depositActive,
    fundActive,
    weekend,
    running: perSecond > 0,
  };
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { assetForecast, fundDayRate, liveEarnings } from './liveEarnings.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≈ ${b}`);
const deposit = { dailyNet: 86400, elapsedDays: 10, days: 32, startDate: '2026-12-01' };
// 2026-12-11 Cuma, 12 Cumartesi, 13 Pazar, 14 Pazartesi

test('fon oranı: pazartesi fiyatı 3 güne bölünür', () => {
  const r = fundDayRate({ units: 1000, price: 13, history: [{ date: '2026-12-11', price: 12.97 }, { date: '2026-12-14', price: 13 }] });
  near(r.lastGain, 30); near(r.perDay, 10);
  assert.equal(r.priceDate, '2026-12-14'); assert.equal(r.gap, 3);
});

test('fon oranı: TEFAS fiyatı geçmişten yeniyse bugünün fiyatı sayılır', () => {
  const r = fundDayRate({ units: 1000, price: 13.01, history: [{ date: '2026-12-10', price: 13 }], fetchedDay: '2026-12-11' });
  near(r.perDay, 10); assert.equal(r.priceDate, '2026-12-11');
});

test('fon oranı: geçmiş yoksa TEFAS günlük oranı kullanılır', () => {
  const r = fundDayRate({ units: 100, price: 10, reportedDailyReturn: 1 });
  near(r.perDay, 1000 - 1000 / 1.01);
});

test('hafta içi öğlen, fiyat dünden: mevduat ve fon yarım gün işler', () => {
  const r = liveEarnings({ now: new Date(2026, 11, 11, 12), deposit, fund: { perDay: 8640, lastGain: 8640, priceDate: '2026-12-10' } });
  near(r.today, 43200 + 4320); near(r.extraOnTotal, 43200 + 4320); near(r.perSecond, 1.1);
});

test('fiyat bugün yayımlandıysa fon toplamda zaten var, bugünkü kazanca tamamı yazılır', () => {
  const r = liveEarnings({ now: new Date(2026, 11, 11, 18), deposit, fund: { perDay: 8640, lastGain: 8640, priceDate: '2026-12-11' } });
  near(r.extraOnTotal, 64800); near(r.today, 64800 + 8640); near(r.perSecond, 1);
});

test('hafta sonu fon saniyelik sayaca girmez ve toplam geri gitmez', () => {
  const fund = { perDay: 8640, lastGain: 8640, priceDate: '2026-12-11' };
  const fri = liveEarnings({ now: new Date(2026, 11, 11, 23, 59, 59), deposit, fund });
  const sat = liveEarnings({ now: new Date(2026, 11, 12, 0, 0, 1), deposit: { ...deposit, elapsedDays: 11 }, fund });
  assert.equal(sat.fundActive, false); near(sat.perSecond, 1);
  // Cuma 23:59:59'da mevduat neredeyse 1 gün; cumartesi 00:00'da o gün toplama geçti.
  assert.ok(86400 * 10 + fri.extraOnTotal <= 86400 * 11 + sat.extraOnTotal + 1e-6);
});

test('pazartesi fiyat gelmeden: sadece pazartesi işler, fiyat gelince hafta sonu eklenir', () => {
  const before = liveEarnings({ now: new Date(2026, 11, 14, 9), deposit, fund: { perDay: 10, lastGain: 10, priceDate: '2026-12-11' } });
  near(before.extraOnTotal - 86400 * 9 / 24, 10 * 9 / 24);
  const after = liveEarnings({ now: new Date(2026, 11, 14, 10), deposit, fund: { perDay: 10, lastGain: 30, priceDate: '2026-12-14' } });
  near(after.today - 86400 * 10 / 24, 30);
});

test('resmi tatil (hafta içi) gece yarısı toplam düşmez', () => {
  const fund = { perDay: 10, lastGain: 10, priceDate: '2026-12-14' };
  const tue = liveEarnings({ now: new Date(2026, 11, 15, 23, 59, 59), deposit: { dailyNet: 0 }, fund });
  const wed = liveEarnings({ now: new Date(2026, 11, 16, 0, 0, 1), deposit: { dailyNet: 0 }, fund });
  assert.ok(wed.extraOnTotal >= tue.extraOnTotal - 1e-6);
});

test('vade dolunca mevduat durur, başlangıçtan önce işlemez', () => {
  const done = liveEarnings({ now: new Date(2026, 11, 13, 12), deposit: { ...deposit, elapsedDays: 32 }, fund: {} });
  assert.equal(done.depositActive, false); assert.equal(done.running, false); assert.equal(done.today, 0);
  const early = liveEarnings({ now: new Date(2026, 10, 30, 12), deposit: { ...deposit, elapsedDays: 0 }, fund: {} });
  assert.equal(early.depositActive, false);
});

test('tahmin: mevduat vadeye kadar, fon her gün', () => {
  const f = assetForecast({ deposit: { dailyNet: 100, elapsedDays: 26, days: 32, startDate: '2026-12-01' }, fund: { perDay: 10 }, today: '2026-12-27' });
  near(f.daily, 110); near(f.month, 100 * 6 + 300); near(f.year, 100 * 6 + 3650);
  const matured = assetForecast({ deposit: { dailyNet: 100, elapsedDays: 32, days: 32 }, fund: { perDay: 10 } });
  near(matured.daily, 10); near(matured.month, 300);
});

import { wheelPositions } from './liveEarnings.js';
test('sayaç çarkı: son hane akar, üst hane sadece 9→0 geçişinde döner', () => {
  const p = wheelPositions('₺1.234,59', 123459.5);
  near(p.at(-1), 9.5); near(p.at(-2), 5 + 0.5); near(p.at(-4), 4);
  const q = wheelPositions('₺1.234,58', 123458.5);
  near(q.at(-2), 5);
  const r = wheelPositions('₺1.299,99', 129999.25);
  near(r.at(-1), 9.25); near(r.at(-2), 9.25); near(r.at(-4), 9.25); near(r.at(-5), 9.25); near(r.at(-6), 2.25); near(r.at(-8), 1);
  assert.deepEqual(wheelPositions('₺1,05', 105.7, false).filter((x) => x != null), [1, 0, 5]);
});

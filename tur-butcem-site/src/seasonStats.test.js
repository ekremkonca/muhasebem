import test from 'node:test';
import assert from 'node:assert/strict';
import { seasonMonths, seasonTotals, agencyStats, speedTone } from './seasonStats.js';

const convert = (r) => Number(r.amount) * (r.currency === 'EUR' ? 50 : 1);
const metricsFor = (rows) => ({
  tourIncome: rows.filter((r) => r.type !== 'Tur Masrafı' && r.status === 'Ödendi').reduce((s, r) => s + convert(r), 0),
  expense: rows.filter((r) => r.type === 'Tur Masrafı').reduce((s, r) => s + convert(r), 0),
  tourCount: rows.filter((r) => r.type === 'Tur Geliri').length,
  pending: rows.filter((r) => r.status === 'Ödenmedi').reduce((s, r) => s + convert(r), 0),
});

const rows = [
  { id: 1, date: '2026-04-10', type: 'Tur Geliri', amount: 100, currency: 'EUR', status: 'Ödendi', agency: 'Tez Tour', created_at: '2026-04-10 18:00:00', updated_at: '2026-04-10 18:00:00' },
  { id: 2, date: '2026-04-20', type: 'Tur Masrafı', amount: 500, currency: 'TRY', status: 'Ödendi', agency: '' },
  { id: 3, date: '2026-06-02', type: 'Tur Geliri', amount: 2000, currency: 'TRY', status: 'Ödendi', agency: 'tez tour', created_at: '2026-06-02 10:00:00', updated_at: '2026-06-22 10:00:00' },
  { id: 4, date: '2026-06-05', type: 'Tur Geliri', amount: 40, currency: 'EUR', status: 'Ödenmedi', agency: 'Viking', created_at: '2026-06-05 10:00:00', updated_at: '2026-06-05 10:00:00' },
  { id: 5, date: '2026-06-06', type: 'Bahşiş', amount: 300, currency: 'TRY', status: 'Ödendi', agency: 'Viking', created_at: '2026-06-06 10:00:00', updated_at: '2026-06-06 10:00:00' },
  // Back-filled two months later as already paid: no signal about payment speed.
  { id: 6, date: '2026-04-02', type: 'Tur Geliri', amount: 10, currency: 'TRY', status: 'Ödendi', agency: 'Tez Tour', created_at: '2026-06-01 10:00:00', updated_at: '2026-06-01 10:00:00' },
];

test('season months fill gaps and keep monthly-report totals', () => {
  const months = seasonMonths(rows, metricsFor, convert);
  assert.deepEqual(months.map((m) => m.key), ['2026-04', '2026-05', '2026-06']);
  assert.equal(months[0].income, 5010);
  assert.equal(months[0].expense, 500);
  assert.equal(months[1].records, 0);
  assert.equal(months[2].tips, 300);
  const t = seasonTotals(months);
  assert.equal(t.income, 5000 + 10 + 2300);
  assert.equal(t.net, 7310 - 500);
  assert.equal(t.tourCount, 4);
  assert.equal(t.best.key, '2026-04');
  assert.equal(t.activeMonths, 2);
});

test('agency stats merge names, split collected/pending and estimate delay', () => {
  const now = Date.parse('2026-06-15T12:00:00');
  const list = agencyStats(rows, convert, now);
  assert.equal(list[0].name, 'Tez Tour');
  assert.equal(list[0].tours, 3);
  assert.equal(list[0].total, 7010);
  assert.deepEqual(list[0].delays.sort((a, b) => a - b), [0, 20]);
  assert.equal(list[0].avgDelay, 10);
  const viking = list.find((a) => a.key === 'viking');
  assert.equal(viking.pending, 2000);
  assert.equal(viking.oldestWait, 10);
  assert.ok(Math.abs(list.reduce((s, a) => s + a.share, 0) - 1) < 1e-9);
  assert.equal(speedTone(3), 'fast');
  assert.equal(speedTone(20), 'mid');
  assert.equal(speedTone(45), 'slow');
  assert.equal(speedTone(null), 'none');
});

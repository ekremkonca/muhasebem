import test from 'node:test';
import assert from 'node:assert/strict';
import { rankAgencies, filterPeriod } from './seasonStats.js';

test('rankAgencies: gelir, tahsil ve hız ağırlıklı puan', () => {
  const list = [
    { name: 'A', total: 100, collectRate: 1, avgDelay: 0 },
    { name: 'B', total: 100, collectRate: 0.5, avgDelay: 30 },
    { name: 'C', total: 50, collectRate: 1, avgDelay: null },
  ];
  const r = rankAgencies(list);
  assert.equal(r[0].name, 'A'); assert.equal(r[0].score, 100); assert.equal(r[0].medal, '🥇');
  // B: 50 + 12.5 + 0 = 62.5 → 63 ; C: 25 + 25 + 12.5 = 62.5 → 63, tie → higher total first
  assert.equal(r[1].name, 'B'); assert.equal(r[1].score, 63);
  assert.equal(r[2].name, 'C'); assert.equal(r[2].medal, '🥉');
  assert.deepEqual(rankAgencies([]), []);
});

test('filterPeriod: bu ay ve son 90 gün', () => {
  const now = new Date(2026, 11, 20);
  const rows = [{ date: '2026-12-01' }, { date: '2026-11-30' }, { date: '2026-09-21' }, { date: '2026-09-20' }];
  assert.equal(filterPeriod(rows, 'month', now).length, 1);
  assert.equal(filterPeriod(rows, '90', now).length, 3);
  assert.equal(filterPeriod(rows, 'season', now).length, 4);
});

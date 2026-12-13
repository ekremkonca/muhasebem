import test from 'node:test';
import assert from 'node:assert/strict';
import { liveEarnings } from './liveEarnings.js';

const deposit = { dailyNet: 86400, elapsedDays: 10, days: 32, startDate: '2026-12-01' };
const fund = { dailyRate: 8640, publishedDate: '2026-12-10' };

test('hafta içi öğlen: mevduat ve fon günün yarısı kadar işler', () => {
  const r = liveEarnings({ now: new Date(2026, 11, 11, 12, 0, 0), deposit, fund });
  assert.equal(r.today, 43200 + 4320);
  assert.equal(r.extraOnTotal, 43200 + 4320);
  assert.equal(r.perSecond, 1 + 0.1);
});

test('hafta sonu fon saniyelik sayaca girmez', () => {
  const r = liveEarnings({ now: new Date(2026, 11, 12, 12, 0, 0), deposit, fund });
  assert.equal(r.today, 43200);
  assert.equal(r.fundActive, false);
  assert.equal(r.perSecond, 1);
});

test('bugünün TEFAS fiyatı geldiyse fon toplamda zaten var', () => {
  const r = liveEarnings({ now: new Date(2026, 11, 11, 18, 0, 0), deposit, fund: { ...fund, publishedDate: '2026-12-11' } });
  assert.equal(r.extraOnTotal, 64800);
  assert.equal(r.today, 64800 + 8640);
});

test('vade dolunca mevduat durur', () => {
  const r = liveEarnings({ now: new Date(2026, 11, 13, 12, 0, 0), deposit: { ...deposit, elapsedDays: 32 }, fund });
  assert.equal(r.depositActive, false);
  assert.equal(r.today, 0);
  assert.equal(r.running, false);
});

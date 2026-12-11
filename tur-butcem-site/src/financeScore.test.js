import test from 'node:test';
import assert from 'node:assert/strict';
import { financeScore } from './financeScore.js';

test('gelir yoksa skor sıfırdır', () => {
  assert.equal(financeScore({ income: 0, expense: 500 }).score, 0);
});

test('skor gelir dengesiyle birlikte hareket eder', () => {
  const good = financeScore({ income: 10000, expense: 1000, pending: 0 });
  const weak = financeScore({ income: 10000, expense: 9000, pending: 0 });
  assert.equal(good.score, 100);
  assert.ok(weak.score < good.score);
  assert.equal(weak.parts[0].points, 6);
});

test('bekleyen ve gecikmiş ödemeler puanı düşürür', () => {
  const s = financeScore({ income: 6000, expense: 0, pending: 4000, overdue: 2000 });
  assert.deepEqual(s.parts.map((p) => p.points), [50, 18, 10]);
  assert.equal(s.score, 78);
});

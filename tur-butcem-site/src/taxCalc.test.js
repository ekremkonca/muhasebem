import test from 'node:test';
import assert from 'node:assert/strict';
import { incomeTax, receipt, taxEstimate, activeMonths, taxDeadlines } from './taxCalc.js';

const near = (a, b, eps = 1) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);

test('tarife: sohbetteki örneklerle aynı', () => {
  near(incomeTax(190000), 28500);
  near(incomeTax(400000), 70500);
  near(incomeTax(500000), 97500);
  near(incomeTax(220316), 34563.2);
  near(incomeTax(1000000), 232500);
  assert.equal(incomeTax(-5), 0);
});

test('makbuz: net 7.115 → brüt 8.894, stopaj ve KDV 1.779', () => {
  const r = receipt(7115);
  near(r.gross, 8893.75);
  near(r.withheld, 1778.75);
  near(r.kdv, 1778.75);
  near(r.agencyTotal, 10672.5);
  near(r.toYou, 8893.75);
});

test('aktif ay: nisandan başlayan yıl, aralıkta 9 ay; gelecek yıl 0', () => {
  assert.equal(activeMonths(2026, '2026-04', new Date('2026-12-17')), 9);
  assert.equal(activeMonths(2026, '', new Date('2026-12-17')), 12);
  assert.equal(activeMonths(2025, '2026-04', new Date('2026-12-17')), 0);
  assert.equal(activeMonths(2027, '2027-04', new Date('2027-06-02')), 3);
});

test('yıllık tahmin: stopajlı, iade hesabı', () => {
  const rows = [
    { date: '2026-05-02', type: 'Tur Geliri', amount: 400000, status: 'Ödendi' },
    { date: '2026-06-02', type: 'Bahşiş', amount: 20000, status: 'Ödendi' },
    { date: '2026-06-03', type: 'Tur Geliri', amount: 9000, status: 'İade edildi' },
    { date: '2026-06-04', type: 'Tur Masrafı', amount: 5000, status: 'Ödendi' },
    { date: '2025-06-04', type: 'Tur Geliri', amount: 99999, status: 'Ödendi' },
  ];
  const e = taxEstimate(rows, {
    year: 2026, now: new Date('2026-12-17'),
    profile: { startMonth: '2026-04', bagkur: 10000, musavir: 0, kira: 20000, evPayi: 25, elektrik: 0, su: 0, internet: 0, odaAidati: 15000 },
    valueTRY: (r) => r.amount, isIncome: (r) => r.type !== 'Tur Masrafı', isExpense: (r) => r.type === 'Tur Masrafı',
  });
  assert.equal(e.months, 9);
  near(e.net, 420000);
  near(e.gross, 525000);
  near(e.withheld, 105000);
  near(e.expenseTotal, 90000 + 45000 + 15000 + 5000);
  near(e.base, 525000 - 155000);
  near(e.tax, incomeTax(370000));
  near(e.balance, 105000 - incomeTax(370000));
});

test('vergi takvimi sıralı ve gelecekte', () => {
  const now = new Date('2026-12-17');
  const d = taxDeadlines(now, 4);
  assert.equal(d.length, 4);
  assert.ok(d.every((x) => x.date >= new Date('2026-12-17')));
  assert.equal(d[0].title, 'KDV beyannamesi');
});

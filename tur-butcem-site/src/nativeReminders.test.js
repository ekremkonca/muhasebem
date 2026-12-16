import test from 'node:test';
import assert from 'node:assert/strict';
import { collectSummary } from './nativeReminders.js';

const isIncome = (r) => r.type !== 'Tur Masrafı';
const outstandingTRY = (r) => (r.amount - (r.paid_amount || 0)) * (r.currency === 'EUR' ? 50 : 1);
const now = new Date('2026-12-16T12:00:00');

test('yalnızca 30 günü geçmiş ödenmemiş gelirler sayılır', () => {
  const rows = [
    { tour: 'Efes', type: 'Tur Geliri', status: 'Ödenmedi', date: '2026-10-01', amount: 100, currency: 'EUR' },
    { tour: 'Pamukkale', type: 'Tur Geliri', status: 'Ödenmedi', date: '2026-12-10', amount: 9000, currency: 'TRY' },
    { tour: 'Bodrum', type: 'Tur Geliri', status: 'Ödendi', date: '2026-09-01', amount: 9000, currency: 'TRY' },
    { tour: 'Yakıt', type: 'Tur Masrafı', status: 'Ödenmedi', date: '2026-09-01', amount: 500, currency: 'TRY' },
    { tour: 'Kapadokya', type: 'Komisyon', status: 'Ödenmedi', date: '2026-11-16', amount: 2000, currency: 'TRY' },
  ];
  const s = collectSummary(rows, { isIncome, outstandingTRY, now });
  assert.equal(s.count, 2);
  assert.match(s.title, /^2 tahsilat 30 günü geçti · ₺7\.000$/);
  assert.equal(s.body.split('\n')[0], 'Efes · 76 gün · ₺5.000');
});

test('gecikmiş yoksa boş özet döner', () => {
  const s = collectSummary([{ tour: 'X', type: 'Tur Geliri', status: 'Ödenmedi', date: '2026-12-15', amount: 5, currency: 'TRY' }], { isIncome, outstandingTRY, now });
  assert.deepEqual(s, { count: 0, title: '', body: '' });
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { depositNotices, weeklyNotice, widgetData } from './nativeReminders.js';

const isIncome = (r) => r.type !== 'Tur Masrafı';
const isExpense = (r) => r.type === 'Tur Masrafı';
const valueTRY = (r) => r.amount * (r.currency === 'EUR' ? 50 : 1);
const outstandingTRY = (r) => (r.amount - (r.paid_amount || 0)) * (r.currency === 'EUR' ? 50 : 1);
const now = new Date('2026-12-16T14:05:00'); // Çarşamba

const rows = [
  { type: 'Tur Geliri', status: 'Ödendi', date: '2026-12-15', amount: 100, currency: 'EUR' },
  { type: 'Bahşiş', status: 'Ödendi', date: '2026-12-14', amount: 1000, currency: 'TRY' },
  { type: 'Tur Masrafı', status: 'Ödendi', date: '2026-12-02', amount: 500, currency: 'TRY' },
  { type: 'Tur Geliri', status: 'Ödenmedi', date: '2026-11-20', amount: 3000, currency: 'TRY' },
];
const events = [
  { title: 'Eski', date: '2026-12-10' },
  { title: 'İptal olan', date: '2026-12-16', status: 'İptal' },
  { title: 'Efes', date: '2026-12-17', time: '09:00' },
];

test('widget: bu ay net, bekleyen ve sıradaki tur', () => {
  const w = widgetData(rows, events, { isIncome, isExpense, valueTRY, outstandingTRY, now });
  assert.equal(w.month, 'Aralık');
  assert.equal(w.net, '₺5.500');
  assert.equal(w.pending, 'Bekleyen ₺3.000 · 1 kayıt');
  assert.equal(w.next, 'Yarın 09:00 · Efes');
  assert.equal(w.updated, 'Güncellendi 16 Ara 14:05');
});

test('widget: bakiyeler gizliyken tutarlar maskelenir', () => {
  const w = widgetData(rows, events, { isIncome, isExpense, valueTRY, outstandingTRY, hidden: true, now });
  assert.equal(w.net, '••••');
  assert.equal(w.pending, 'Bekleyen •••• · 1 kayıt');
});

test('haftalık özet: bu pazar 20:00, pazartesiden itibaren', () => {
  const n = weeklyNotice(rows, { isIncome, isTour: (r) => r.type === 'Tur Geliri', valueTRY, outstandingTRY, now });
  assert.equal(new Date(n.at).toString(), new Date('2026-12-20T20:00:00').toString());
  assert.equal(n.title, 'Bu hafta ₺6.000 kazandın'); // 14 Aralık pazartesi bu haftada
  assert.equal(n.body, '1 tur · bahşiş ₺1.000\nBekleyen tahsilat ₺3.000');
});

test('mevduat: geçmiş tarihler iptal, gelecekler planlanır', () => {
  const d = depositNotices({ bank: 'AKBANK', endDate: '2026-12-25', total: 2054246.58 }, now);
  assert.equal(new Date(d['deposit-3d'].at).toString(), new Date('2026-12-22T10:00:00').toString());
  assert.equal(d['deposit-3d'].body, 'AKBANK · ₺2.054.247 · vade 25 Ara');
  const past = depositNotices({ endDate: '2026-12-17' }, now);
  assert.equal(past['deposit-3d'], null);
  assert.ok(past['deposit-end']);
});

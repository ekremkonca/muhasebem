import test from 'node:test';
import assert from 'node:assert/strict';
import { placeOf, routeStats, project, TURKEY_PATHS, MAP_SIZE, arcPath } from './routeMap.js';

test('placeOf: tur adından yer bulur', () => {
  assert.equal(placeOf({ tour: 'Efes Antik Kent' }).name, 'Efes');
  assert.equal(placeOf({ tour: 'Kuşadası Liman Turu' }).name, 'Kuşadası');
  assert.equal(placeOf({ tour: 'Şirince Köyü' }).name, 'Şirince');
  assert.equal(placeOf({ tour: 'KAPADOKYA BALON' }).name, 'Kapadokya');
  assert.equal(placeOf({ tour: 'Rodos Adası' }).name, 'Rodos');
  assert.equal(placeOf({ tour: 'Kaş - Kekova' }).name, 'Demre');
  assert.equal(placeOf({ tour: 'Kaş gezisi' }).name, 'Kaş');
  assert.equal(placeOf({ tour: 'Kasım turu' }), null);
  assert.equal(placeOf({ tour: 'Şehir turu' }), null);
  assert.equal(placeOf({}), null);
});

test('routeStats: şehir toplamları, bekleyen ve güzergâhlar', () => {
  const rows = [
    { type: 'Tur Geliri', tour: 'Efes', date: '2026-05-01', status: 'Ödendi', amount: 100 },
    { type: 'Tur Geliri', tour: 'Pamukkale', date: '2026-05-02', status: 'Ödenmedi', amount: 50 },
    { type: 'Tur Geliri', tour: 'Efes', date: '2026-05-03', status: 'Ödendi', amount: 100 },
    { type: 'Tur Geliri', tour: 'Pamukkale', date: '2026-05-04', status: 'Ödendi', amount: 50 },
    { type: 'Tur Geliri', tour: 'Bilinmeyen', date: '2026-05-05', status: 'Ödendi', amount: 10 },
    { type: 'Tur Geliri', tour: 'Efes', date: '2026-05-06', status: 'İade edildi', amount: 100 },
    { type: 'Bahşiş', tour: 'Efes', date: '2026-05-06', status: 'Ödendi', amount: 999 },
  ];
  const s = routeStats(rows, (r) => r.amount, (r) => r.type === 'Tur Geliri');
  assert.equal(s.cities.length, 2);
  assert.equal(s.cities[0].name, 'Efes'); assert.equal(s.cities[0].total, 200); assert.equal(s.cities[0].tours, 2); assert.equal(s.cities[0].weight, 1);
  assert.equal(s.cities[1].pending, 50); assert.equal(s.cities[1].paid, 50);
  assert.equal(s.unmatched, 1);
  assert.equal(s.routes.length, 1); assert.equal(s.routes[0].count, 3); assert.equal(s.routes[0].pending, true);
  assert.deepEqual(routeStats([], (r) => r.amount, () => true), { cities: [], routes: [], unmatched: 0, total: 0 });
});

test('harita: izdüşüm ve yollar geçerli', () => {
  const [x, y] = project(28.98, 41.01);
  assert.ok(x > 0 && y > 0 && x < MAP_SIZE.w && y < MAP_SIZE.h);
  assert.equal(TURKEY_PATHS.length, 2);
  assert.ok(TURKEY_PATHS.every((p) => /^M[\d. L]+Z$/.test(p)));
  assert.match(arcPath({ x: 0, y: 0 }, { x: 10, y: 0 }), /^M0 0Q/);
});

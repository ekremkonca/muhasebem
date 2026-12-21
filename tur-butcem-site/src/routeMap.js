// Gece rotası haritası: kayıtlardaki tur adlarından şehir bulur, şehir başına
// geliri toplar ve sezonun en sık izlenen güzergâhlarını çıkarır.
// Saf fonksiyonlar; arayüz src/RouteMapHero.jsx içinde.

const fold = (s) => String(s || '')
  .toLocaleLowerCase('tr-TR')
  .replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c')
  .replace(/â/g, 'a').replace(/î/g, 'i').replace(/û/g, 'u');

// [görünen ad, boylam, enlem, anahtar kelimeler]. Sıra önemli: daha özel yerler önce.
export const PLACES = [
  ['Şirince', 27.43, 37.94, ['sirince']],
  ['Kuşadası', 27.26, 37.86, ['kusadasi', 'kusadas']],
  ['Efes', 27.34, 37.94, ['efes', 'ephesus', 'selcuk', 'meryem ana', 'artemis']],
  ['Pamukkale', 29.12, 37.92, ['pamukkale', 'hierapolis', 'denizli', 'laodikeia', 'laodicea']],
  ['Afrodisias', 28.72, 37.71, ['afrodisias', 'aphrodisias']],
  ['Kapadokya', 34.83, 38.64, ['kapadokya', 'cappadocia', 'goreme', 'urgup', 'nevsehir', 'avanos', 'uchisar', 'balon']],
  ['İstanbul', 28.98, 41.01, ['istanbul', 'sultanahmet', 'topkapi', 'ayasofya', 'bogaz', 'bosphorus', 'kapali carsi']],
  ['Antalya', 30.71, 36.89, ['antalya', 'kaleici', 'duden', 'perge', 'aspendos']],
  ['Side', 31.39, 36.77, ['side']],
  ['Alanya', 32.0, 36.54, ['alanya']],
  ['Kemer', 30.56, 36.6, ['kemer', 'phaselis', 'tahtali']],
  ['Olimpos', 30.47, 36.4, ['olimpos', 'olympos', 'cirali', 'yanartas']],
  ['Demre', 29.98, 36.24, ['demre', 'myra', 'kekova', 'noel baba']],
  ['Kaş', 29.64, 36.2, ['kas ', 'kalkan']],
  ['Fethiye', 29.12, 36.62, ['fethiye', 'oludeniz', 'saklikent', 'kayakoy', 'dalyan']],
  ['Marmaris', 28.27, 36.85, ['marmaris', 'datca']],
  ['Bodrum', 27.43, 37.03, ['bodrum']],
  ['Didim', 27.27, 37.38, ['didim', 'didyma', 'apollon']],
  ['Milet', 27.28, 37.53, ['milet', 'miletos']],
  ['Priene', 27.3, 37.66, ['priene']],
  ['İzmir', 27.14, 38.42, ['izmir', 'kordon', 'kemeralti']],
  ['Bergama', 27.18, 39.12, ['bergama', 'pergamon', 'asklepion']],
  ['Truva', 26.24, 39.96, ['truva', 'troya', 'troy', 'assos']],
  ['Çanakkale', 26.41, 40.15, ['canakkale', 'gelibolu', 'gallipoli', 'anzak', 'sehitlik']],
  ['Bursa', 29.06, 40.19, ['bursa', 'uludag', 'cumalikizik']],
  ['Safranbolu', 32.69, 41.25, ['safranbolu']],
  ['Ankara', 32.85, 39.93, ['ankara', 'anitkabir']],
  ['Konya', 32.49, 37.87, ['konya', 'mevlana']],
  ['Trabzon', 39.72, 41.0, ['trabzon', 'sumela', 'uzungol']],
  ['Nemrut', 38.74, 37.98, ['nemrut']],
  ['Şanlıurfa', 38.79, 37.16, ['urfa', 'gobeklitepe', 'gobekli', 'harran']],
  ['Mardin', 40.74, 37.31, ['mardin', 'midyat']],
  ['Rodos', 28.22, 36.43, ['rodos', 'rhodes']],
  ['Kos', 27.29, 36.89, ['kos ', 'istankoy']],
  ['Sakız', 26.14, 38.37, ['sakiz adasi', 'chios']],
  ['Midilli', 26.55, 39.1, ['midilli', 'lesbos']],
].map(([name, lon, lat, keys]) => ({ name, lon, lat, keys }));

/**
 * Tur adı ve notundan bir yer bulur; yoksa null. Anahtarlar kelime başına
 * göre eşleşir ("efes" → "Efes Antik Kent"); sonu boşluklu anahtar tam kelime
 * ister ("kas " yalnız "Kaş", "Kasım" değil).
 */
export function placeOf(record) {
  const text = ` ${fold([record?.tour, record?.note, record?.notes].filter(Boolean).join(' ')).replace(/[^a-z0-9]+/g, ' ').trim()} `;
  if (!text.trim()) return null;
  for (const p of PLACES) {
    if (p.keys.some((k) => (k.endsWith(' ') ? text.includes(` ${k}`) : text.includes(` ${k}`)))) return p;
  }
  return null;
}

// Basit eşdikdörtgen izdüşüm (39° enlemde boylamı daraltır). Harita kutusu 0..W, 0..H.
export const MAP_BOX = { lon0: 25.6, lat0: 42.25, k: 60, kx: 60 * Math.cos((39 * Math.PI) / 180) };
export const project = (lon, lat) => [
  Math.round((lon - MAP_BOX.lon0) * MAP_BOX.kx * 10) / 10,
  Math.round((MAP_BOX.lat0 - lat) * MAP_BOX.k * 10) / 10,
];

const THRACE = [[26.08, 40.72], [26.35, 41.2], [26.56, 41.66], [26.6, 41.93], [27.05, 42.08], [27.55, 41.97], [28.02, 41.98], [28.4, 41.62], [28.9, 41.32], [29.1, 41.22], [29.03, 41.01], [28.6, 40.97], [28.0, 40.99], [27.5, 40.97], [27.1, 40.62], [26.67, 40.41], [26.36, 40.18], [26.19, 40.05], [26.25, 40.25], [26.5, 40.45], [26.85, 40.6], [26.5, 40.64]];
const ANATOLIA = [[29.05, 41.08], [29.1, 41.2], [29.9, 41.15], [30.6, 41.15], [31.4, 41.3], [32.0, 41.55], [32.6, 41.85], [33.3, 42.0], [34.2, 41.98], [35.15, 42.02], [35.4, 41.7], [36.0, 41.73], [36.33, 41.29], [37.0, 41.15], [37.88, 41.0], [38.4, 40.95], [39.0, 41.05], [39.7, 41.0], [40.5, 41.05], [41.0, 41.25], [41.55, 41.52], [42.5, 41.45], [43.0, 41.25], [43.45, 41.1], [43.6, 40.8], [43.7, 40.4], [44.0, 40.0], [44.6, 39.85], [44.82, 39.72], [44.4, 39.4], [44.2, 39.0], [44.3, 38.4], [44.4, 38.0], [44.75, 37.6], [44.8, 37.15], [44.3, 37.0], [43.8, 37.25], [43.0, 37.33], [42.4, 37.1], [41.5, 37.08], [40.5, 36.9], [39.8, 36.75], [39.0, 36.7], [38.3, 36.85], [37.5, 36.65], [36.9, 36.75], [36.6, 36.8], [36.7, 36.4], [36.5, 36.2], [36.15, 35.82], [35.95, 35.95], [35.9, 36.3], [36.15, 36.6], [36.0, 36.95], [35.6, 36.6], [35.38, 36.57], [34.6, 36.8], [34.0, 36.3], [33.3, 36.15], [32.8, 36.05], [32.3, 36.4], [32.0, 36.55], [31.4, 36.78], [30.7, 36.88], [30.55, 36.5], [30.4, 36.2], [29.9, 36.2], [29.64, 36.2], [29.3, 36.25], [29.1, 36.6], [28.6, 36.75], [28.27, 36.85], [28.0, 36.6], [27.4, 36.7], [27.8, 36.95], [27.43, 37.03], [27.6, 37.25], [27.25, 37.35], [27.3, 37.85], [26.8, 38.0], [26.35, 38.3], [26.6, 38.65], [26.8, 38.45], [27.1, 38.45], [26.9, 38.75], [26.8, 39.0], [26.7, 39.3], [26.9, 39.55], [26.6, 39.55], [26.1, 39.5], [26.15, 39.9], [26.4, 40.15], [26.7, 40.35], [27.3, 40.42], [27.7, 40.35], [27.9, 40.5], [28.2, 40.4], [28.6, 40.38], [28.9, 40.38], [29.0, 40.55], [29.4, 40.75], [29.9, 40.75], [29.5, 40.8], [29.2, 40.95]];
const toPath = (pts) => `M${pts.map(([lon, lat]) => project(lon, lat).join(' ')).join('L')}Z`;
export const TURKEY_PATHS = [toPath(THRACE), toPath(ANATOLIA)];
const xs = [...THRACE, ...ANATOLIA].map(([lon, lat]) => project(lon, lat));
export const MAP_SIZE = { w: Math.ceil(Math.max(...xs.map((p) => p[0]))), h: Math.ceil(Math.max(...xs.map((p) => p[1]))) };

/**
 * Şehir istatistikleri ve güzergâhlar.
 * rows: kayıtlar; value(r): kaydın para değeri (seçili para biriminde);
 * isTour(r): tur geliri mi. İade edilenler ve tutarı olmayanlar sayılmaz.
 */
export function routeStats(rows, value, isTour) {
  const map = new Map();
  const visits = [];
  let unmatched = 0;
  for (const r of rows) {
    if (!isTour(r) || r.status === 'İade edildi' || !(Number(r.amount) > 0)) continue;
    const place = placeOf(r);
    if (!place) { unmatched += 1; continue; }
    const v = value(r);
    const c = map.get(place.name) || { ...place, total: 0, paid: 0, pending: 0, tours: 0, rows: [], last: '' };
    c.total += v; c.tours += 1; c.rows.push(r);
    if (r.status === 'Ödendi') c.paid += v; else c.pending += v;
    if (String(r.date) > c.last) c.last = String(r.date);
    map.set(place.name, c);
    visits.push({ date: String(r.date || ''), name: place.name });
  }
  const cities = [...map.values()].sort((a, b) => b.total - a.total);
  const max = Math.max(0, ...cities.map((c) => c.total));
  const total = cities.reduce((s, c) => s + c.total, 0);
  cities.forEach((c) => { c.share = total > 0 ? c.total / total : 0; c.weight = max > 0 ? c.total / max : 0; [c.x, c.y] = project(c.lon, c.lat); });

  visits.sort((a, b) => a.date.localeCompare(b.date));
  const pairs = new Map();
  for (let i = 1; i < visits.length; i += 1) {
    const a = visits[i - 1].name, b = visits[i].name;
    if (a === b) continue;
    const key = [a, b].sort((x, y) => x.localeCompare(y, 'tr')).join('→');
    pairs.set(key, (pairs.get(key) || 0) + 1);
  }
  const byName = Object.fromEntries(cities.map((c) => [c.name, c]));
  const routes = [...pairs.entries()]
    .map(([key, count]) => { const [a, b] = key.split('→'); return { from: byName[a], to: byName[b], count, pending: (byName[a].pending > 0 || byName[b].pending > 0) }; })
    .sort((x, y) => y.count - x.count)
    .slice(0, 6);
  return { cities, routes, unmatched, total };
}

/** İki nokta arasında hafif kavisli yay (SVG path). */
export function arcPath(a, b, bend = 0.22) {
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  const dx = b.x - a.x, dy = b.y - a.y;
  const cx = mx - dy * bend, cy = my + dx * bend * -1;
  return `M${a.x} ${a.y}Q${Math.round(cx * 10) / 10} ${Math.round(cy * 10) / 10} ${b.x} ${b.y}`;
}

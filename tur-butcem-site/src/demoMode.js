// DEMO MODE — only for the design preview (tasarim-v2.rehberlikmuhasebe.pages.dev)
// or when localStorage['muhasebe:demo'] === '1'. It answers every /api/* call in
// the browser from a generated, made-up data set, so the real database is never
// read or written. Changes made in demo mode live in memory until the page reloads.
// On the production site this module does nothing.

const DEMO_HOSTS = ['tasarim-v2.rehberlikmuhasebe.pages.dev'];
const enabled = (() => {
  try {
    if (typeof window === 'undefined') return false;
    if (DEMO_HOSTS.includes(window.location.hostname)) return true;
    return window.location.hostname === 'localhost' && window.localStorage.getItem('muhasebe:demo') === '1';
  } catch { return false; }
})();

// --- deterministic random -------------------------------------------------
let seed = 20261215;
const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const pick = list => list[Math.floor(rnd() * list.length)];
const between = (a, b) => a + rnd() * (b - a);
const round = (value, step) => Math.round(value / step) * step;
let idn = 0;
const uid = prefix => `demo-${prefix}-${(++idn).toString(36)}-${Math.floor(rnd() * 1e9).toString(36)}`;
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const stamp = d => `${iso(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:00`;
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

const TOURS = [
  ['Efes Antik Kent', 'TRY', 38000, 62000], ['Meryem Ana Evi', 'EUR', 650, 1400], ['Şirince Köyü', 'TRY', 22000, 36000],
  ['Pamukkale Hierapolis', 'TRY', 45000, 78000], ['Bodrum Tekne', 'EUR', 1400, 2900], ['Topkapı Sarayı', 'EUR', 1200, 2400],
  ['Kapadokya Balon', 'USD', 1600, 3200], ['Rodos Adası', 'EUR', 1800, 3100], ['Didim Apollon', 'TRY', 26000, 42000],
  ['Priene Milet Didyma', 'TRY', 30000, 52000], ['Kuşadası Liman Turu', 'USD', 700, 1500], ['Bergama Asklepion', 'TRY', 28000, 47000],
];
const AGENCIES = ['Jolly Tur', 'Tatilbudur', 'ETS Tur', 'Setur', 'Pronto Tour', 'Coral Travel', 'TUI Türkiye'];
const SHIPS = ['', '', '', 'MSC Orchestra', 'Celebrity Edge', 'Norwegian Jade', 'Costa Fortuna'];
const EXPENSES = [['Yakıt', 900, 3800], ['Otopark ve köprü', 300, 1400], ['Müze kartı', 1500, 4200], ['Rehber kokartı yenileme', 2500, 6000], ['Telefon ve internet', 600, 1500], ['Yemek', 400, 1800]];
const RATES = { TRY: 1, USD: 42.85, EUR: 50.1, GBP: 57.4 };

function build() {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  const seasonStart = new Date(today.getFullYear(), 3, 1, 12);
  const records = [];
  const events = [];
  const push = r => records.push({
    guest: '', ship: '', tags: '', note: '', source_event_id: null, deleted_at: null,
    created_at: stamp(addDays(new Date(r.date), 0)), updated_at: stamp(addDays(new Date(r.date), 0)), ...r,
  });

  // Tours: busier in summer, a few per week.
  for (let d = new Date(seasonStart); d <= addDays(today, 16); d = addDays(d, 1)) {
    const month = d.getMonth();
    const busy = month >= 5 && month <= 8 ? 0.62 : month === 4 || month === 9 ? 0.45 : 0.28;
    if (rnd() > busy) continue;
    const [tour, currency, lo, hi] = pick(TOURS);
    const amount = currency === 'TRY' ? round(between(lo, hi) * 0.55, 100) : round(between(lo, hi) * 0.55, 10);
    const date = iso(d);
    const future = d > today;
    const ageDays = Math.round((today - d) / 864e5);
    const unpaid = future || (ageDays < 35 ? rnd() < 0.45 : rnd() < 0.04);
    const agency = pick(AGENCIES);
    const id = uid('r');
    const eventId = uid('e');
    push({ id, date, tour, agency, ship: pick(SHIPS), type: 'Tur Geliri', amount, currency, status: unpaid ? 'Ödenmedi' : 'Ödendi', due_date: date, paid_amount: unpaid ? 0 : amount, source_event_id: eventId });
    events.push({ id: eventId, date, time: pick(['08:30', '09:00', '09:30', '10:00', '']), company: agency, title: tour, note: '', status: 'Kesinleşti', category: 'Tur Geliri', amount, currency, recurrence: 'Yok', linked_record_id: id, created_at: stamp(d), updated_at: stamp(d) });
    if (!future && rnd() < 0.38) {
      const tipCurrency = rnd() < 0.6 ? 'TRY' : pick(['EUR', 'USD']);
      const tip = tipCurrency === 'TRY' ? round(between(800, 5200), 50) : round(between(40, 220), 5);
      push({ id: uid('r'), date, tour, agency, type: 'Bahşiş', amount: tip, currency: tipCurrency, status: 'Ödendi', due_date: date, paid_amount: tip });
    }
    if (!future && rnd() < 0.14) {
      const fee = round(between(1500, 11000), 50);
      push({ id: uid('r'), date, tour, agency: pick(['Halı Mağazası', 'Deri Center', 'Seramik Atölyesi', 'Kuyumcu']), type: 'Komisyon', amount: fee, currency: 'TRY', status: rnd() < 0.85 ? 'Ödendi' : 'Ödenmedi', due_date: date, paid_amount: 0 });
    }
  }
  // Expenses, roughly weekly.
  for (let d = new Date(seasonStart); d <= today; d = addDays(d, Math.round(between(4, 10)))) {
    const [label, lo, hi] = pick(EXPENSES);
    const amount = round(between(lo, hi), 10);
    const refund = rnd() < 0.25;
    push({ id: uid('r'), date: iso(d), tour: label, agency: '', type: 'Tur Masrafı', amount, currency: 'TRY', status: refund ? 'Ödenmedi' : 'Ödendi', due_date: iso(d), paid_amount: refund ? 0 : amount });
  }
  for (const r of records) if (r.type === 'Komisyon' && r.status === 'Ödendi') r.paid_amount = r.amount;
  records.sort((a, b) => b.date.localeCompare(a.date));

  // A few personal calendar notes without money.
  [3, 9, 21].forEach(n => events.push({ id: uid('e'), date: iso(addDays(today, n)), time: '14:00', company: '', title: pick(['Kokart yenileme', 'Acenta toplantısı', 'Muhasebeci görüşmesi']), note: '', status: 'Planlandı', category: 'Not', amount: 0, currency: 'TRY', recurrence: 'Yok', linked_record_id: null, created_at: stamp(today), updated_at: stamp(today) }));

  // Fund price history: about 0.11 % a day, published on business days.
  const history = [];
  let price = 15.12;
  const days = [];
  for (let d = new Date(today); days.length < 45; d = addDays(d, -1)) if (d.getDay() !== 0 && d.getDay() !== 6) days.push(new Date(d));
  for (const d of days) { history.unshift({ date: iso(d), price: Number(price.toFixed(6)), name: 'AK PORTFÖY PARA PİYASASI (TL) FONU' }); price /= 1 + between(0.00098, 0.00122); }
  const last = history.at(-1);
  const prev = history.at(-2);
  const tefas = {
    fundCode: 'ALE', name: 'AK PORTFÖY PARA PİYASASI (TL) FONU', category: 'Para Piyasası Fonu', price: last.price,
    dailyReturn: Number(((last.price / prev.price - 1) * 100).toFixed(4)), dailyReturnSource: 'DEMO', fundSize: 78659068628.24,
    investorCount: 145079, publishedDate: last.date, previousPrice: prev.price, history, source: 'DEMO', sourceUrl: '',
    fetchedAt: new Date().toISOString(), cached: true,
  };

  const depositStart = addDays(today, -9);
  const assets = {
    deposit: { bank: 'AKBANK', principal: 2750000, annualRate: 42.5, startDate: iso(depositStart), days: 32, withholdingRate: 17.5 },
    fund: { fundCode: 'ALE', baseUnits: 0, baseAveragePrice: 0, manualUnits: null, manualAveragePrice: null, lastManualPrice: 0, transactions: [
      { id: uid('t'), date: iso(addDays(today, -96)), type: 'buy', units: 52000, price: 13.41 },
      { id: uid('t'), date: iso(addDays(today, -61)), type: 'buy', units: 21500, price: 13.98 },
      { id: uid('t'), date: iso(addDays(today, -24)), type: 'sell', units: 4000, price: 14.71 },
    ] },
    updatedAt: stamp(today),
  };

  const movements = [
    { id: uid('m'), date: iso(addDays(today, -80)), kind: 'Döviz Bozum', amount: 1500, currency: 'EUR', rate: 47.9, try_amount: 71850, account: 'Banka', note: 'Yaz sezonu euro bozumu', include_in_net: 0 },
    { id: uid('m'), date: iso(addDays(today, -41)), kind: 'Döviz Bozum', amount: 900, currency: 'USD', rate: 41.8, try_amount: 37620, account: 'Banka', note: '', include_in_net: 0 },
  ].map(m => ({ ...m, created_at: stamp(today), updated_at: stamp(today) }));

  const markets = [
    ['USDTRY', 'USD / TL', 42.85, 0.21], ['EURTRY', 'EUR / TL', 50.1, -0.12], ['GBPTRY', 'GBP / TL', 57.4, 0.08],
    ['XAUUSD', 'Ons Altın / USD', 3712.4, 0.64], ['BTCUSDT', 'Bitcoin / Tether', 101250, -1.35], ['XU100', 'BIST 100', 11840, 0.92],
  ].map(([symbol, label, p, changePercent]) => ({ symbol, label, price: p, changePercent, currency: '', marketTime: Math.floor(Date.now() / 1000) }));

  return {
    records, trash: [], events, assets, tefas, movements, markets,
    homeCash: [{ code: 'TRY', amount: 48500, label: '' }, { code: 'EUR', amount: 1350, label: 'Kasa' }, { code: 'USD', amount: 820, label: '' }, { code: 'GBP', amount: 140, label: '' }],
    settings: { rates: { ...RATES }, updatedAt: stamp(today) },
  };
}

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });

function install() {
  const db = build();
  const realFetch = window.fetch.bind(window);
  const readBody = async init => { try { return init?.body ? JSON.parse(init.body) : {}; } catch { return {}; } };
  const syncEventFromRecord = r => {
    const e = db.events.find(x => x.linked_record_id === r.id);
    if (e) Object.assign(e, { date: r.date, title: r.tour, company: r.agency, amount: r.amount, currency: r.currency, category: r.type });
  };

  window.fetch = async (input, init = {}) => {
    const href = typeof input === 'string' ? input : input?.url || String(input);
    const url = new URL(href, window.location.href);
    if (url.origin !== window.location.origin || !url.pathname.startsWith('/api/')) return realFetch(input, init);
    const method = String(init?.method || (typeof input === 'object' && input?.method) || 'GET').toUpperCase();
    const path = url.pathname.replace(/\/+$/, '');
    const q = url.searchParams;
    const body = method === 'GET' ? {} : await readBody(init);
    await new Promise(r => setTimeout(r, 60));

    switch (path) {
      case '/api/auth': return json({ configured: true, authenticated: true, ok: true });
      case '/api/health': return json({ ok: true, api: 'demo', d1: true });
      case '/api/settings':
      case '/api/rates-refresh':
        if (method === 'PUT' && body?.rates) Object.assign(db.settings.rates, body.rates);
        return json(db.settings);
      case '/api/markets': return json({ quotes: db.markets, fetchedAt: new Date().toISOString() });
      case '/api/tefas': return json(db.tefas);
      case '/api/news': return json({ items: [] });
      case '/api/tax-profile':
        if (method === 'PUT') db.taxProfile = body?.profile || {};
        return json({ profile: db.taxProfile || { startMonth: `${new Date().getFullYear()}-04`, bagkur: 12500, musavir: 3500, kira: 25000, evPayi: 25, elektrik: 3000, su: 1000, internet: 850, odaAidati: 15000 } });
      case '/api/history': return json({ history: [] });
      case '/api/backups': return json(method === 'GET' ? { backups: [] } : { ok: true });
      case '/api/month-closings': return json(method === 'GET' ? { closings: [] } : { ok: true, closing: body });
      case '/api/seasons': return json(method === 'GET' ? { archives: [], active: { title: 'Aktif Sezon', startDate: `${new Date().getFullYear()}-04-01` } } : { ok: true });
      case '/api/home-cash':
        if (method === 'PUT' && Array.isArray(body?.balances)) db.homeCash = body.balances;
        return json({ balances: db.homeCash });
      case '/api/assets':
        if (method === 'PUT') { db.assets = { ...db.assets, ...body, updatedAt: new Date().toISOString().slice(0, 19).replace('T', ' ') }; }
        return json(db.assets);
      case '/api/cash-movements': {
        if (method === 'GET') return json({ movements: db.movements });
        if (method === 'POST') { const m = { ...(body.movement || body), id: uid('m') }; db.movements.unshift(m); return json({ movement: m }, 201); }
        if (method === 'PATCH') { const m = body.movement || body; const i = db.movements.findIndex(x => x.id === m.id); if (i >= 0) db.movements[i] = { ...db.movements[i], ...m }; return json({ movement: db.movements[i] || m }); }
        if (method === 'DELETE') { const id = q.get('id'); db.movements = db.movements.filter(x => x.id !== id); return json({ id, deleted: true }); }
        break;
      }
      case '/api/records': {
        if (method === 'GET') return json({ records: q.get('trash') === '1' ? db.trash : db.records });
        if (method === 'POST') {
          const incoming = Array.isArray(body?.records) ? body.records : [body?.record ?? body];
          const saved = incoming.map(r => ({ guest: '', ship: '', tags: '', note: '', source_event_id: null, paid_amount: 0, deleted_at: null, ...r, id: r.id || uid('r'), created_at: stamp(new Date()), updated_at: stamp(new Date()) }));
          for (const r of saved) { db.records = db.records.filter(x => x.id !== r.id); db.records.unshift(r); }
          db.records.sort((a, b) => b.date.localeCompare(a.date));
          return json({ records: saved }, 201);
        }
        if (method === 'PATCH') {
          if (body?.action === 'restore') {
            const r = db.trash.find(x => x.id === body.id); if (!r) return json({ error: 'Kayıt bulunamadı.' }, 404);
            db.trash = db.trash.filter(x => x.id !== body.id); r.deleted_at = null; db.records.push(r); db.records.sort((a, b) => b.date.localeCompare(a.date));
            return json({ record: r });
          }
          if (body?.record) {
            const i = db.records.findIndex(x => x.id === body.record.id); if (i < 0) return json({ error: 'Kayıt bulunamadı.' }, 404);
            db.records[i] = { ...db.records[i], ...body.record }; syncEventFromRecord(db.records[i]);
            return json({ record: db.records[i] });
          }
          const r = db.records.find(x => x.id === body.id); if (!r) return json({ error: 'Kayıt bulunamadı.' }, 404);
          r.status = body.status; r.paid_amount = body.status === 'Ödendi' ? r.amount : 0;
          return json({ id: r.id, status: r.status });
        }
        if (method === 'DELETE') {
          const id = q.get('id');
          if (q.get('permanent') === '1') {
            if (q.get('all') === '1') { const n = db.trash.length; db.trash = []; return json({ permanent: true, deleted: n }); }
            db.trash = db.trash.filter(x => x.id !== id); return json({ id, permanent: true });
          }
          const r = db.records.find(x => x.id === id); if (!r) return json({ error: 'Kayıt bulunamadı.' }, 404);
          db.records = db.records.filter(x => x.id !== id); r.deleted_at = stamp(new Date()); db.trash.unshift(r);
          db.events = db.events.filter(e => e.linked_record_id !== id);
          return json({ id, deleted: true });
        }
        break;
      }
      case '/api/events': {
        if (method === 'GET') return json({ events: db.events });
        if (method === 'POST') {
          const e = { ...(body.event || body) }; e.id = e.id || uid('e');
          if (Number(e.amount) > 0) {
            const recordId = e.linked_record_id || uid('r'); e.linked_record_id = recordId;
            db.records.unshift({ id: recordId, date: e.date, tour: e.title, guest: '', agency: e.company || '', ship: '', type: e.category || 'Tur Geliri', amount: Number(e.amount), currency: e.currency || 'TRY', status: 'Ödenmedi', due_date: e.date, paid_amount: 0, tags: '', source_event_id: e.id, note: e.note || '', deleted_at: null, created_at: stamp(new Date()), updated_at: stamp(new Date()) });
            db.records.sort((a, b) => b.date.localeCompare(a.date));
          }
          db.events.push(e); return json({ event: e }, 201);
        }
        if (method === 'PATCH') {
          const e = body.event || body; const i = db.events.findIndex(x => x.id === e.id); if (i < 0) return json({ error: 'Etkinlik bulunamadı.' }, 404);
          db.events[i] = { ...db.events[i], ...e };
          const r = db.records.find(x => x.id === db.events[i].linked_record_id);
          if (r) Object.assign(r, { date: e.date ?? r.date, tour: e.title ?? r.tour, agency: e.company ?? r.agency, amount: e.amount != null ? Number(e.amount) : r.amount, currency: e.currency ?? r.currency });
          return json({ event: db.events[i] });
        }
        if (method === 'DELETE') {
          const id = q.get('id'); const e = db.events.find(x => x.id === id);
          db.events = db.events.filter(x => x.id !== id);
          if (e?.linked_record_id) { const r = db.records.find(x => x.id === e.linked_record_id); if (r) { db.records = db.records.filter(x => x !== r); r.deleted_at = stamp(new Date()); db.trash.unshift(r); } }
          return json({ ok: true });
        }
        break;
      }
      default: break;
    }
    return json({ ok: true });
  };

  window.__muhasebeDemo = true;
  const badge = () => {
    if (document.getElementById('demo-badge')) return;
    const el = document.createElement('div');
    el.id = 'demo-badge';
    el.textContent = 'DEMO · sahte veri';
    el.title = 'Bu önizlemedeki tüm veriler sahtedir. Gerçek veritabanına bağlı değildir; yaptığın değişiklikler sayfa yenilenince sıfırlanır.';
    el.style.cssText = 'position:fixed;left:50%;top:8px;transform:translateX(-50%);z-index:2147483000;padding:4px 12px;border-radius:999px;background:#f59e0b;color:#111;font:700 11px/1.4 system-ui,sans-serif;letter-spacing:.04em;box-shadow:0 4px 14px rgba(0,0,0,.25);pointer-events:auto';
    document.body.appendChild(el);
  };
  if (document.body) badge(); else document.addEventListener('DOMContentLoaded', badge);
}

if (enabled) install();

export const isDemo = enabled;

// Serbest meslek (turist rehberi) için yıllık gelir vergisi tahmini.
// Tahmindir: kesin hesap mali müşavirin işidir. Rakamlar sayfada da böyle anlatılır.

/** 2026 gelir vergisi tarifesi (ücret dışı kazançlar). [üst sınır, oran] */
export const TARIFF_2026 = [
  [190000, 0.15],
  [400000, 0.20],
  [1000000, 0.27],
  [5300000, 0.35],
  [Infinity, 0.40],
];

export function incomeTax(base, tariff = TARIFF_2026) {
  let rest = Math.max(0, Number(base) || 0), lower = 0, tax = 0;
  for (const [upper, rate] of tariff) {
    if (rest <= 0) break;
    const slice = Math.min(rest, upper - lower);
    tax += slice * rate;
    rest -= slice;
    lower = upper;
  }
  return tax;
}

/** Diliminin oranı (bir sonraki 1 TL'ye uygulanan). */
export function marginalRate(base, tariff = TARIFF_2026) {
  const b = Math.max(0, Number(base) || 0);
  for (const [upper, rate] of tariff) if (b < upper) return rate;
  return tariff[tariff.length - 1][1];
}

export const DEFAULT_PROFILE = {
  startMonth: '',         // mükellefiyetin başladığı ay (YYYY-MM); boşsa yılın başı
  stopaj: true,           // acenta %20 stopajı ücretin üstüne ekleyip kesiyor
  bagkur: 10157,          // aylık
  musavir: 3500,          // aylık (kendin yapıyorsan 0)
  kira: 25000,            // aylık ev kirası
  evPayi: 25,             // evin işe ayrılan yüzdesi (ör. 4 bölümden 1'i = 25)
  elektrik: 3000,         // aylık
  su: 1000,               // aylık
  internet: 850,          // aylık
  telefon: 0,             // aylık, işe ait kısım
  odaAidati: 15000,       // yıllık
  diger: 0,               // aylık diğer belgeli gider
};

export const STOPAJ_RATE = 0.20;
export const KDV_RATE = 0.20;

const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

/** Yılın kaç ayı sabit giderle geçti (başlangıç ayından bu aya / yıl sonuna kadar). */
export function activeMonths(year, startMonth, now = new Date()) {
  const first = /^\d{4}-\d{2}$/.test(startMonth || '') && startMonth.slice(0, 4) === String(year)
    ? Number(startMonth.slice(5, 7))
    : (startMonth && startMonth.slice(0, 4) > String(year) ? 13 : 1);
  const last = now.getFullYear() > year ? 12 : now.getFullYear() < year ? 0 : now.getMonth() + 1;
  return Math.max(0, last - first + 1);
}

/**
 * Yıllık tahmin. `rows` kayıtlardır; `valueTRY(r)` TL karşılığını verir.
 * Kayıtlardaki tur gelirleri elinize geçen net tutardır; stopajlı çalışılıyorsa
 * beyan edilen brüt = net / 0,80 ve kesilen stopaj = brüt × 0,20 olur.
 */
export function taxEstimate(rows = [], { year, profile = {}, valueTRY, isIncome, isExpense, now = new Date() } = {}) {
  const p = { ...DEFAULT_PROFILE, ...profile };
  const y = String(year);
  let net = 0, tourCount = 0, tourExpense = 0;
  const byMonth = Array.from({ length: 12 }, () => 0);
  for (const r of rows) {
    if (!r || String(r.date || '').slice(0, 4) !== y) continue;
    if (r.status === 'İade edildi') continue;
    const v = Number(valueTRY(r)) || 0;
    if (isIncome(r)) {
      net += v;
      byMonth[Number(String(r.date).slice(5, 7)) - 1] += v;
      if (String(r.type || '').toLocaleLowerCase('tr').includes('tur')) tourCount += 1;
    } else if (isExpense(r)) tourExpense += v;
  }
  const months = activeMonths(year, p.startMonth, now);
  const share = Math.min(100, Math.max(0, Number(p.evPayi) || 0)) / 100;
  const n = (x) => Math.max(0, Number(x) || 0);
  const expenses = [
    { key: 'bagkur', label: 'Bağkur', amount: n(p.bagkur) * months },
    { key: 'musavir', label: 'Mali müşavir', amount: n(p.musavir) * months },
    { key: 'kira', label: `Kira (%${Math.round(share * 100)})`, amount: n(p.kira) * share * months },
    { key: 'fatura', label: `Elektrik, su, internet (%${Math.round(share * 100)})`, amount: (n(p.elektrik) + n(p.su) + n(p.internet)) * share * months },
    { key: 'telefon', label: 'Telefon', amount: n(p.telefon) * months },
    { key: 'oda', label: 'Oda aidatı', amount: months > 0 ? n(p.odaAidati) : 0 },
    { key: 'diger', label: 'Diğer giderler', amount: n(p.diger) * months },
    { key: 'tur', label: 'Tur masrafları (kayıtlardan)', amount: tourExpense },
  ].filter((e) => e.amount > 0);
  const expenseTotal = expenses.reduce((s, e) => s + e.amount, 0);
  const gross = p.stopaj ? net / (1 - STOPAJ_RATE) : net;
  const withheld = p.stopaj ? gross * STOPAJ_RATE : 0;
  const base = Math.max(0, gross - expenseTotal);
  const tax = incomeTax(base);
  const balance = withheld - tax; // > 0 iade, < 0 ödenecek
  // Cebinde kalan: eline geçen net − giderler − (stopajla karşılanmayan vergi) + iade
  const kept = net - expenseTotal + balance;
  return {
    year: Number(year), months, net, gross, withheld, tourCount, byMonth,
    expenses, expenseTotal, base, tax, balance, kept,
    effective: gross > 0 ? tax / gross : 0,
    marginal: marginalRate(base),
  };
}

/** Makbuz: elinize geçecek net ücretten brüt, stopaj ve KDV. */
export function receipt(netFee, { stopaj = true } = {}) {
  const net = Math.max(0, Number(netFee) || 0);
  const gross = stopaj ? net / (1 - STOPAJ_RATE) : net;
  const withheld = stopaj ? gross * STOPAJ_RATE : 0;
  const kdv = gross * KDV_RATE;
  // Acentanın toplam ödediği: brüt + KDV (stopajı sizin adınıza maliyeye, kalanını size öder).
  return { net, gross, withheld, kdv, agencyTotal: gross + kdv, toYou: gross - withheld + kdv };
}

/** Yaklaşan vergi tarihleri (bugünden sonraki ilk `count` tanesi). */
export function taxDeadlines(now = new Date(), count = 4) {
  const out = [];
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  for (let y = now.getFullYear(); y <= now.getFullYear() + 1; y += 1) {
    for (let m = 0; m < 12; m += 1) {
      const prev = new Date(y, m - 1, 1);
      out.push({ date: new Date(y, m, 28), title: 'KDV beyannamesi', note: `${prev.toLocaleDateString('tr-TR', { month: 'long' })} ayı` });
      out.push({ date: new Date(y, m + 1, 0), title: 'Bağkur primi', note: 'Ay sonuna kadar' });
    }
    out.push({ date: new Date(y, 4, 17), title: 'Geçici vergi', note: '1. dönem (Ocak–Mart)' });
    out.push({ date: new Date(y, 7, 17), title: 'Geçici vergi', note: '2. dönem (Nisan–Haziran)' });
    out.push({ date: new Date(y, 10, 17), title: 'Geçici vergi', note: '3. dönem (Temmuz–Eylül)' });
    out.push({ date: new Date(y, 2, 31), title: 'Yıllık gelir vergisi beyannamesi', note: `${y - 1} yılı · 1–31 Mart` });
  }
  return out.filter((d) => d.date >= today).sort((a, b) => a.date - b.date).slice(0, count);
}

export { monthKey };

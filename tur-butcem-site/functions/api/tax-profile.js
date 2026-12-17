import { errorResponse, getDb, json, requireSession } from '../_lib.js';

// Vergi sayfasındaki sabit giderler (Bağkur, müşavir, kira payı…). Tek satır JSON olarak saklanır.
const NUMBERS = ['bagkur', 'musavir', 'kira', 'evPayi', 'elektrik', 'su', 'internet', 'telefon', 'odaAidati', 'diger'];

function clean(input = {}) {
  const out = {};
  for (const key of NUMBERS) {
    const value = Number(input[key]);
    if (input[key] !== undefined && Number.isFinite(value)) out[key] = Math.min(100000000, Math.max(0, value));
  }
  if (typeof input.stopaj === 'boolean') out.stopaj = input.stopaj;
  if (/^\d{4}-\d{2}$/.test(String(input.startMonth || ''))) out.startMonth = input.startMonth;
  else if (input.startMonth === '') out.startMonth = '';
  return out;
}

export async function onRequestGet(context) {
  try {
    const db = await getDb(context);
    await requireSession(context, db);
    const row = await db.prepare("SELECT value FROM settings WHERE key='tax_profile'").first();
    let profile = {};
    try { profile = clean(JSON.parse(row?.value || '{}')); } catch { profile = {}; }
    return json({ profile });
  } catch (error) {
    return errorResponse(error, 'Vergi ayarları okunamadı.');
  }
}

export async function onRequestPut(context) {
  try {
    const db = await getDb(context);
    await requireSession(context, db);
    const body = await context.request.json().catch(() => ({}));
    const profile = clean(body?.profile || {});
    await db.prepare(`INSERT INTO settings (key,value,updated_at) VALUES ('tax_profile',?,CURRENT_TIMESTAMP)
      ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=CURRENT_TIMESTAMP`).bind(JSON.stringify(profile)).run();
    return json({ profile });
  } catch (error) {
    return errorResponse(error, 'Vergi ayarları kaydedilemedi.');
  }
}

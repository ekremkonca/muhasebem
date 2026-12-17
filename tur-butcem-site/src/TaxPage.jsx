import React, { useEffect, useMemo, useState } from 'react';
import HomePage from './HomePage.jsx';
import { loadRecords, loadSettings, loadTaxProfile, saveTaxProfile } from './api.js';
import { DEFAULT_PROFILE, receipt, taxDeadlines, taxEstimate } from './taxCalc.js';
import { privacyHidden } from './privacy.js';
import './styles/tax-page.css';

const INCOME = new Set(['tur geliri', 'gelir', 'income', 'tour income', 'bahşiş', 'bahsis', 'tip', 'komisyon', 'commission']);
const EXPENSE = new Set(['tur masrafı', 'tur masrafi', 'masraf', 'gider', 'expense']);
const kind = (r) => String(r?.type || '').trim().toLocaleLowerCase('tr');
const isIncome = (r) => INCOME.has(kind(r));
const isExpense = (r) => EXPENSE.has(kind(r));

const tl = (v, digits = 0) => `₺${Number(v || 0).toLocaleString('tr-TR', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
const pct = (v) => `%${(v * 100).toLocaleString('tr-TR', { maximumFractionDigits: 1 })}`;
const MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

const FIELDS = [
  ['bagkur', 'Bağkur', 'aylık'],
  ['musavir', 'Mali müşavir', 'aylık · kendin yapıyorsan 0'],
  ['kira', 'Ev kirası', 'aylık'],
  ['evPayi', 'Evin işe ayrılan payı', '% · 4 bölümden 1 oda = 25'],
  ['elektrik', 'Elektrik', 'aylık'],
  ['su', 'Su', 'aylık'],
  ['internet', 'İnternet', 'aylık'],
  ['telefon', 'Telefon', 'aylık · işe ait kısım'],
  ['odaAidati', 'Oda aidatı', 'yıllık'],
  ['diger', 'Diğer belgeli gider', 'aylık'],
];

export default function TaxPage() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [rows, setRows] = useState([]);
  const [rates, setRates] = useState({ TRY: 1, USD: 46.3, EUR: 53, GBP: 62.3 });
  const [profile, setProfile] = useState(null);
  const [draft, setDraft] = useState(null);
  const [state, setState] = useState('loading');
  const [saving, setSaving] = useState('');
  const [fee, setFee] = useState('7115');
  const [hidden, setHidden] = useState(privacyHidden());

  useEffect(() => {
    let alive = true;
    Promise.all([loadRecords(), loadSettings().catch(() => null), loadTaxProfile().catch(() => ({}))])
      .then(([records, settings, saved]) => {
        if (!alive) return;
        setRows(records);
        if (settings?.rates) setRates(settings.rates);
        setProfile({ ...DEFAULT_PROFILE, startMonth: `${new Date().getFullYear()}-01`, ...saved });
        setState('ready');
      })
      .catch(() => alive && setState('error'));
    const onPrivacy = () => setHidden(privacyHidden());
    window.addEventListener('muhasebe:privacy-change', onPrivacy);
    return () => { alive = false; window.removeEventListener('muhasebe:privacy-change', onPrivacy); };
  }, []);

  const valueTRY = (r) => {
    const cur = String(r.currency || 'TRY').toUpperCase();
    return Number(r.amount || 0) * (cur === 'TRY' ? 1 : Number(rates[cur]) || 1);
  };
  const est = useMemo(() => (profile ? taxEstimate(rows, { year, profile, valueTRY, isIncome, isExpense, now }) : null), [rows, year, profile, rates]);
  const years = useMemo(() => {
    const set = new Set([now.getFullYear()]);
    rows.forEach((r) => { const y = Number(String(r.date || '').slice(0, 4)); if (y > 2000) set.add(y); });
    return [...set].sort((a, b) => b - a).slice(0, 3);
  }, [rows]);
  const rc = receipt(fee, { stopaj: profile?.stopaj !== false });
  const deadlines = taxDeadlines(now, 4);
  const m = (v, d) => (hidden ? '••••' : tl(v, d));

  const save = async () => {
    const next = { ...profile, ...draft };
    setSaving('Kaydediliyor…');
    setProfile(next);
    try {
      const stored = await saveTaxProfile(next);
      setProfile({ ...next, ...stored });
      setDraft(null);
      setSaving('Kaydedildi ✓');
    } catch {
      setSaving('Kaydedilemedi, tekrar dene');
    }
    setTimeout(() => setSaving(''), 2200);
  };

  if (state !== 'ready' || !est) {
    return (
      <HomePage contentClassName="home-content-area tax-area">
        <div className="tax-page"><div className="tax-card tax-empty">{state === 'error' ? 'Veriler yüklenemedi. Sayfayı yenile.' : 'Hesaplanıyor…'}</div></div>
      </HomePage>
    );
  }

  const refund = est.balance >= 0;
  const segs = [
    { k: 'exp', label: 'Giderler', v: Math.min(est.expenseTotal, est.gross) },
    { k: 'tax', label: 'Gelir vergisi', v: Math.min(est.tax, Math.max(0, est.gross - est.expenseTotal)) },
  ];
  segs.push({ k: 'keep', label: 'Sana kalan', v: Math.max(0, est.gross - segs[0].v - segs[1].v) });
  const maxMonth = Math.max(1, ...est.byMonth);
  const editing = Boolean(draft);
  const p = { ...profile, ...(draft || {}) };

  return (
    <HomePage contentClassName="home-content-area tax-area">
      <div className="tax-page">
        <header className="tax-head">
          <div>
            <span className="tax-eyebrow">Serbest meslek · rehberlik</span>
            <h1>Vergi ve stopaj</h1>
          </div>
          <div className="tax-years" role="tablist" aria-label="Yıl">
            {years.map((y) => <button key={y} type="button" role="tab" aria-selected={y === year} className={y === year ? 'on' : ''} onClick={() => setYear(y)}>{y}</button>)}
          </div>
        </header>

        <section className="tax-card tax-hero" aria-label="Yıllık vergi tahmini">
          <div className="tax-hero-top">
            <div>
              <span className="tax-label">{year} tahmini gelir vergisi</span>
              <strong className="tax-big">{m(est.tax)}</strong>
              <span className="tax-sub">Matrah {m(est.base)} · dilimin {pct(est.marginal)} · efektif {pct(est.effective)}</span>
            </div>
            {profile.stopaj !== false && est.gross > 0 && (
              <div className={`tax-verdict ${refund ? 'good' : 'due'}`}>
                <span>{refund ? 'İade alırsın' : 'Ödeyeceğin'}</span>
                <b>{m(Math.abs(est.balance))}</b>
                <small>Stopaj {m(est.withheld)} − vergi {m(est.tax)}</small>
              </div>
            )}
          </div>
          <div className="tax-split" role="img" aria-label={`Brüt gelir ${tl(est.gross)}: giderler ${tl(segs[0].v)}, vergi ${tl(segs[1].v)}, sana kalan ${tl(segs[2].v)}`}>
            {segs.map((s) => s.v > 0 && <i key={s.k} className={`seg-${s.k}`} style={{ flexGrow: s.v }} title={`${s.label}: ${tl(s.v)}`} />)}
          </div>
          <ul className="tax-legend">
            {segs.map((s) => <li key={s.k}><i className={`seg-${s.k}`} />{s.label}<b>{m(s.v)}</b></li>)}
          </ul>
        </section>

        <section className="tax-stats">
          <div className="tax-card tax-stat"><span>Eline geçen</span><b>{m(est.net)}</b><small>{est.tourCount} tur · bahşiş ve komisyon dahil</small></div>
          <div className="tax-card tax-stat"><span>Beyan edilen brüt</span><b>{m(est.gross)}</b><small>{profile.stopaj !== false ? 'Net ÷ 0,80' : 'Stopajsız'}</small></div>
          <div className="tax-card tax-stat"><span>Yıl sonunda cebinde</span><b className={est.kept >= 0 ? 'pos' : 'neg'}>{m(est.kept)}</b><small>Giderler ve vergi düştükten sonra</small></div>
        </section>

        <div className="tax-grid">
          <section className="tax-card">
            <div className="tax-card-head">
              <h2>Giderler</h2>
              <span className="tax-muted">{est.months} ay · {m(est.expenseTotal)}</span>
              <button type="button" className="tax-btn" onClick={() => setDraft(editing ? null : {})}>{editing ? 'Vazgeç' : 'Düzenle'}</button>
            </div>
            {!editing && (
              <ul className="tax-rows">
                {est.expenses.map((e) => <li key={e.key}><span>{e.label}</span><b>{m(e.amount)}</b></li>)}
                {!est.expenses.length && <li className="tax-muted">Henüz gider yok. "Düzenle" ile ekle.</li>}
              </ul>
            )}
            {editing && (
              <form className="tax-form" onSubmit={(e) => { e.preventDefault(); save(); }}>
                <label className="tax-field wide"><span>Mükellefiyet başlangıcı</span><input type="month" value={p.startMonth || ''} onChange={(e) => setDraft((d) => ({ ...d, startMonth: e.target.value }))} /></label>
                <label className="tax-check wide"><input type="checkbox" checked={p.stopaj !== false} onChange={(e) => setDraft((d) => ({ ...d, stopaj: e.target.checked }))} /><span>Acenta %20 stopajı ücretin üstüne ekleyip kesiyor</span></label>
                {FIELDS.map(([key, label, hint]) => (
                  <label key={key} className="tax-field">
                    <span>{label}</span>
                    <input type="number" inputMode="decimal" min="0" step="any" value={p[key] ?? ''} onChange={(e) => setDraft((d) => ({ ...d, [key]: e.target.value === '' ? 0 : Number(e.target.value) }))} />
                    <small>{hint}</small>
                  </label>
                ))}
                <div className="tax-form-actions wide"><button type="submit" className="tax-btn primary">Kaydet</button></div>
              </form>
            )}
            {saving && <p className="tax-saving" role="status">{saving}</p>}
          </section>

          <section className="tax-card">
            <div className="tax-card-head"><h2>Makbuz hesaplayıcı</h2></div>
            <label className="tax-fee">
              <span>Eline geçmesini istediğin net ücret</span>
              <div><b>₺</b><input type="number" inputMode="decimal" min="0" value={fee} onChange={(e) => setFee(e.target.value)} aria-label="Net ücret" /></div>
            </label>
            <ul className="tax-rows">
              <li><span>Makbuz brüt tutarı</span><b>{tl(rc.gross, 2)}</b></li>
              <li><span>Stopaj (%20, acenta maliyeye yatırır)</span><b>{tl(rc.withheld, 2)}</b></li>
              <li><span>KDV (%20)</span><b>{tl(rc.kdv, 2)}</b></li>
              <li className="total"><span>Acentanın toplam ödeyeceği</span><b>{tl(rc.agencyTotal, 2)}</b></li>
            </ul>
            <p className="tax-note">Acentaya "net {tl(rc.net)}, stopaj ve KDV üstüne" diye teklif et. KDV'yi sen tahsil edip beyan edersin; acenta indirim olarak kullanır.</p>
          </section>

          <section className="tax-card">
            <div className="tax-card-head"><h2>Aylara göre gelir</h2><span className="tax-muted">{year}</span></div>
            <div className="tax-bars" role="img" aria-label="Aylara göre eline geçen gelir">
              {est.byMonth.map((v, i) => (
                <div key={i} className="tax-bar" title={`${MONTHS[i]}: ${tl(v)}`}>
                  <i style={{ height: `${Math.max(v > 0 ? 4 : 0, (v / maxMonth) * 100)}%` }} />
                  <span>{MONTHS[i]}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="tax-card">
            <div className="tax-card-head"><h2>Yaklaşan tarihler</h2></div>
            <ul className="tax-dates">
              {deadlines.map((d, i) => (
                <li key={i}>
                  <time dateTime={d.date.toISOString().slice(0, 10)}><b>{d.date.getDate()}</b><span>{MONTHS[d.date.getMonth()]}</span></time>
                  <div><strong>{d.title}</strong><small>{d.note}</small></div>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <p className="tax-disclaimer">Bu sayfa {year} gelir vergisi tarifesine göre bir tahmindir; tur gelirleri kayıtlardaki net tutarlardan hesaplanır. Genç girişimci istisnası gibi özel durumlar dahil değildir. Kesin hesap için mali müşavirine ya da rehber odana danış.</p>
      </div>
    </HomePage>
  );
}

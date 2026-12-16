import React, { useMemo, useState } from "react";

// "Rehberin defteri" front page for the Muhasebe screen (design preview only).
// Replaces the greeting + KPI strip with a newspaper-style masthead, a season
// chart, ticket stubs for the latest records and the most visited places.
// Every figure comes from the same values the KPI strip uses; clicking a
// figure opens the same detail panel (onOpen), so no feature is lost.

const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const MON3 = ["OCA", "ŞUB", "MAR", "NİS", "MAY", "HAZ", "TEM", "AĞU", "EYL", "EKİ", "KAS", "ARA"];
const pad = (n) => String(n).padStart(2, "0");
const isTour = (r, normalizeType) => normalizeType(r.type) === "Tur Geliri";

function shortMoney(v) {
  const a = Math.abs(v);
  if (a >= 1e6) return `₺${(v / 1e6).toLocaleString("tr-TR", { maximumFractionDigits: 1 })} Mn`;
  if (a >= 1e3) return `₺${Math.round(v / 1e3).toLocaleString("tr-TR")} B`;
  return `₺${Math.round(v).toLocaleString("tr-TR")}`;
}

function SeasonChart({ months, money, currency }) {
  const [hover, setHover] = useState(null);
  const W = 760, H = 210, L = 8, R = 8, T = 30, B = 30;
  const n = months.length;
  const max = Math.max(1, ...months.map((m) => m.income));
  const x = (i) => (n === 1 ? W / 2 : L + (i * (W - L - R)) / (n - 1));
  const y = (v) => T + (1 - v / max) * (H - T - B);
  const best = months.reduce((b, m, i) => (m.income > (months[b]?.income ?? -1) ? i : b), 0);
  const line = months.map((m, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(m.income).toFixed(1)}`).join(" ");
  const area = `${line} L${x(n - 1).toFixed(1)},${H - B} L${x(0).toFixed(1)},${H - B} Z`;
  const pick = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    let i = 0, d = Infinity;
    months.forEach((_, k) => { const dd = Math.abs(x(k) - px); if (dd < d) { d = dd; i = k; } });
    setHover(i);
  };
  const h = hover == null ? null : months[hover];
  return (
    <figure className="lf-chart">
      <figcaption>
        <span className="lf-kicker">Sezonun seyri</span>
        <span className="lf-chart-read" aria-live="polite">
          {h ? <><b>{h.label}</b> · {money(h.income, currency)} · {h.tours} tur</> : <>Aylara göre tur geliri — üzerine gel</>}
        </span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Aylara göre tur geliri"
        onMouseMove={pick} onMouseLeave={() => setHover(null)}
        onTouchStart={(e) => pick(e.touches[0] ? { currentTarget: e.currentTarget, clientX: e.touches[0].clientX } : e)}>
        {[0.5, 1].map((f) => <line key={f} className="lf-grid" x1={L} x2={W - R} y1={y(max * f)} y2={y(max * f)} />)}
        <line className="lf-base" x1={L} x2={W - R} y1={H - B} y2={H - B} />
        <path className="lf-area" d={area} />
        <path className="lf-line" d={line} />
        {months.map((m, i) => (
          <text key={m.key} className={`lf-month${i === hover ? " is-on" : ""}`} x={x(i)} y={H - 9} textAnchor={i === 0 && n > 1 ? "start" : i === n - 1 && n > 1 ? "end" : "middle"}>{MON3[m.month]}</text>
        ))}
        {n > 1 && months[best].income > 0 && (
          <g className="lf-note">
            <circle cx={x(best)} cy={y(months[best].income)} r="4.5" />
            <text x={x(best)} y={y(months[best].income) - 12} textAnchor={best > n * 0.7 ? "end" : best < n * 0.2 ? "start" : "middle"}>
              {MONTHS[months[best].month]} — sezonun zirvesi
            </text>
          </g>
        )}
        {h && (
          <g className="lf-cross">
            <line x1={x(hover)} x2={x(hover)} y1={T - 8} y2={H - B} />
            <circle cx={x(hover)} cy={y(h.income)} r="5" />
          </g>
        )}
      </svg>
    </figure>
  );
}

export default function LedgerFront({ values, onOpen, rows, convert, currency, money, tourCount, normalizeType, onCommand }) {
  const [income, cash, pending, expense] = values;
  const now = new Date();
  const data = useMemo(() => {
    const tours = rows.filter((r) => isTour(r, normalizeType));
    const byMonth = new Map();
    tours.forEach((r) => {
      const k = String(r.date || "").slice(0, 7);
      if (!k) return;
      const m = byMonth.get(k) || { key: k, income: 0, tours: 0 };
      m.income += convert(r); m.tours += 1;
      byMonth.set(k, m);
    });
    const thisKeyCap = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
    const keys = [...byMonth.keys()].filter((k) => k <= thisKeyCap).sort();
    const months = [];
    if (keys.length) {
      let [yy, mm] = keys[0].split("-").map(Number);
      const last = keys[keys.length - 1];
      for (let guard = 0; guard < 36; guard++) {
        const k = `${yy}-${pad(mm)}`;
        const m = byMonth.get(k) || { key: k, income: 0, tours: 0 };
        months.push({ ...m, month: mm - 1, label: `${MONTHS[mm - 1]} ${yy}` });
        if (k === last) break;
        mm += 1; if (mm > 12) { mm = 1; yy += 1; }
      }
    }
    const thisKey = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
    const thisMonth = byMonth.get(thisKey)?.income || 0;
    const places = new Map();
    tours.forEach((r) => {
      const name = String(r.tour || "").trim();
      if (!name) return;
      const p = places.get(name) || { name, count: 0, value: 0 };
      p.count += 1; p.value += convert(r);
      places.set(name, p);
    });
    const topPlaces = [...places.values()].sort((a, b) => b.count - a.count || b.value - a.value).slice(0, 6);
    const todayKey = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const tickets = rows.filter((r) => String(r.date) <= todayKey).sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.id).localeCompare(String(a.id))).slice(0, 6);
    const first = rows.reduce((m, r) => (r.date && (!m || r.date < m) ? r.date : m), "");
    const dayNo = first ? Math.max(1, Math.round((now - new Date(`${first}T12:00:00`)) / 864e5) + 1) : 1;
    const pendingCount = rows.filter((r) => r.status === "Ödenmedi").length;
    return { months, thisMonth, topPlaces, tickets, dayNo, pendingCount };
  }, [rows, convert, normalizeType]); // eslint-disable-line react-hooks/exhaustive-deps

  const avg = tourCount ? income.value / tourCount : 0;
  const placeMax = Math.max(1, ...data.topPlaces.map((p) => p.count));
  const dateLine = now.toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric", weekday: "long" });

  return (
    <section className="lf" aria-label="Sezon defteri">
      <header className="lf-masthead">
        <span>Sezon defteri</span>
        <strong>Rehberlik Muhasebe</strong>
        <span>{dateLine} · <em>Sayfa {data.dayNo}</em></span>
      </header>

      <div className="lf-front">
        <button type="button" className="lf-lead" onClick={() => onOpen(income)} aria-label={`${income.label}: ${money(income.value, currency)}. Detayları aç`}>
          <span className="lf-kicker">Tur geliri · bu sezon</span>
          <span className="lf-headline">{money(income.value, currency)}</span>
          <span className="lf-deck">
            <b>{tourCount}</b> tur, tur başına ortalama <b>{money(Math.round(avg), currency)}</b>.
            {" "}Bu ay şimdiye kadar <b>{money(data.thisMonth, currency)}</b> yazıldı.
          </span>
        </button>
        <div className="lf-columns">
          {[
            [cash, "Ev kasa", "güncel kurla, tüm dövizler"],
            [pending, "Bekleyen", `${data.pendingCount} kayıt tahsil edilmedi`],
            [expense, "Masraflar", "iade alınacak tutar"],
          ].map(([item, title, note]) => (
            <button type="button" key={title} className={`lf-col lf-${item.tone}`} onClick={() => onOpen(item)} aria-label={`${title}: ${money(item.value, currency)}. Detayları aç`}>
              <span className="lf-kicker">{title}</span>
              <span className="lf-figure">{money(item.value, currency)}</span>
              <span className="lf-note-line">{note}</span>
            </button>
          ))}
        </div>
      </div>

      {data.months.length > 0 && <SeasonChart months={data.months} money={money} currency={currency} />}

      <div className="lf-lower">
        <section className="lf-tickets" aria-label="Son kayıtlar">
          <h3 className="lf-section">Son biletler</h3>
          <ol>
            {data.tickets.map((r) => {
              const d = new Date(`${r.date}T12:00:00`);
              const paid = r.status === "Ödendi";
              const type = normalizeType(r.type);
              return (
                <li key={r.id || `${r.date}-${r.tour}-${r.amount}`} className={`lf-ticket${paid ? " is-paid" : " is-open"}${type === "Tur Masrafı" ? " is-cost" : ""}`}>
                  <span className="lf-stub"><b>{pad(d.getDate())}</b>{MON3[d.getMonth()]}</span>
                  <span className="lf-body">
                    <strong>{r.tour || r.agency || type}</strong>
                    <small>{[type, r.tour ? r.agency : ""].filter(Boolean).join(" · ")}</small>
                  </span>
                  <span className="lf-amount">{money(r.amount, r.currency)}</span>
                  <span className="lf-stamp" aria-label={paid ? "Ödendi" : "Bekliyor"}>{paid ? (type === "Tur Masrafı" ? "Ödendi" : "Tahsil edildi") : "Bekliyor"}</span>
                </li>
              );
            })}
          </ol>
        </section>
        <section className="lf-places" aria-label="Bu sezon gidilen yerler">
          <h3 className="lf-section">Bu sezon gidilenler</h3>
          <ol>
            {data.topPlaces.map((p, i) => (
              <li key={p.name}>
                <span className="lf-rank">{pad(i + 1)}</span>
                <span className="lf-place">
                  <strong>{p.name}</strong>
                  <i aria-hidden="true"><b style={{ width: `${(p.count / placeMax) * 100}%` }} /></i>
                </span>
                <span className="lf-place-fig"><b>{p.count} tur</b><small>{currency === "TRY" ? shortMoney(p.value) : money(Math.round(p.value), currency)}</small></span>
              </li>
            ))}
            {!data.topPlaces.length && <li className="lf-empty">Henüz tur kaydı yok.</li>}
          </ol>
          <button type="button" className="lf-cmd" onClick={onCommand}>Hızlı komut <kbd>Ctrl K</kbd></button>
        </section>
      </div>
    </section>
  );
}

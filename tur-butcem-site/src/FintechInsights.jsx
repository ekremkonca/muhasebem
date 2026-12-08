// Fintech-style analytics block for the accounting dashboard.
// Presentational only: it reads the rows it is given and never changes data.
// Clicking a chart element opens the dashboard's existing detail list.
import React, { useMemo, useState } from "react";

// Validated categorical order (dataviz validator, light + dark): identity follows
// the income type, never its rank.
const CATEGORY_COLORS = {
  "Tur Geliri": "var(--abc-1)",
  "Bahşiş": "var(--abc-2)",
  "Komisyon": "var(--abc-3)",
};
const OTHER_COLOR = "var(--abc-4)";
const WEEKDAYS = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
const WEEKDAYS_LONG = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];
const RANGES = [["season", "Tüm sezon"], ["90", "Son 90 gün"], ["30", "Son 30 gün"]];

const compact = (n) => new Intl.NumberFormat("tr-TR", { notation: "compact", maximumFractionDigits: 1 }).format(n);
const pct = (part, whole) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const parseDay = (s) => { const [y, m, d] = String(s || "").split("-").map(Number); return y && m && d ? new Date(y, m - 1, d) : null; };
const dayLabel = (s) => parseDay(s)?.toLocaleDateString("tr-TR", { day: "numeric", month: "long", weekday: "long" }) || s;

/* ---------------- Sparkline (used inside KPI cards) ---------------- */
export function Sparkline({ values, label }) {
  if (!values || values.length < 2 || values.every((v) => !v)) return null;
  const w = 92, h = 34, p = 3;
  const max = Math.max(...values), min = Math.min(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => [p + (i * (w - p * 2)) / (values.length - 1), h - p - ((v - min) / span) * (h - p * 2)]);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const last = pts[pts.length - 1];
  return (
    <svg className="ab-spark" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label}>
      <path className="ab-spark-area" d={`${line} L${last[0]},${h} L${pts[0][0]},${h} Z`} />
      <path className="ab-spark-line" d={line} pathLength="1" />
      <circle className="ab-spark-dot" cx={last[0]} cy={last[1]} r="3" />
    </svg>
  );
}

/* ---------------- Shared tooltip ---------------- */
function Tip({ tip }) {
  if (!tip) return null;
  return (
    <div className="ab-viz-tip" style={{ left: tip.x, top: tip.y }} role="status">
      <b>{tip.title}</b>
      {tip.lines.map((line) => <span key={line}>{line}</span>)}
    </div>
  );
}
const tipAt = (event, card, title, lines) => {
  const box = card.getBoundingClientRect();
  return { x: Math.min(Math.max(event.clientX - box.left, 90), box.width - 90), y: event.clientY - box.top - 12, title, lines };
};

/* ---------------- 1. Income mix donut ---------------- */
function IncomeMix({ rows, value, money, currency, normalizeType, onDetail, toItem }) {
  const [hover, setHover] = useState(null);
  const groups = useMemo(() => {
    const map = new Map();
    rows.forEach((r) => {
      const type = normalizeType(r.type);
      const key = CATEGORY_COLORS[type] ? type : "Diğer";
      const g = map.get(key) || { key, total: 0, rows: [] };
      g.total += value(r); g.rows.push(r);
      map.set(key, g);
    });
    const order = [...Object.keys(CATEGORY_COLORS), "Diğer"];
    return order.map((k) => map.get(k)).filter((g) => g && g.total > 0);
  }, [rows, value, normalizeType]);
  const total = groups.reduce((s, g) => s + g.total, 0);
  const r = 62, C = 2 * Math.PI * r, gap = groups.length > 1 ? 2 : 0;
  let offset = 0;
  const active = groups.find((g) => g.key === hover);
  const open = (g) => onDetail({ label: `Gelir dağılımı · ${g.key}`, value: g.total, items: g.rows.map(toItem) });

  return (
    <article className="ab-card ab-viz ab-viz-mix" aria-label="Gelir dağılımı">
      <div className="ab-viz-head"><div><span className="ab-card-label">Gelir dağılımı</span><small>Tahsil edilen gelirin türlere göre payı</small></div></div>
      {total > 0 ? (
        <div className="ab-mix-body">
          <svg className="ab-donut" viewBox="0 0 160 160" role="img" aria-label={groups.map((g) => `${g.key} %${pct(g.total, total)}`).join(", ")}>
            <circle cx="80" cy="80" r={r} className="ab-donut-track" />
            {groups.map((g) => {
              const len = (g.total / total) * C;
              const seg = (
                <circle
                  key={g.key} cx="80" cy="80" r={r}
                  className={`ab-donut-seg${hover && hover !== g.key ? " dim" : ""}`}
                  style={{ stroke: CATEGORY_COLORS[g.key] || OTHER_COLOR }}
                  strokeDasharray={`${Math.max(0.01, len - gap)} ${C}`}
                  strokeDashoffset={-offset}
                  onMouseEnter={() => setHover(g.key)} onMouseLeave={() => setHover(null)}
                  onClick={() => open(g)}
                />
              );
              offset += len;
              return seg;
            })}
            <text x="80" y="74" textAnchor="middle" className="ab-donut-k">{active ? active.key : "Toplam"}</text>
            <text x="80" y="94" textAnchor="middle" className="ab-donut-v">{compact(active ? active.total : total)}</text>
            <text x="80" y="110" textAnchor="middle" className="ab-donut-k">{active ? `%${pct(active.total, total)}` : currency}</text>
          </svg>
          <ul className="ab-legend-list">
            {groups.map((g) => (
              <li key={g.key}>
                <button type="button" className={hover === g.key ? "on" : ""} onMouseEnter={() => setHover(g.key)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(g.key)} onBlur={() => setHover(null)} onClick={() => open(g)}>
                  <i style={{ background: CATEGORY_COLORS[g.key] || OTHER_COLOR }} aria-hidden="true" />
                  <span>{g.key}<small>{money(g.total, currency)} · {g.rows.length} kayıt</small></span>
                  <b>%{pct(g.total, total)}</b>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : <p className="ab-empty">Bu aralıkta tahsil edilmiş gelir yok.</p>}
    </article>
  );
}

/* ---------------- 2. Top agencies ---------------- */
function TopAgencies({ rows, value, money, currency, onDetail, toItem }) {
  const [tip, setTip] = useState(null);
  const list = useMemo(() => {
    const map = new Map();
    rows.forEach((r) => {
      const key = (r.agency || "").trim() || "Acentesiz";
      const g = map.get(key) || { key, total: 0, rows: [] };
      g.total += value(r); g.rows.push(r);
      map.set(key, g);
    });
    const sorted = [...map.values()].filter((g) => g.total > 0).sort((a, b) => b.total - a.total);
    if (sorted.length <= 6) return sorted;
    const rest = sorted.slice(5);
    return [...sorted.slice(0, 5), { key: `Diğer (${rest.length})`, total: rest.reduce((s, g) => s + g.total, 0), rows: rest.flatMap((g) => g.rows), other: true }];
  }, [rows, value]);
  const total = list.reduce((s, g) => s + g.total, 0);
  const max = Math.max(1, ...list.map((g) => g.total));

  return (
    <article className="ab-card ab-viz ab-viz-agencies" aria-label="En çok kazandıran acenteler" onMouseLeave={() => setTip(null)}>
      <div className="ab-viz-head"><div><span className="ab-card-label">Acente sıralaması</span><small>Tahsil edilen gelire göre</small></div><span className="ab-viz-chip">{list.filter((g) => !g.other).length} acente</span></div>
      {list.length ? (
        <ol className="ab-bars">
          {list.map((g, i) => (
            <li key={g.key}>
              <button
                type="button" className={g.other ? "other" : ""}
                onPointerMove={(e) => e.pointerType === "mouse" && setTip(tipAt(e, e.currentTarget.closest(".ab-viz"), g.key, [money(g.total, currency), `${g.rows.length} kayıt · payı %${pct(g.total, total)}`]))}
                onClick={() => onDetail({ label: `Acente · ${g.key}`, value: g.total, items: g.rows.map(toItem) })}
                aria-label={`${g.key}: ${money(g.total, currency)}, ${g.rows.length} kayıt. Kayıtları aç`}
              >
                <span className="ab-bar-rank">{g.other ? "…" : i + 1}</span>
                <span className="ab-bar-name">{g.key}</span>
                <span className="ab-bar-val">{money(g.total, currency)}</span>
                <span className="ab-bar-track" aria-hidden="true"><i style={{ width: `${Math.max(2, (g.total / max) * 100)}%` }} /></span>
              </button>
            </li>
          ))}
        </ol>
      ) : <p className="ab-empty">Bu aralıkta acente geliri yok.</p>}
      <Tip tip={tip} />
    </article>
  );
}

/* ---------------- 3. Collection performance ---------------- */
function Collection({ incomeRows, value, money, currency, normalizeType, onDetail, toItem }) {
  const paid = incomeRows.filter((r) => r.status === "Ödendi");
  const open = incomeRows.filter((r) => r.status !== "Ödendi");
  const paidSum = paid.reduce((s, r) => s + value(r), 0);
  const openSum = open.reduce((s, r) => s + value(r), 0);
  const rate = pct(paidSum, paidSum + openSum);
  const tours = paid.filter((r) => normalizeType(r.type) === "Tur Geliri");
  const avgTour = tours.length ? tours.reduce((s, r) => s + value(r), 0) / tours.length : 0;
  const best = tours.reduce((b, r) => (value(r) > (b ? value(b) : -1) ? r : b), null);
  // Semi-circle gauge: 180° arc, length 1 via pathLength.
  return (
    <article className="ab-card ab-viz ab-viz-gauge" aria-label={`Tahsilat oranı yüzde ${rate}`}>
      <div className="ab-viz-head"><div><span className="ab-card-label">Tahsilat performansı</span><small>Gelirin ne kadarı tahsil edildi</small></div></div>
      <div className="ab-gauge-wrap">
        <svg className="ab-gauge" viewBox="0 0 200 112" aria-hidden="true">
          <path className="ab-gauge-track" d="M16,100 A84,84 0 0 1 184,100" pathLength="1" />
          <path className="ab-gauge-fill" d="M16,100 A84,84 0 0 1 184,100" pathLength="1" style={{ strokeDasharray: `${rate / 100} 1` }} />
        </svg>
        <div className="ab-gauge-center"><strong>%{rate}</strong><small>tahsil edildi</small></div>
      </div>
      <div className="ab-stats">
        <div><span>Tahsil edilen</span><b>{money(paidSum, currency)}</b></div>
        <button type="button" onClick={() => onDetail({ label: "Bekleyen gelirler", value: openSum, items: open.map(toItem) })}><span>Bekleyen · {open.length}</span><b>{money(openSum, currency)}</b></button>
        <div><span>Ortalama tur</span><b>{money(avgTour, currency)}</b></div>
        {best ? <button type="button" onClick={() => onDetail({ label: "En yüksek tur", value: value(best), items: [toItem(best)] })}><span>En yüksek tur</span><b>{money(value(best), currency)}</b></button> : <div><span>En yüksek tur</span><b>—</b></div>}
      </div>
    </article>
  );
}

/* ---------------- 4. Activity heatmap (26 weeks) ---------------- */
function ActivityHeatmap({ incomeRows, value, money, currency, onDetail, toItem }) {
  const [tip, setTip] = useState(null);
  const data = useMemo(() => {
    const byDay = new Map();
    let latest = new Date();
    incomeRows.forEach((r) => {
      const d = parseDay(r.date);
      if (!d) return;
      const key = isoDay(d);
      const g = byDay.get(key) || { total: 0, rows: [] };
      g.total += value(r); g.rows.push(r);
      byDay.set(key, g);
      if (d > latest && d - new Date() < 120 * 864e5) latest = d;
    });
    const end = new Date(latest); end.setDate(end.getDate() + (6 - ((end.getDay() + 6) % 7))); // Sunday of that week
    const start = new Date(end); start.setDate(start.getDate() - 26 * 7 + 1); // Monday, 26 weeks back
    const cells = [];
    const values = [];
    for (let d = new Date(start), i = 0; d <= end; d.setDate(d.getDate() + 1), i += 1) {
      const key = isoDay(d);
      const g = byDay.get(key);
      cells.push({ key, week: Math.floor(i / 7), day: i % 7, total: g?.total || 0, rows: g?.rows || [] });
      if (g?.total) values.push(g.total);
    }
    values.sort((a, b) => a - b);
    const q = (p) => values[Math.min(values.length - 1, Math.floor(p * values.length))] || 0;
    const cuts = [q(0.25), q(0.5), q(0.75)];
    const level = (v) => (!v ? 0 : v <= cuts[0] ? 1 : v <= cuts[1] ? 2 : v <= cuts[2] ? 3 : 4);
    const months = [];
    cells.forEach((c) => { if (c.day === 0) { const d = parseDay(c.key); if (d.getDate() <= 7) months.push({ week: c.week, label: d.toLocaleDateString("tr-TR", { month: "short" }) }); } });
    const activeDays = cells.filter((c) => c.total).length;
    return { cells: cells.map((c) => ({ ...c, level: level(c.total) })), months, activeDays, sum: values.reduce((s, v) => s + v, 0) };
  }, [incomeRows, value]);
  const cell = 13, gapPx = 3, left = 30, top = 18;
  const width = left + 26 * (cell + gapPx);
  const height = top + 7 * (cell + gapPx);

  return (
    <article className="ab-card ab-viz ab-viz-heat" aria-label="Son 26 haftanın tur aktivitesi" onMouseLeave={() => setTip(null)}>
      <div className="ab-viz-head">
        <div><span className="ab-card-label">Tur aktivitesi</span><small>Son 26 hafta · gün bazında gelir kaydı</small></div>
        <span className="ab-viz-chip">{data.activeDays} aktif gün · {money(data.sum, currency)}</span>
      </div>
      <div className="ab-heat-scroll">
        <svg className="ab-heat" viewBox={`0 0 ${width} ${height}`} style={{ minWidth: `${Math.round(width * 0.9)}px` }} role="img" aria-label={`${data.activeDays} günde gelir kaydı var`}>
          {data.months.map((m) => <text key={`${m.week}-${m.label}`} x={left + m.week * (cell + gapPx)} y={11} className="ab-heat-label">{m.label}</text>)}
          {[0, 2, 4].map((d) => <text key={d} x={0} y={top + d * (cell + gapPx) + 10} className="ab-heat-label">{WEEKDAYS[d]}</text>)}
          {data.cells.map((c) => (
            <rect
              key={c.key} x={left + c.week * (cell + gapPx)} y={top + c.day * (cell + gapPx)} width={cell} height={cell} rx="3"
              className={`ab-heat-cell l${c.level}`}
              onPointerMove={(e) => e.pointerType === "mouse" && setTip(tipAt(e, e.currentTarget.closest(".ab-viz"), dayLabel(c.key), c.total ? [money(c.total, currency), `${c.rows.length} kayıt`] : ["Kayıt yok"]))}
              onClick={() => c.rows.length && onDetail({ label: dayLabel(c.key), value: c.total, items: c.rows.map(toItem) })}
            />
          ))}
        </svg>
      </div>
      <div className="ab-heat-scale" aria-hidden="true"><span>Az</span>{[0, 1, 2, 3, 4].map((l) => <i key={l} className={`ab-heat-cell l${l}`} />)}<span>Çok</span></div>
      <Tip tip={tip} />
    </article>
  );
}

/* ---------------- 5. Income by weekday ---------------- */
function Weekdays({ incomeRows, value, money, currency, onDetail, toItem }) {
  const [tip, setTip] = useState(null);
  const days = useMemo(() => {
    const out = WEEKDAYS.map((label, i) => ({ label, long: WEEKDAYS_LONG[i], total: 0, rows: [] }));
    incomeRows.forEach((r) => { const d = parseDay(r.date); if (!d) return; const g = out[(d.getDay() + 6) % 7]; g.total += value(r); g.rows.push(r); });
    return out;
  }, [incomeRows, value]);
  const max = Math.max(1, ...days.map((d) => d.total));
  const top = days.reduce((b, d) => (d.total > b.total ? d : b), days[0]);
  return (
    <article className="ab-card ab-viz ab-viz-week" aria-label="Haftanın günlerine göre gelir" onMouseLeave={() => setTip(null)}>
      <div className="ab-viz-head"><div><span className="ab-card-label">Haftanın günleri</span><small>{top.total ? <>En güçlü gün: <b>{top.long}</b></> : "Gün bazında gelir"}</small></div></div>
      <div className="ab-cols">
        {days.map((d) => (
          <button
            type="button" key={d.label} className={d === top && d.total ? "top" : ""}
            onPointerMove={(e) => e.pointerType === "mouse" && setTip(tipAt(e, e.currentTarget.closest(".ab-viz"), d.long, [money(d.total, currency), `${d.rows.length} kayıt`]))}
            onClick={() => d.rows.length && onDetail({ label: `${d.long} gelirleri`, value: d.total, items: d.rows.map(toItem) })}
            aria-label={`${d.long}: ${money(d.total, currency)}`}
          >
            <span className="ab-col-track"><i style={{ height: `${Math.max(d.total ? 4 : 0, (d.total / max) * 100)}%` }} /></span>
            <small>{d.label}</small>
          </button>
        ))}
      </div>
      <Tip tip={tip} />
    </article>
  );
}

/* ---------------- Block ---------------- */
export default function FintechInsights({ rows, convert, currency, money, isIncome, normalizeType, onDetail }) {
  const [range, setRange] = useState("season");
  const value = convert;
  const toItem = (r) => ({ title: r.tour || r.agency || normalizeType(r.type), date: r.date, meta: `${normalizeType(r.type)} · ${r.status}${r.agency ? ` · ${r.agency}` : ""}`, value: convert(r) });
  const incomeAll = useMemo(() => rows.filter(isIncome), [rows, isIncome]);
  const incomeRange = useMemo(() => {
    if (range === "season") return incomeAll;
    const from = new Date(); from.setHours(0, 0, 0, 0); from.setDate(from.getDate() - Number(range));
    return incomeAll.filter((r) => { const d = parseDay(r.date); return d && d >= from; });
  }, [incomeAll, range]);
  const paidRange = useMemo(() => incomeRange.filter((r) => r.status === "Ödendi"), [incomeRange]);
  const shared = { value, money, currency, onDetail, toItem };

  return (
    <section className="ab-analytics" aria-label="Analizler">
      <div className="ab-analytics-bar">
        <div><h3>Analizler</h3><small>Grafiklere dokun: ilgili kayıtlar açılır</small></div>
        <div className="ab-seg" role="group" aria-label="Zaman aralığı">
          {RANGES.map(([id, label]) => <button type="button" key={id} className={range === id ? "on" : ""} aria-pressed={range === id} onClick={() => setRange(id)}>{label}</button>)}
        </div>
      </div>
      <div className="ab-analytics-grid">
        <IncomeMix rows={paidRange} normalizeType={normalizeType} {...shared} />
        <TopAgencies rows={paidRange} {...shared} />
        <Collection incomeRows={incomeRange} normalizeType={normalizeType} {...shared} />
        <ActivityHeatmap incomeRows={incomeAll} {...shared} />
        <Weekdays incomeRows={incomeRange} {...shared} />
      </div>
    </section>
  );
}

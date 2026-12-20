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
const RANGES = [["season", "Sezon"], ["90", "90 gün"], ["30", "30 gün"]];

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

/* ---------------- 2. Top agencies ---------------- */
function TopAgencies({ rows, value, money, currency, onDetail, toItem, range, onRange }) {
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
    if (sorted.length <= 5) return sorted;
    const rest = sorted.slice(4);
    return [...sorted.slice(0, 4), { key: `Diğer (${rest.length})`, total: rest.reduce((s, g) => s + g.total, 0), rows: rest.flatMap((g) => g.rows), other: true }];
  }, [rows, value]);
  const total = list.reduce((s, g) => s + g.total, 0);
  const max = Math.max(1, ...list.map((g) => g.total));

  return (
    <article className="ab-card ab-viz ab-viz-agencies" aria-label="En çok kazandıran acenteler" onMouseLeave={() => setTip(null)}>
      <div className="ab-viz-head">
        <div><span className="ab-card-label">Acente sıralaması</span><small>Tahsil edilen gelire göre</small></div>
        <div className="ab-seg ab-seg-mini" role="group" aria-label="Zaman aralığı">
          {RANGES.map(([id, label]) => <button type="button" key={id} className={range === id ? "on" : ""} aria-pressed={range === id} onClick={() => onRange(id)}>{label}</button>)}
        </div>
      </div>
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

/* ---------------- Block ---------------- */
export default function FintechInsights({ rows, convert, currency, money, isIncome, normalizeType, onDetail }) {
  const [range, setRange] = useState("season");
  const value = convert;
  const toItem = (r) => ({ title: r.tour || r.agency || normalizeType(r.type), date: r.date, meta: `${normalizeType(r.type)} · ${r.status}${r.agency ? ` · ${r.agency}` : ""}`, value: convert(r) });
  const paidRange = useMemo(() => {
    const paid = rows.filter((r) => isIncome(r) && r.status === "Ödendi");
    if (range === "season") return paid;
    const from = new Date(); from.setHours(0, 0, 0, 0); from.setDate(from.getDate() - Number(range));
    return paid.filter((r) => { const d = parseDay(r.date); return d && d >= from; });
  }, [rows, isIncome, range]);
  return <TopAgencies rows={paidRange} value={value} money={money} currency={currency} onDetail={onDetail} toItem={toItem} range={range} onRange={setRange} />;
}

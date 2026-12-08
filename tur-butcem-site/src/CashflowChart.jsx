import React, { useEffect, useMemo, useRef, useState } from "react";

// Monotone cubic interpolation (Fritsch–Carlson): smooth like the reference
// design but never overshoots below zero or above the real peaks.
function monotonePath(points) {
  if (!points.length) return "";
  if (points.length === 1) return `M${points[0][0]},${points[0][1]}`;
  const n = points.length;
  const dx = [], dy = [], m = [];
  for (let i = 0; i < n - 1; i++) {
    dx[i] = points[i + 1][0] - points[i][0];
    dy[i] = points[i + 1][1] - points[i][1];
    m[i] = dx[i] ? dy[i] / dx[i] : 0;
  }
  const t = [m[0]];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
  t[n - 1] = m[n - 2];
  for (let i = 0; i < n - 1; i++) {
    if (!m[i]) { t[i] = 0; t[i + 1] = 0; continue; }
    const a = t[i] / m[i], b = t[i + 1] / m[i], s = a * a + b * b;
    if (s > 9) { const k = 3 / Math.sqrt(s); t[i] = k * a * m[i]; t[i + 1] = k * b * m[i]; }
  }
  let d = `M${points[0][0]},${points[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += ` C${points[i][0] + h},${points[i][1] + t[i] * h} ${points[i + 1][0] - h},${points[i + 1][1] - t[i + 1] * h} ${points[i + 1][0]},${points[i + 1][1]}`;
  }
  return d;
}

const niceMax = (value) => {
  if (value <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(value)));
  const f = value / exp;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * exp;
};
const compact = (n) =>
  new Intl.NumberFormat("tr-TR", { notation: "compact", maximumFractionDigits: 1 }).format(n);

/**
 * Presentational chart only: receives already-computed monthly totals.
 * months: [{ key, label, income, expense }]
 */
export default function CashflowChart({ months, currency, money }) {
  const wrapRef = useRef(null);
  const [width, setWidth] = useState(640);
  const [hover, setHover] = useState(null);
  const height = 236;
  const pad = { top: 22, right: 14, bottom: 30, left: 46 };

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(280, Math.round(entry.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const totals = useMemo(() => months.reduce((acc, m) => ({ income: acc.income + m.income, expense: acc.expense + m.expense }), { income: 0, expense: 0 }), [months]);
  const max = niceMax(Math.max(1, ...months.map((m) => Math.max(m.income, m.expense))));
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const step = months.length > 1 ? innerW / (months.length - 1) : 0;
  const x = (i) => pad.left + (months.length > 1 ? i * step : innerW / 2);
  const y = (v) => pad.top + innerH - (Math.max(0, v) / max) * innerH;
  const incomePts = months.map((m, i) => [x(i), y(m.income)]);
  const expensePts = months.map((m, i) => [x(i), y(m.expense)]);
  const incomePath = monotonePath(incomePts);
  const expensePath = monotonePath(expensePts);
  const base = pad.top + innerH;
  const area = (path, pts) => pts.length ? `${path} L${pts[pts.length - 1][0]},${base} L${pts[0][0]},${base} Z` : "";
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);

  const onMove = (event) => {
    if (!months.length) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const px = ((event.clientX - rect.left) / rect.width) * width;
    const index = months.length > 1 ? Math.round((px - pad.left) / step) : 0;
    setHover(Math.max(0, Math.min(months.length - 1, index)));
  };
  const active = hover ?? (months.length ? months.length - 1 : null);
  const activeMonth = active != null ? months[active] : null;
  const tipX = active != null ? Math.min(Math.max(x(active), pad.left + 70), width - pad.right - 70) : 0;

  return (
    <article className="ab-card ab-cashflow" aria-label="Aylık nakit akışı">
      <div className="ab-card-head">
        <div>
          <span className="ab-card-label">Nakit akışı</span>
          <strong className="ab-card-value">{money(totals.income - totals.expense, currency)}</strong>
          <small className="ab-card-sub">Tahsil edilen gelir − ödenen masraf</small>
        </div>
        <div className="ab-legend" aria-hidden="true">
          <span className="ab-legend-income">Gelir</span>
          <span className="ab-legend-expense">Masraf</span>
        </div>
      </div>
      <div className="ab-chart-wrap" ref={wrapRef}>
        {months.length ? (
          <svg
            className="ab-chart"
            width={width}
            height={height}
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label={`Aylık gelir ve masraf grafiği. Toplam gelir ${money(totals.income, currency)}, toplam masraf ${money(totals.expense, currency)}.`}
            onMouseMove={onMove}
            onMouseLeave={() => setHover(null)}
          >
            <defs>
              <linearGradient id="abIncomeFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--ab-blue)" stopOpacity=".26" />
                <stop offset="100%" stopColor="var(--ab-blue)" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="abExpenseFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--ab-orange)" stopOpacity=".22" />
                <stop offset="100%" stopColor="var(--ab-orange)" stopOpacity="0" />
              </linearGradient>
            </defs>
            {ticks.map((value) => (
              <g key={value} className="ab-chart-grid">
                <line x1={pad.left} x2={width - pad.right} y1={y(value)} y2={y(value)} />
                <text className="ab-chart-axis ab-chart-axis-y" x={pad.left - 10} y={y(value) + 4} textAnchor="end">{compact(value)}</text>
              </g>
            ))}
            {months.map((m, i) => (
              <g key={m.key}>
                <line className="ab-chart-vgrid" x1={x(i)} x2={x(i)} y1={pad.top} y2={base} />
                <text className="ab-chart-axis" x={x(i)} y={height - 8} textAnchor="middle">{m.label}</text>
              </g>
            ))}
            <path className="ab-area" d={area(expensePath, expensePts)} fill="url(#abExpenseFill)" />
            <path className="ab-area" d={area(incomePath, incomePts)} fill="url(#abIncomeFill)" />
            <path className="ab-line-expense" d={expensePath} pathLength="1" />
            <path className="ab-line-income" d={incomePath} pathLength="1" />
            {activeMonth && (
              <g className="ab-chart-focus">
                <line x1={x(active)} x2={x(active)} y1={pad.top} y2={base} />
                <circle className="ab-dot-expense" cx={x(active)} cy={y(activeMonth.expense)} r="4.5" />
                <circle className="ab-dot-income" cx={x(active)} cy={y(activeMonth.income)} r="6.5" />
              </g>
            )}
          </svg>
        ) : (
          <p className="ab-empty">Grafik için henüz ödenmiş kayıt yok.</p>
        )}
        {activeMonth && (
          <div className="ab-chart-tip" style={{ left: `${tipX}px` }} aria-live="polite">
            <b>{activeMonth.label}</b>
            <span className="ab-tip-income">{money(activeMonth.income, currency)}</span>
            <span className="ab-tip-expense">{money(activeMonth.expense, currency)}</span>
          </div>
        )}
      </div>
    </article>
  );
}

// Interactive charts for the Varlıklar page. Presentational only.
import React, { useEffect, useId, useMemo, useRef, useState } from "react";

const compact = (n) => new Intl.NumberFormat("tr-TR", { notation: "compact", maximumFractionDigits: 2 }).format(n);
const shortDate = (iso) => {
  const [y, m, d] = String(iso || "").slice(0, 10).split("-").map(Number);
  return y ? new Date(y, m - 1, d).toLocaleDateString("tr-TR", { day: "numeric", month: "short" }) : "";
};
const longDate = (iso) => {
  const [y, m, d] = String(iso || "").slice(0, 10).split("-").map(Number);
  return y ? new Date(y, m - 1, d).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric", weekday: "short" }) : "";
};

function useWidth(fallback = 640) {
  const ref = useRef(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(260, Math.round(entry.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

/**
 * points: [{ date: "YYYY-MM-DD", value }]
 * splitIndex: points after this index are drawn dashed (projection), optional.
 */
export function InteractiveLine({ points, format, formatAxis = compact, splitIndex = null, tone = "var(--ab-accent)", ariaLabel, height = 220, deltaLabel = "Başlangıca göre" }) {
  const gid = useId().replace(/:/g, "");
  const [wrapRef, width] = useWidth();
  const [hover, setHover] = useState(null);
  const pad = { top: 16, right: 12, bottom: 26, left: 58 };
  const values = points.map((p) => p.value);
  const rawMin = Math.min(...values), rawMax = Math.max(...values);
  const spread = rawMax - rawMin || Math.abs(rawMax) * 0.01 || 1;
  const min = rawMin - spread * 0.12, max = rawMax + spread * 0.12;
  const innerW = width - pad.left - pad.right, innerH = height - pad.top - pad.bottom;
  const x = (i) => pad.left + (points.length > 1 ? (i / (points.length - 1)) * innerW : innerW / 2);
  const y = (v) => pad.top + innerH - ((v - min) / (max - min)) * innerH;
  const coords = points.map((p, i) => [x(i), y(p.value)]);
  const path = (list) => list.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)},${py.toFixed(1)}`).join(" ");
  const split = splitIndex == null ? points.length - 1 : Math.max(0, Math.min(points.length - 1, splitIndex));
  const solid = coords.slice(0, split + 1);
  const dashed = coords.slice(split);
  const base = pad.top + innerH;
  const area = solid.length > 1 ? `${path(solid)} L${solid[solid.length - 1][0]},${base} L${solid[0][0]},${base} Z` : "";
  const ticks = [0, 1 / 3, 2 / 3, 1].map((f) => min + (max - min) * f);
  const labelEvery = Math.max(1, Math.ceil(points.length / Math.max(2, Math.floor(innerW / 70))));

  const onMove = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = ((event.clientX - rect.left) / rect.width) * width;
    const i = points.length > 1 ? Math.round(((px - pad.left) / innerW) * (points.length - 1)) : 0;
    setHover(Math.max(0, Math.min(points.length - 1, i)));
  };
  const active = hover ?? split;
  const point = points[active];
  const delta = point ? point.value - points[0].value : 0;
  const tipX = point ? Math.min(Math.max(x(active), pad.left + 80), width - pad.right - 80) : 0;

  if (points.length < 2) return null;
  return (
    <div className="ab-line-chart" ref={wrapRef}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={ariaLabel} onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
        <defs>
          <linearGradient id={`g${gid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={tone} stopOpacity=".28" />
            <stop offset="100%" stopColor={tone} stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t} className="ab-lc-grid">
            <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} />
            <text x={pad.left - 8} y={y(t) + 4} textAnchor="end">{formatAxis(t)}</text>
          </g>
        ))}
        {points.map((p, i) => (i % labelEvery === 0 || i === points.length - 1) && (
          <text key={p.date} className="ab-lc-x" x={x(i)} y={height - 6} textAnchor={i === 0 ? "start" : i === points.length - 1 ? "end" : "middle"}>{shortDate(p.date)}</text>
        ))}
        {area && <path d={area} fill={`url(#g${gid})`} className="ab-lc-area" />}
        <path d={path(solid)} className="ab-lc-line" style={{ stroke: tone }} pathLength="1" />
        {dashed.length > 1 && <path d={path(dashed)} className="ab-lc-proj" style={{ stroke: tone }} />}
        {splitIndex != null && <circle cx={coords[split][0]} cy={coords[split][1]} r="5.5" className="ab-lc-today" style={{ fill: tone }} />}
        {point && (
          <g className="ab-lc-focus">
            <line x1={x(active)} x2={x(active)} y1={pad.top} y2={base} />
            <circle cx={x(active)} cy={y(point.value)} r="5" style={{ fill: tone }} />
          </g>
        )}
      </svg>
      {point && (
        <div className="ab-lc-tip" style={{ left: `${tipX}px` }}>
          <b>{longDate(point.date)}{splitIndex != null && active > split ? " · tahmini" : ""}</b>
          <strong>{format(point.value)}</strong>
          {active > 0 && <span className={delta >= 0 ? "up" : "down"}>{deltaLabel}: {delta >= 0 ? "+" : ""}{format(delta)}</span>}
        </div>
      )}
    </div>
  );
}

/** parts: [{ key, label, value, color, note }] */
export function AllocationDonut({ parts, format, centerLabel = "Toplam" }) {
  const [hover, setHover] = useState(null);
  const total = parts.reduce((s, p) => s + Math.max(0, p.value), 0);
  const r = 58, C = 2 * Math.PI * r;
  const segments = useMemo(() => {
    let offset = 0;
    return parts.map((p) => {
      const len = total ? (Math.max(0, p.value) / total) * C : 0;
      const seg = { ...p, len, offset };
      offset += len;
      return seg;
    });
  }, [parts, total, C]);
  const active = segments.find((s) => s.key === hover);
  const lead = active || (total ? segments.reduce((a, b) => (b.value > a.value ? b : a), segments[0]) : null);
  return (
    <div className="ab-alloc">
      <svg viewBox="0 0 150 150" className="ab-alloc-ring" role="img" aria-label={parts.map((p) => `${p.label} %${total ? Math.round((p.value / total) * 100) : 0}`).join(", ")}>
        <circle cx="75" cy="75" r={r} className="ab-alloc-track" />
        {segments.map((s) => s.len > 0 && (
          <circle
            key={s.key} cx="75" cy="75" r={r} className={`ab-alloc-seg${hover && hover !== s.key ? " dim" : ""}`}
            style={{ stroke: s.color }} strokeDasharray={`${Math.max(0.01, s.len - (segments.length > 1 ? 3 : 0))} ${C}`} strokeDashoffset={-s.offset}
            onMouseEnter={() => setHover(s.key)} onMouseLeave={() => setHover(null)}
          />
        ))}
        <text x="75" y="68" textAnchor="middle" className="ab-alloc-k">{lead ? lead.label : centerLabel}</text>
        <text x="75" y="90" textAnchor="middle" className="ab-alloc-v">{lead ? `%${Math.round((lead.value / total) * 100)}` : "—"}</text>
      </svg>
      <ul className="ab-alloc-legend">
        {segments.map((s) => (
          <li key={s.key} className={hover === s.key ? "on" : ""} onMouseEnter={() => setHover(s.key)} onMouseLeave={() => setHover(null)}>
            <i style={{ background: s.color }} aria-hidden="true" />
            <span>{s.label}<small>{s.note}</small></span>
            <b>{format(s.value)}<small>%{total ? Math.round((s.value / total) * 100) : 0}</small></b>
          </li>
        ))}
      </ul>
    </div>
  );
}

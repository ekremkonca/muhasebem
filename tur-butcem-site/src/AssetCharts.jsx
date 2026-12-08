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

// Axis labels: every Nth one plus the last; a regular label too close to the last is dropped.
const showLabel = (i, n, every) => i === n - 1 || (i % every === 0 && (every === 1 || n - 1 - i >= Math.ceil(every * 0.75)));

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
  const active = hover;
  const point = active == null ? null : points[active];
  const delta = point ? point.value - points[0].value : 0;
  const tipX = point ? x(active) : 0;
  const tipSide = tipX > width / 2 ? "l" : "r";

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
        {points.map((p, i) => showLabel(i, points.length, labelEvery) && (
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
        <div className={`ab-lc-tip ${tipSide}`} style={{ left: `${tipX}px` }}>
          <b>{longDate(point.date)}{splitIndex != null && active > split ? " · tahmini" : ""}</b>
          <strong>{format(point.value)}</strong>
          {active > 0 && <span className={delta >= 0 ? "up" : "down"}>{deltaLabel}: {delta >= 0 ? "+" : ""}{format(delta)}</span>}
        </div>
      )}
    </div>
  );
}

/** parts: [{ key, label, value, color, note }] */
export function AllocationDonut({ parts, format, centerLabel = "Toplam", focusKey = null }) {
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
  const lead = active || (total ? (segments.find((s) => s.key === focusKey && s.value > 0) || segments.reduce((a, b) => (b.value > a.value ? b : a), segments[0])) : null);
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

const sideOf = (px, width) => (px > width / 2 ? "l" : "r");

/**
 * Candlestick chart. candles: [{ key, date, title, open, high, low, close }]
 * Hover a candle (or its column) for OHLC details.
 */
export function CandleChart({ candles, format, formatAxis = compact, ariaLabel, height = 230, empty = "Veri bekleniyor." }) {
  const [wrapRef, width] = useWidth(520);
  const [hover, setHover] = useState(null);
  if (!candles.length) return <div className="ab-viz-empty" ref={wrapRef}>{empty}</div>;
  const pad = { top: 14, right: 10, bottom: 26, left: 60 };
  const lows = candles.map((c) => c.low), highs = candles.map((c) => c.high);
  const rawMin = Math.min(...lows), rawMax = Math.max(...highs);
  const spread = rawMax - rawMin || Math.abs(rawMax) * 0.002 || 1;
  const min = rawMin - spread * 0.1, max = rawMax + spread * 0.1;
  const innerW = width - pad.left - pad.right, innerH = height - pad.top - pad.bottom;
  const slot = innerW / candles.length;
  const bodyW = Math.max(3, Math.min(22, slot * 0.6));
  const cx = (i) => pad.left + slot * (i + 0.5);
  const y = (v) => pad.top + innerH - ((v - min) / (max - min)) * innerH;
  const ticks = [0, 1 / 3, 2 / 3, 1].map((f) => min + (max - min) * f);
  const labelEvery = Math.max(1, Math.ceil(candles.length / Math.max(2, Math.floor(innerW / 64))));
  const c = hover == null ? null : candles[hover];
  const change = c && c.open ? (c.close / c.open - 1) * 100 : 0;
  const pctText = (v) => `${v >= 0 ? "+" : ""}${new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(v)}%`;
  return (
    <div className="ab-line-chart ab-candles" ref={wrapRef}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={ariaLabel} onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t} className="ab-lc-grid">
            <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} />
            <text x={pad.left - 8} y={y(t) + 4} textAnchor="end">{formatAxis(t)}</text>
          </g>
        ))}
        {candles.map((k, i) => showLabel(i, candles.length, labelEvery) && (
          <text key={`x${k.key}`} className="ab-lc-x" x={cx(i)} y={height - 6} textAnchor="middle">{shortDate(k.date)}</text>
        ))}
        {candles.map((k, i) => {
          const up = k.close >= k.open;
          const top = y(Math.max(k.open, k.close)), bottom = y(Math.min(k.open, k.close));
          return (
            <g key={k.key} className={`ab-candle ${up ? "up" : "down"}${hover === i ? " on" : ""}${hover != null && hover !== i ? " dim" : ""}`}>
              <rect className="ab-candle-hit" x={cx(i) - slot / 2} y={pad.top} width={slot} height={innerH} onMouseEnter={() => setHover(i)} />
              <line x1={cx(i)} x2={cx(i)} y1={y(k.high)} y2={y(k.low)} />
              <rect x={cx(i) - bodyW / 2} y={top} width={bodyW} height={Math.max(1.5, bottom - top)} rx="2" />
            </g>
          );
        })}
      </svg>
      {c && (
        <div className={`ab-lc-tip ${sideOf(cx(hover), width)}`} style={{ left: `${cx(hover)}px` }}>
          <b>{c.title}</b>
          <strong>{format(c.close)}</strong>
          <span className={change >= 0 ? "up" : "down"}>{change >= 0 ? "▲" : "▼"} {pctText(change)}</span>
          <dl className="ab-ohlc">
            <dt>Açılış</dt><dd>{format(c.open)}</dd>
            <dt>Yüksek</dt><dd>{format(c.high)}</dd>
            <dt>Düşük</dt><dd>{format(c.low)}</dd>
            <dt>Kapanış</dt><dd>{format(c.close)}</dd>
          </dl>
        </div>
      )}
    </div>
  );
}

/**
 * Zero-based column chart. bars: [{ key, date, title, value, future, current, note }]
 * Future bars are drawn faded (projection); the current one is outlined.
 */
export function InteractiveBars({ bars, format, formatAxis = compact, tone = "var(--ab-accent)", ariaLabel, height = 230, empty = "Veri yok." }) {
  const [wrapRef, width] = useWidth(520);
  const [hover, setHover] = useState(null);
  if (!bars.length) return <div className="ab-viz-empty" ref={wrapRef}>{empty}</div>;
  const pad = { top: 14, right: 10, bottom: 26, left: 60 };
  const max = Math.max(...bars.map((b) => b.value), 0) * 1.12 || 1;
  const innerW = width - pad.left - pad.right, innerH = height - pad.top - pad.bottom;
  const slot = innerW / bars.length;
  const barW = Math.max(4, Math.min(34, slot * 0.62));
  const cx = (i) => pad.left + slot * (i + 0.5);
  const y = (v) => pad.top + innerH - (Math.max(0, v) / max) * innerH;
  const base = pad.top + innerH;
  const ticks = [0, 1 / 3, 2 / 3, 1].map((f) => max * f);
  const labelEvery = Math.max(1, Math.ceil(bars.length / Math.max(2, Math.floor(innerW / 64))));
  const r = Math.min(4, barW / 2);
  const col = (x0, top) => {
    const h = base - top;
    if (h <= r) return `M${x0},${base} h${barW} v${-h} h${-barW} Z`;
    return `M${x0},${base} v${-(h - r)} q0,${-r} ${r},${-r} h${barW - 2 * r} q${r},0 ${r},${r} v${h - r} Z`;
  };
  const b = hover == null ? null : bars[hover];
  return (
    <div className="ab-line-chart ab-bars-chart" ref={wrapRef}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={ariaLabel} onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t} className="ab-lc-grid">
            <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} />
            <text x={pad.left - 8} y={y(t) + 4} textAnchor="end">{formatAxis(t)}</text>
          </g>
        ))}
        {bars.map((k, i) => showLabel(i, bars.length, labelEvery) && (
          <text key={`x${k.key}`} className="ab-lc-x" x={cx(i)} y={height - 6} textAnchor="middle">{shortDate(k.date)}</text>
        ))}
        {bars.map((k, i) => (
          <g key={k.key} className={`ab-col${k.future ? " future" : ""}${k.current ? " current" : ""}${hover === i ? " on" : ""}${hover != null && hover !== i ? " dim" : ""}`}>
            <rect className="ab-candle-hit" x={cx(i) - slot / 2} y={pad.top} width={slot} height={innerH} onMouseEnter={() => setHover(i)} />
            <path d={col(cx(i) - barW / 2, y(k.value))} style={{ fill: tone, stroke: tone }} />
          </g>
        ))}
      </svg>
      {b && (
        <div className={`ab-lc-tip ${sideOf(cx(hover), width)}`} style={{ left: `${cx(hover)}px` }}>
          <b>{b.title}</b>
          <strong>{format(b.value)}</strong>
          {b.note && <span className={b.future ? "" : "up"}>{b.note}</span>}
        </div>
      )}
    </div>
  );
}

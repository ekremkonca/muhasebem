import React, { useEffect, useMemo, useState } from "react";
import { routeStats, arcPath, TURKEY_PATHS, MAP_SIZE } from "./routeMap.js";
import "./styles/route-map-hero.css";

// Şehir sırasına göre sabit renkler (renk şehri değil sırayı izler; harita
// açıklaması ve listede aynı renk kullanılır).
const CITY_COLORS = ["#7cf3d0", "#b48cff", "#ffcf6e", "#6f9bff", "#ff8fb0", "#5ee1ff"];
const colorAt = (i) => CITY_COLORS[i] || "#8fa0c6";
const PAD = 34;
const SMALL_Q = "(max-width: 640px)";
function useSmall() {
  const [small, setSmall] = useState(() => typeof window !== "undefined" && window.matchMedia?.(SMALL_Q).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(SMALL_Q);
    if (!mq) return undefined;
    const on = () => setSmall(mq.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return !!small;
}

const compact = (value, currency, money) => {
  const abs = Math.abs(value);
  if (abs >= 1e6) return `${money(value / 1e6, currency).replace(/,00$/, "")} Mn`;
  if (abs >= 1e4) return `${money(Math.round(value / 1e3), currency)}B`;
  return money(value, currency);
};

function Dial({ rate, pending, money, currency }) {
  const pct = Math.round(rate * 100);
  const r1 = 78, r2 = 60, c1 = 2 * Math.PI * r1, c2 = 2 * Math.PI * r2;
  const pendShare = Math.max(0, Math.min(1, 1 - rate));
  return (
    <div className="gr-dial" aria-label={`Tahsil oranı yüzde ${pct}`}>
      <span className="gr-eyebrow">SEZON SAATİ</span>
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <defs>
          <linearGradient id="gr-dial-g" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="var(--gr-a1)" /><stop offset="1" stopColor="var(--gr-a2)" /></linearGradient>
        </defs>
        <g transform="translate(100 100) rotate(-90)">
          <circle r={r1} className="gr-dial-track" strokeWidth="13" />
          <circle r={r1} className="gr-dial-fill" stroke="url(#gr-dial-g)" strokeWidth="13" strokeDasharray={`${c1 * rate} ${c1}`} />
          <circle r={r2} className="gr-dial-track" strokeWidth="6" />
          <circle r={r2} className="gr-dial-pend" strokeWidth="6" strokeDasharray={`${c2 * pendShare} ${c2}`} />
        </g>
        <text x="100" y="98" textAnchor="middle" className="gr-dial-num">%{pct}</text>
        <text x="100" y="118" textAnchor="middle" className="gr-dial-cap">TAHSİL ORANI</text>
        <text x="100" y="136" textAnchor="middle" className="gr-dial-sub">{pending > 0 ? `${compact(pending, currency, money)} bekliyor` : "Bekleyen yok"}</text>
      </svg>
    </div>
  );
}

export default function RouteMapHero({ rows, convert, money, currency, net, pending, tourCount, change, isTour, isIncome, onDetail }) {
  const [tip, setTip] = useState(null);
  const small = useSmall();
  // Telefonda harita küçülür: etiket ve noktalar harita biriminde büyür ki ekranda okunur kalsın.
  const k = small ? 1.9 : 1;
  const stats = useMemo(() => routeStats(rows, convert, isTour), [rows, convert, isTour]);
  const rate = useMemo(() => {
    let total = 0, paid = 0;
    rows.forEach((r) => {
      if (!isIncome(r) || r.status === "İade edildi" || !(Number(r.amount) > 0)) return;
      const v = convert(r);
      total += v;
      paid += r.status === "Ödendi" ? v : v * Math.max(0, Math.min(1, (Number(r.paid_amount) || 0) / Number(r.amount)));
    });
    return total > 0 ? paid / total : 0;
  }, [rows, convert, isIncome]);

  const top = stats.cities.slice(0, 4);
  // Etiketler çakışmasın: büyükten küçüğe yerleştir, yakın bir etiket varsa atla
  // (atlanan şehir yine nokta ve ışık olarak görünür; üstüne gelince bilgi çıkar).
  const labelSide = useMemo(() => {
    const placed = [];
    const side = new Map();
    for (const c of stats.cities.slice(0, 8)) {
      const right = c.x <= MAP_SIZE.w * 0.72;
      const w = 140 * k, h = 26 * k;
      const box = { x0: right ? c.x + 6 : c.x - w, x1: right ? c.x + w : c.x - 6, y0: c.y - h, y1: c.y + 14 * k };
      const hit = placed.some((p) => box.x0 < p.x1 && box.x1 > p.x0 && box.y0 < p.y1 && box.y1 > p.y0)
        || placed.some((p) => Math.hypot(p.cx - c.x, p.cy - c.y) < 14);
      if (hit) continue;
      placed.push({ ...box, cx: c.x, cy: c.y });
      side.set(c.name, right ? "right" : "left");
      if (placed.length >= (small ? 3 : 5)) break;
    }
    return side;
  }, [stats.cities, k, small]);
  const labelled = labelSide;
  const openCity = (c) => onDetail?.({
    label: `${c.name} · ${c.tours} tur`,
    value: c.total,
    items: [...c.rows].sort((a, b) => String(b.date).localeCompare(String(a.date))).map((r) => ({ title: r.tour || c.name, date: r.date, meta: `${r.agency || "Acentasız"} · ${r.status}`, value: convert(r) })),
  });
  const vb = `${-PAD} ${-PAD} ${MAP_SIZE.w + PAD * 2} ${MAP_SIZE.h + PAD * 2}`;

  return (
    <section className="gr-hero" aria-label="Sezon rotası">
      <div className="gr-hero-copy">
        <span className="gr-eyebrow">SEZON NET GELİR</span>
        <strong className="gr-hero-num">{money(net, currency)}</strong>
        <p className="gr-hero-sub">
          {Number.isFinite(change) && <b className={change >= 0 ? "up" : "down"}>{change >= 0 ? "▲" : "▼"} %{Math.abs(change)}</b>}
          {Number.isFinite(change) && " önceki aya göre · "}
          {tourCount} tur · {stats.cities.length} şehir
        </p>
        {top.length > 0 && (
          <ol className="gr-cities" aria-label="En çok kazandıran yerler">
            {top.map((c, i) => (
              <li key={c.name}>
                <button type="button" onClick={() => openCity(c)} aria-label={`${c.name}: ${money(c.total, currency)}, ${c.tours} tur. Kayıtları aç`}>
                  <i style={{ background: colorAt(i), boxShadow: `0 0 12px ${colorAt(i)}` }} aria-hidden="true" />
                  <span>{c.name}</span>
                  <em>{c.tours} tur</em>
                  <b>{compact(c.total, currency, money)}</b>
                </button>
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className="gr-map" onMouseLeave={() => setTip(null)}>
        <svg viewBox={vb} role="img" aria-label={stats.cities.length ? `Türkiye haritası: ${stats.cities.map((c) => c.name).join(", ")}` : "Türkiye haritası"}>
          <defs>
            {stats.cities.map((c, i) => (
              <radialGradient key={c.name} id={`gr-glow-${i}`}>
                <stop offset="0" stopColor={colorAt(i)} stopOpacity=".9" />
                <stop offset=".38" stopColor={colorAt(i)} stopOpacity=".32" />
                <stop offset="1" stopColor={colorAt(i)} stopOpacity="0" />
              </radialGradient>
            ))}
            <linearGradient id="gr-land" x1="0" x2="1"><stop offset="0" className="gr-land-a" /><stop offset="1" className="gr-land-b" /></linearGradient>
          </defs>
          <g className="gr-contours" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((i) => <path key={i} d={`M${40 + i * 6} ${90 + i * 46} Q${260} ${60 + i * 46} ${470} ${100 + i * 44} T${MAP_SIZE.w - 20} ${92 + i * 46}`} />)}
          </g>
          {TURKEY_PATHS.map((d, i) => <path key={i} d={d} className="gr-land" />)}
          <g className="gr-routes">
            {stats.routes.map((r, i) => (
              <path key={`${r.from.name}-${r.to.name}`} d={arcPath(r.from, r.to)} className={`gr-route${r.pending ? " pend" : ""}`}
                style={{ strokeWidth: Math.min(4, 1.4 + r.count * 0.35) * (small ? 1.6 : 1), animationDelay: `${0.25 + i * 0.18}s` }} />
            ))}
          </g>
          {stats.cities.map((c, i) => {
            const glow = (16 + c.weight * 52) * (small ? 1.35 : 1);
            return (
              <g key={c.name} className="gr-city" tabIndex={0} role="button"
                aria-label={`${c.name}: ${money(c.total, currency)}, ${c.tours} tur${c.pending > 0 ? `, ${money(c.pending, currency)} bekliyor` : ""}`}
                onClick={() => openCity(c)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), openCity(c))}
                onMouseEnter={() => setTip(c)} onFocus={() => setTip(c)} onBlur={() => setTip(null)}>
                <circle cx={c.x} cy={c.y} r={glow} fill={`url(#gr-glow-${i})`} className="gr-glow" style={{ animationDelay: `${i * 0.4}s` }} />
                {c.pending > 0 && <circle cx={c.x} cy={c.y} r={9 * k} className="gr-pend-ring" />}
                <circle cx={c.x} cy={c.y} r={(labelled.has(c.name) ? 4.2 : 3) * k} className="gr-dot" />
                <circle cx={c.x} cy={c.y} r={18 * k} className="gr-hit" />
                {labelled.has(c.name) && (() => {
                  const right = labelled.get(c.name) === "right";
                  const lx = c.x + (right ? 10 : -10) * k;
                  return (
                    <text x={lx} y={c.y - 8 * k} textAnchor={right ? "start" : "end"} className="gr-label">
                      {c.name}
                      <tspan x={lx} dy={14 * k} className="gr-label-sub" style={{ fill: colorAt(i) }}>{compact(c.total, currency, money)} · {c.tours} tur</tspan>
                    </text>
                  );
                })()}
              </g>
            );
          })}
        </svg>
        {!stats.cities.length && <p className="gr-map-empty">Tur adına yer yazdıkça (Efes, Kapadokya, Pamukkale…) harita kendiliğinden dolar.</p>}
        {tip && (
          <div className="gr-tip" style={{ left: `${((tip.x + PAD) / (MAP_SIZE.w + PAD * 2)) * 100}%`, top: `${((tip.y + PAD) / (MAP_SIZE.h + PAD * 2)) * 100}%` }} role="status">
            <b>{tip.name}</b>
            <span>{money(tip.total, currency)} · {tip.tours} tur</span>
            {tip.pending > 0 && <em>{money(tip.pending, currency)} bekliyor</em>}
            <small>Payı %{Math.round(tip.share * 100)} · dokun: kayıtlar</small>
          </div>
        )}
      </div>

      <Dial rate={rate} pending={pending} money={money} currency={currency} />
    </section>
  );
}

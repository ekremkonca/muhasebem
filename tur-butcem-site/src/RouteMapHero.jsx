import React, { useEffect, useMemo, useState } from "react";
import { routeStats, arcPath, TURKEY_PATHS, MAP_SIZE } from "./routeMap.js";
import "./styles/route-map-hero.css";

// Gece rotası sahnesi: Muhasebe'nin ana gövdesi. Harita sahnenin tamamını
// kaplar; net gelir haritanın üstünde, sezon saati sağda durur.
const CITY_COLORS = ["#7cf3d0", "#b48cff", "#ffcf6e", "#6f9bff", "#ff8fb0", "#5ee1ff", "#c3f37c", "#ffa86b"];
const colorAt = (i) => CITY_COLORS[i] || "#8fa0c6";
const PAD = 40;
const SMALL_Q = "(max-width: 1100px)";

function useNarrow() {
  const [narrow, setNarrow] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.(SMALL_Q).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(SMALL_Q);
    if (!mq) return undefined;
    const on = () => setNarrow(mq.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return narrow;
}

const shortMoney = (value, currency, money) => {
  const abs = Math.abs(value);
  if (abs >= 1e6) return `${money(Math.round(value / 1e4) / 100, currency)} Mn`;
  if (abs >= 1e4) return `${money(Math.round(value / 1e3), currency)}B`;
  return money(Math.round(value), currency);
};

const when = (date, time) => {
  const d = new Date(`${date}T12:00:00`);
  const t = new Date(); t.setHours(12, 0, 0, 0);
  const diff = Math.round((d - t) / 86400000);
  const label = diff === 0 ? "bugün" : diff === 1 ? "yarın" : d.toLocaleDateString("tr-TR", { day: "numeric", month: "short" });
  return `${label}${time ? ` ${String(time).slice(0, 5)}` : ""}`;
};

export default function RouteMapHero({ rows, convert, money, currency, net, pending, tourCount, change, isTour, isIncome, onDetail, onPending, onNet, nextEvent, onOpenCalendar }) {
  const [tip, setTip] = useState(null);
  const narrow = useNarrow();
  const k = narrow ? 1.7 : 1; // dar ekranda harita küçülür: etiketleri harita biriminde büyüt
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

  // Etiketler çakışmasın: kazanca göre sırayla yerleştir, yakına düşeni atla
  // (atlanan şehir ışık olarak görünür; üstüne gelince bilgisi çıkar).
  const labels = useMemo(() => {
    const placed = [];
    const side = new Map();
    for (const c of stats.cities.slice(0, 8)) {
      const right = c.x <= MAP_SIZE.w * 0.74;
      const w = 150 * k, h = 26 * k;
      const box = { x0: right ? c.x + 6 : c.x - w, x1: right ? c.x + w : c.x - 6, y0: c.y - h, y1: c.y + 16 * k };
      if (placed.some((p) => box.x0 < p.x1 && box.x1 > p.x0 && box.y0 < p.y1 && box.y1 > p.y0)) continue;
      placed.push(box);
      side.set(c.name, right ? "right" : "left");
      if (placed.length >= (narrow ? 4 : 6)) break;
    }
    return side;
  }, [stats.cities, k, narrow]);

  const openCity = (c) => onDetail?.({
    label: `${c.name} · ${c.tours} tur`,
    value: c.total,
    items: [...c.rows].sort((a, b) => String(b.date).localeCompare(String(a.date))).map((r) => ({ title: r.tour || c.name, date: r.date, meta: `${r.agency || "Acentasız"} · ${r.status}`, value: convert(r) })),
  });
  const pct = Math.round(rate * 100);
  const r1 = 74, r2 = 57, c1 = 2 * Math.PI * r1, c2 = 2 * Math.PI * r2;
  const vb = `${-PAD} ${-PAD} ${MAP_SIZE.w + PAD * 2} ${MAP_SIZE.h + PAD * 2}`;

  return (
    <section className="gr-stage" aria-label="Sezon rotası">
      <div className="gr-stage-map" onMouseLeave={() => setTip(null)}>
        <svg viewBox={vb} role="img" aria-label={stats.cities.length ? `Türkiye haritası: ${stats.cities.map((c) => c.name).join(", ")}` : "Türkiye haritası"}>
          <defs>
            {stats.cities.map((c, i) => (
              <radialGradient key={c.name} id={`gr-glow-${i}`}>
                <stop offset="0" stopColor={colorAt(i)} stopOpacity=".95" />
                <stop offset=".35" stopColor={colorAt(i)} stopOpacity=".34" />
                <stop offset="1" stopColor={colorAt(i)} stopOpacity="0" />
              </radialGradient>
            ))}
            <linearGradient id="gr-land" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#14214a" /><stop offset="1" stopColor="#0b1430" /></linearGradient>
          </defs>
          {TURKEY_PATHS.map((d, i) => <path key={i} d={d} className="gr-land" />)}
          <g className="gr-routes">
            {stats.routes.map((r, i) => (
              <path key={`${r.from.name}-${r.to.name}`} d={arcPath(r.from, r.to)} className={`gr-route r${i % 4}${r.pending ? " pend" : ""}`}
                style={{ strokeWidth: Math.min(3.4, 1.6 + r.count * 0.3) * (narrow ? 1.5 : 1), animationDelay: `${0.3 + i * 0.2}s` }} />
            ))}
          </g>
          {stats.cities.map((c, i) => {
            const glow = (18 + c.weight * 56) * (narrow ? 1.3 : 1);
            const side = labels.get(c.name);
            const lx = c.x + (side === "left" ? -12 : 12) * k;
            const waiting = c.pending > 0 && c.pending >= c.total * 0.5;
            return (
              <g key={c.name} className="gr-city" tabIndex={0} role="button"
                aria-label={`${c.name}: ${money(c.total, currency)}, ${c.tours} tur${c.pending > 0 ? `, ${money(c.pending, currency)} bekliyor` : ""}. Kayıtları aç`}
                onClick={() => openCity(c)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openCity(c); } }}
                onMouseEnter={() => setTip(c)} onFocus={() => setTip(c)} onBlur={() => setTip(null)}>
                <circle cx={c.x} cy={c.y} r={glow} fill={`url(#gr-glow-${i})`} className="gr-glow" style={{ animationDelay: `${i * 0.5}s` }} />
                <circle cx={c.x} cy={c.y} r={(side ? 4.6 : 3.2) * k} className="gr-dot" />
                <circle cx={c.x} cy={c.y} r={20 * k} className="gr-hit" />
                {side && (
                  <text x={lx} y={c.y - 7 * k} textAnchor={side === "left" ? "end" : "start"} className={`gr-label${waiting ? " wait" : ""}`}>
                    {waiting ? `${c.name} · bekliyor` : c.name}
                    <tspan x={lx} dy={15 * k} className="gr-label-sub" style={waiting ? undefined : { fill: colorAt(i) }}>{shortMoney(c.total, currency, money)} · {c.tours} tur</tspan>
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        {tip && (
          <div className="gr-tip" role="status" style={{ left: `${((tip.x + PAD) / (MAP_SIZE.w + PAD * 2)) * 100}%`, top: `${((tip.y + PAD) / (MAP_SIZE.h + PAD * 2)) * 100}%` }}>
            <b>{tip.name}</b>
            <span>{money(tip.total, currency)} · {tip.tours} tur</span>
            {tip.pending > 0 && <em>{money(tip.pending, currency)} bekliyor</em>}
            <small>Sezonun %{Math.round(tip.share * 100)}'i · dokun: kayıtlar</small>
          </div>
        )}
        {!stats.cities.length && <p className="gr-map-empty">Tur adına yer yazdıkça (Efes, Kapadokya, Pamukkale…) harita kendiliğinden ışıklanır.</p>}
      </div>

      <div className="gr-stage-copy">
        <span className="gr-eyebrow">SEZON NET GELİR</span>
        <button type="button" className="gr-net" onClick={onNet} aria-label={`Sezon net geliri ${money(Math.round(net), currency)}. Dokun: yeniden say`}>
          {money(Math.round(net), currency)}
        </button>
        <p className="gr-net-sub">
          {Number.isFinite(change) && <b className={change >= 0 ? "up" : "down"}>{change >= 0 ? "▲" : "▼"} %{Math.abs(change)}</b>}
          {Number.isFinite(change) && <> geçen aya göre · </>}
          {tourCount} tur · {stats.cities.length} şehir
        </p>
      </div>

      {nextEvent && (
        <button type="button" className="gr-next" onClick={onOpenCalendar} aria-label={`Sıradaki rota: ${nextEvent.title}, ${when(nextEvent.date, nextEvent.time)}. Takvimi aç`}>
          <span className="gr-eyebrow">SIRADAKİ ROTA</span>
          <span className="gr-next-row">
            <b>{nextEvent.title || "Tur"}</b>
            <em>{when(nextEvent.date, nextEvent.time)}</em>
          </span>
          {(nextEvent.agency || nextEvent.location || nextEvent.note) && <small>{nextEvent.agency || nextEvent.location || nextEvent.note}</small>}
        </button>
      )}

      <button type="button" className="gr-clock" onClick={onPending} aria-label={`Tahsil oranı yüzde ${pct}. ${money(pending, currency)} bekliyor. Bekleyenleri aç`}>
        <span className="gr-eyebrow">SEZON SAATİ</span>
        <svg viewBox="0 0 180 180" aria-hidden="true">
          <defs><linearGradient id="gr-clock-g" x1="0" x2="1" y1="1" y2="0"><stop offset="0" stopColor="#7cf3d0" /><stop offset="1" stopColor="#b48cff" /></linearGradient></defs>
          <g transform="translate(90 90) rotate(-90)">
            <circle r={r1} className="gr-clock-track" strokeWidth="12" />
            <circle r={r1} className="gr-clock-fill" stroke="url(#gr-clock-g)" strokeWidth="12" strokeDasharray={`${c1 * rate} ${c1}`} />
            <circle r={r2} className="gr-clock-track" strokeWidth="5" />
            <circle r={r2} className="gr-clock-pend" strokeWidth="5" strokeDasharray={`${c2 * Math.max(0, 1 - rate) * 0.999} ${c2}`} />
          </g>
          <text x="90" y="92" textAnchor="middle" className="gr-clock-num">%{pct}</text>
          <text x="90" y="112" textAnchor="middle" className="gr-clock-cap">TAHSİL ORANI</text>
          <text x="90" y="128" textAnchor="middle" className="gr-clock-sub">{pending > 0 ? `${shortMoney(pending, currency, money)} bekliyor` : "bekleyen yok"}</text>
        </svg>
        <span className="gr-clock-txt">
          <b>%{pct} tahsil edildi</b>
          <small>{pending > 0 ? `${money(Math.round(pending), currency)} bekliyor` : "Bekleyen ödeme yok"}</small>
          <em>Bekleyenleri aç →</em>
        </span>
      </button>
    </section>
  );
}

import React, { useEffect, useMemo, useRef, useState } from "react";
import "./styles/trade-terminal.css";

// Trading-terminal style overview for the Muhasebe page.
// The "price" of every symbol is a trailing 30-day total (ciro), so it rises
// and falls with the season like a real chart. Candles bucket that series by
// day / week / month; volume is the number of records in the bucket.

const WINDOW = 30;
const DAY = 864e5;
const pad = (n) => String(n).padStart(2, "0");
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s) => { const [y, m, d] = String(s || "").slice(0, 10).split("-").map(Number); return y ? new Date(y, m - 1, d, 12) : null; };
const MONTHS = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
const compact = (v) => {
  const a = Math.abs(v), s = v < 0 ? "−" : "";
  if (a >= 1e6) return `${s}${(a / 1e6).toLocaleString("tr-TR", { maximumFractionDigits: 2 })} Mn`;
  if (a >= 1e3) return `${s}${(a / 1e3).toLocaleString("tr-TR", { maximumFractionDigits: 1 })} B`;
  return `${s}${a.toLocaleString("tr-TR", { maximumFractionDigits: 0 })}`;
};
const num = (v) => Number(v).toLocaleString("tr-TR", { maximumFractionDigits: 0 });
const pct = (v) => (v == null || !Number.isFinite(v) ? "—" : `${v > 0 ? "+" : ""}${v.toLocaleString("tr-TR", { maximumFractionDigits: 2 })}%`);
const niceStep = (span, count) => {
  const raw = span / Math.max(1, count), pow = 10 ** Math.floor(Math.log10(raw || 1)), n = raw / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * pow;
};

const TF = [["G", "Günlük", 90], ["H", "Haftalık", 60], ["A", "Aylık", 24]];

function buildSeries(rows, matcher, value, today) {
  const dated = rows.map((r) => ({ r, d: parse(r.date) })).filter((x) => x.d && x.d <= today);
  if (!dated.length) return null;
  const start = new Date(Math.min(...dated.map((x) => x.d)));
  const days = Math.round((today - start) / DAY) + 1;
  const flow = new Array(days).fill(0), count = new Array(days).fill(0);
  dated.forEach(({ r, d }) => {
    const v = matcher(r);
    if (!v) return;
    const i = Math.round((d - start) / DAY);
    flow[i] += v * value(r);
    count[i] += 1;
  });
  const trail = new Array(days).fill(0);
  let run = 0;
  for (let i = 0; i < days; i++) { run += flow[i]; if (i >= WINDOW) run -= flow[i - WINDOW]; trail[i] = run; }
  const total = flow.reduce((s, v) => s + v, 0), records = count.reduce((s, v) => s + v, 0);
  return { start, days, flow, count, trail, total, records };
}

function candlesOf(series, tf) {
  if (!series) return [];
  const { start, days, trail, count } = series;
  const bucketKey = (i) => {
    const d = new Date(start.getTime() + i * DAY);
    if (tf === "G") return keyOf(d);
    if (tf === "A") return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
    const monday = new Date(d); monday.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return keyOf(monday);
  };
  const out = [];
  for (let i = 0; i < days; i++) {
    const k = bucketKey(i);
    let c = out[out.length - 1];
    if (!c || c.key !== k) {
      const open = i > 0 ? trail[i - 1] : 0;
      c = { key: k, from: new Date(start.getTime() + i * DAY), open, high: open, low: open, close: open, vol: 0 };
      out.push(c);
    }
    c.to = new Date(start.getTime() + i * DAY);
    c.close = trail[i];
    c.high = Math.max(c.high, trail[i]);
    c.low = Math.min(c.low, trail[i]);
    c.vol += count[i];
  }
  return out.slice(-TF.find((t) => t[0] === tf)[2]);
}

const labelOf = (c, tf) => {
  if (!c) return "";
  const d = c.from;
  if (tf === "A") return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  if (tf === "H") return `${d.getDate()} ${MONTHS[d.getMonth()]} haftası`;
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};

function Chart({ candles, tf, currency, onHover }) {
  const box = useRef(null);
  const [size, setSize] = useState({ w: 800, h: 420 });
  const [hover, setHover] = useState(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.max(280, e.contentRect.width), h: Math.max(240, e.contentRect.height) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => { onHover?.(hover == null ? null : candles[hover]); }, [hover, candles, onHover]);

  const AXIS = 74, BOTTOM = 24, TOP = 10;
  const { w, h } = size;
  const plotW = w - AXIS, plotH = h - BOTTOM - TOP;
  const priceH = plotH * 0.8, volTop = TOP + priceH + 6, volH = plotH - priceH - 6;
  const n = Math.max(candles.length, 1);
  const slot = plotW / n, body = Math.max(1.5, Math.min(14, slot * 0.68));
  const lo = Math.min(...candles.map((c) => c.low), 0), hi = Math.max(...candles.map((c) => c.high), 1);
  const padV = (hi - lo) * 0.08 || 1;
  const yMin = lo - (lo < 0 ? padV : 0), yMax = hi + padV;
  const y = (v) => TOP + (1 - (v - yMin) / (yMax - yMin)) * priceH;
  const step = niceStep(yMax - yMin, Math.max(3, Math.round(priceH / 60)));
  const ticks = [];
  for (let v = Math.ceil(yMin / step) * step; v <= yMax; v += step) ticks.push(v);
  const vMax = Math.max(...candles.map((c) => c.vol), 1);
  const x = (i) => i * slot + slot / 2;
  const last = candles[candles.length - 1];
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(plotW / 78))));
  const dateTick = (c) => (tf === "A" ? `${MONTHS[c.from.getMonth()]}${c.from.getMonth() === 0 ? ` ${String(c.from.getFullYear()).slice(2)}` : ""}` : `${c.from.getDate()} ${MONTHS[c.from.getMonth()]}`);

  const move = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left, py = e.clientY - r.top;
    if (px > plotW) { setHover(null); return; }
    const i = Math.max(0, Math.min(n - 1, Math.floor(px / slot)));
    setHover(i);
    setCross({ px: x(i), py: Math.max(TOP, Math.min(TOP + priceH, py)) });
  };
  const [cross, setCross] = useState(null);
  const hy = cross ? yMin + (1 - (cross.py - TOP) / priceH) * (yMax - yMin) : null;

  return (
    <div className="tt-chart" ref={box}>
      {!candles.length ? <div className="tt-empty">Bu sembol için henüz kayıt yok</div> : (
        <svg width={w} height={h} onPointerMove={move} onPointerLeave={() => { setHover(null); setCross(null); }} role="img" aria-label="Mum grafiği">
          {ticks.map((v) => <g key={v}><line x1="0" x2={plotW} y1={y(v)} y2={y(v)} className="tt-grid" /><text x={plotW + 8} y={y(v) + 4} className="tt-axis">{compact(v)}</text></g>)}
          {candles.map((c, i) => i % every === 0 && <g key={`t${c.key}`}><line x1={x(i)} x2={x(i)} y1={TOP} y2={TOP + plotH} className="tt-grid v" /><text x={x(i)} y={h - 7} textAnchor="middle" className="tt-axis">{dateTick(c)}</text></g>)}
          {candles.map((c, i) => {
            const up = c.close >= c.open, top = y(Math.max(c.open, c.close)), bot = y(Math.min(c.open, c.close));
            return (
              <g key={c.key} className={up ? "tt-up" : "tt-down"} opacity={hover == null || hover === i ? 1 : 0.55}>
                <rect x={x(i) - body / 2} y={volTop + volH - (c.vol / vMax) * volH} width={body} height={(c.vol / vMax) * volH} className="tt-vol" />
                <line x1={x(i)} x2={x(i)} y1={y(c.high)} y2={y(c.low)} className="tt-wick" />
                <rect x={x(i) - body / 2} y={top} width={body} height={Math.max(1, bot - top)} rx={body > 6 ? 1.5 : 0} className="tt-body" />
              </g>
            );
          })}
          {last && <g className={last.close >= last.open ? "tt-up" : "tt-down"}>
            <line x1="0" x2={plotW} y1={y(last.close)} y2={y(last.close)} className="tt-last" />
            <rect x={plotW + 2} y={y(last.close) - 10} width={AXIS - 4} height="20" rx="3" className="tt-tag" />
            <text x={plotW + 8} y={y(last.close) + 4} className="tt-tag-text">{compact(last.close)}</text>
          </g>}
          {cross && hy != null && <g className="tt-cross">
            <line x1={cross.px} x2={cross.px} y1={TOP} y2={TOP + plotH} />
            <line x1="0" x2={plotW} y1={cross.py} y2={cross.py} />
            <rect x={plotW + 2} y={cross.py - 10} width={AXIS - 4} height="20" rx="3" className="tt-cross-tag" />
            <text x={plotW + 8} y={cross.py + 4} className="tt-cross-text">{compact(hy)}</text>
          </g>}
          <line x1={plotW} x2={plotW} y1={TOP} y2={TOP + plotH} className="tt-grid edge" />
        </svg>
      )}
      <span className="tt-watermark" aria-hidden="true">{currency} · 30G ciro</span>
    </div>
  );
}

export default function TradeTerminal({ rows, convert, currency, rates = {}, isIncome, isExpense, normalizeType, money }) {
  const today = useMemo(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12); }, []);
  const [symbol, setSymbol] = useState("NET");
  const [tf, setTf] = useState("G");
  const [hovered, setHovered] = useState(null);

  const symbols = useMemo(() => {
    const val = (r) => Number(convert(r)) || 0;
    const paid = (r) => r.status === "Ödendi";
    const type = (r) => normalizeType(r.type);
    const list = [
      { id: "NET", name: "Net ciro", desc: "Tahsil edilen gelir − masraf", m: (r) => (paid(r) && isIncome(r) ? 1 : isExpense(r) ? -1 : 0), icon: "₺" },
      { id: "TUR", name: "Tur geliri", desc: "Tahsil edilen tur gelirleri", m: (r) => (paid(r) && type(r) === "Tur Geliri" ? 1 : 0), icon: "💵" },
      { id: "BHS", name: "Bahşiş", desc: "Toplanan bahşişler", m: (r) => (type(r) === "Bahşiş" ? 1 : 0), icon: "🪙" },
      { id: "KOM", name: "Komisyon", desc: "Alınan komisyonlar", m: (r) => (paid(r) && type(r) === "Komisyon" ? 1 : 0), icon: "🤝" },
      { id: "MSR", name: "Masraf", desc: "Tur masrafları", m: (r) => (isExpense(r) ? 1 : 0), icon: "🧾", invert: true },
      { id: "BKL", name: "Bekleyen", desc: "Tahsil edilmemiş gelir (tur tarihine göre)", m: (r) => (!paid(r) && isIncome(r) ? 1 : 0), icon: "⏳", invert: true },
    ];
    const byAgency = new Map();
    rows.forEach((r) => { if (isIncome(r) && r.agency) byAgency.set(r.agency, (byAgency.get(r.agency) || 0) + val(r)); });
    const agencies = [...byAgency.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([name]) => ({
      id: `AG:${name}`, name, desc: `${name} kaynaklı tahsil edilen gelir`, m: (r) => (paid(r) && isIncome(r) && r.agency === name ? 1 : 0), icon: name.slice(0, 1).toUpperCase(), agency: true,
    }));
    return [...list, ...agencies].map((s) => {
      const series = buildSeries(rows, s.m, val, today);
      const lastV = series ? series.trail[series.days - 1] : 0;
      const prevV = series && series.days > WINDOW ? series.trail[series.days - 1 - WINDOW] : null;
      const change = prevV ? ((lastV - prevV) / Math.abs(prevV)) * 100 : null;
      return { ...s, series, last: lastV, delta: prevV == null ? null : lastV - prevV, change };
    });
  }, [rows, convert, isIncome, isExpense, normalizeType, today]);

  const active = symbols.find((s) => s.id === symbol) || symbols[0];
  const candles = useMemo(() => candlesOf(active?.series, tf), [active, tf]);
  const shown = hovered || candles[candles.length - 1];
  const chg = shown ? shown.close - shown.open : 0;
  const chgPct = shown && shown.open ? (chg / Math.abs(shown.open)) * 100 : null;
  const tone = (v, invert) => (v == null || v === 0 ? "" : (v > 0) !== Boolean(invert) ? "up" : "down");
  const fx = ["USD", "EUR", "GBP"].filter((c) => rates[c]).map((c) => ({ c, v: rates[c] }));

  return (
    <section className="tt" aria-label="Borsa görünümü">
      <div className="tt-main">
        <header className="tt-bar">
          <div className="tt-symbol"><span className={`tt-ico ${active.agency ? "ag" : ""}`}>{active.icon}</span><b>{active.id.startsWith("AG:") ? active.name : active.id}</b><small>{active.name}</small></div>
          <div className="tt-tf" role="group" aria-label="Zaman dilimi">
            {TF.map(([id, label]) => <button key={id} type="button" className={tf === id ? "on" : ""} aria-pressed={tf === id} title={label} onClick={() => setTf(id)}>{id}</button>)}
          </div>
          <div className={`tt-ohlc ${tone(chg, active.invert)}`}>
            <span>{labelOf(shown, tf)}</span>
            <span>A<b>{shown ? compact(shown.open) : "—"}</b></span>
            <span>Y<b>{shown ? compact(shown.high) : "—"}</b></span>
            <span>D<b>{shown ? compact(shown.low) : "—"}</b></span>
            <span>K<b>{shown ? compact(shown.close) : "—"}</b></span>
            <span className="tt-chg">{chg >= 0 ? "+" : "−"}{compact(Math.abs(chg))} ({pct(chgPct)})</span>
          </div>
        </header>
        <Chart candles={candles} tf={tf} currency={currency} onHover={setHovered} />
        <footer className="tt-foot"><span>Fiyat = son {WINDOW} günlük toplam · hacim = kayıt sayısı</span><span>{currency}</span></footer>
      </div>

      <aside className="tt-side">
        <div className="tt-watch" role="listbox" aria-label="İzleme listesi">
          <div className="tt-watch-head"><span>Sembol</span><span>Son</span><span>Değ%</span></div>
          <div className="tt-group">Muhasebe</div>
          {symbols.filter((s) => !s.agency).map((s) => <WatchRow key={s.id} s={s} on={s.id === active.id} onPick={setSymbol} tone={tone} />)}
          <div className="tt-group">Acentalar</div>
          {symbols.filter((s) => s.agency).map((s) => <WatchRow key={s.id} s={s} on={s.id === active.id} onPick={setSymbol} tone={tone} />)}
          {fx.length > 0 && <div className="tt-group">Kurlar</div>}
          {fx.map(({ c, v }) => <div key={c} className="tt-row static"><span className="tt-sym"><span className="tt-ico fx">{c === "USD" ? "$" : c === "EUR" ? "€" : "£"}</span>{c}TRY</span><span className="tt-num">{Number(v).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 3 })}</span><span className="tt-num muted">kur</span></div>)}
        </div>
        <div className="tt-detail">
          <div className="tt-detail-head"><span className={`tt-ico ${active.agency ? "ag" : ""}`}>{active.icon}</span><div><b>{active.name}</b><small>{active.desc}</small></div></div>
          <div className="tt-detail-price">{money(active.last, currency)}<small>30 gün</small></div>
          <div className={`tt-detail-chg ${tone(active.delta, active.invert)}`}>{active.delta == null ? "Önceki 30 gün verisi yok" : `${active.delta >= 0 ? "+" : "−"}${money(Math.abs(active.delta), currency)}  ${pct(active.change)}`}</div>
          <dl className="tt-stats">
            <div><dt>Sezon toplamı</dt><dd>{money(active.series ? Math.abs(active.series.total) : 0, currency)}</dd></div>
            <div><dt>Kayıt</dt><dd>{num(active.series?.records || 0)}</dd></div>
          </dl>
        </div>
      </aside>
    </section>
  );
}

function WatchRow({ s, on, onPick, tone }) {
  return (
    <button type="button" role="option" aria-selected={on} className={`tt-row ${on ? "on" : ""}`} onClick={() => onPick(s.id)}>
      <span className="tt-sym"><span className={`tt-ico ${s.agency ? "ag" : ""}`}>{s.icon}</span>{s.agency ? s.name : s.id}</span>
      <span className="tt-num">{compact(s.last)}</span>
      <span className={`tt-num ${tone(s.change, s.invert)}`}>{pct(s.change)}</span>
    </button>
  );
}

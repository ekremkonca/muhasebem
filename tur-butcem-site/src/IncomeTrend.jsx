import React, { useMemo, useState } from 'react';

const INCOME = new Set(['Tur Geliri', 'Bahşiş', 'Komisyon']);
const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

// Monthly income (all income types, refunds excluded) and the number of tour
// income records of each month.
export function incomeTrend(rows = [], convert, months = 6, now = new Date()) {
  const out = [];
  for (let i = months - 1; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    out.push({ key: monthKey(d), short: d.toLocaleDateString('tr-TR', { month: 'short' }).replace('.', ''), long: d.toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' }), income: 0, tours: 0 });
  }
  const byKey = new Map(out.map((m) => [m.key, m]));
  for (const row of rows) {
    const month = byKey.get(String(row.date || '').slice(0, 7));
    if (!month || row.status === 'İade edildi' || !INCOME.has(row.type)) continue;
    month.income += Number(convert(row)) || 0;
    if (row.type === 'Tur Geliri' && Number(row.amount) > 0) month.tours += 1;
  }
  out.forEach((m, i) => {
    const prev = out[i - 1]?.income;
    m.change = prev > 0 ? ((m.income - prev) / prev) * 100 : null;
  });
  return out;
}

export default function IncomeTrend({ rows, convert, money, currency }) {
  const [range, setRange] = useState(6);
  const data = useMemo(() => incomeTrend(rows, convert, range), [rows, convert, range]);
  const [picked, setPicked] = useState(null);
  const [hover, setHover] = useState(null);
  const activeKey = hover || picked || data.at(-1)?.key;
  const active = data.find((m) => m.key === activeKey) || data.at(-1);
  const max = Math.max(1, ...data.map((m) => m.income));
  const W = 320, H = 132, gap = range === 6 ? 14 : 7, bw = (W - gap * (data.length - 1)) / data.length;
  const total = data.reduce((s, m) => s + m.income, 0), tours = data.reduce((s, m) => s + m.tours, 0);

  return (
    <article className="planning-trend-card income-trend-card">
      <div className="v8-card-title">
        <span>Gelir trendi</span>
        <div className="ab-seg it-seg" role="group" aria-label="Dönem">
          {[6, 12].map((n) => <button key={n} type="button" className={range === n ? 'on active' : ''} aria-pressed={range === n} onClick={() => { setRange(n); setPicked(null); }}>{n} ay</button>)}
        </div>
      </div>
      {active && (
        <div className="it-focus" aria-live="polite">
          <div><small>{active.long}</small><strong>{money(active.income, currency)}</strong></div>
          <div className="it-tours"><b>{active.tours}</b><small>TUR SAYISI</small></div>
          {active.change !== null && <em className={active.change >= 0 ? 'up' : 'down'}>{active.change >= 0 ? '▲' : '▼'} %{Math.abs(Math.round(active.change))}</em>}
        </div>
      )}
      <svg className="it-chart" viewBox={`0 0 ${W} ${H + 18}`} role="img" aria-label={`Son ${range} ayın gelir grafiği`} onMouseLeave={() => setHover(null)}>
        <defs>
          <linearGradient id="it-grad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--ab-accent)" /><stop offset="1" stopColor="var(--ab-accent)" stopOpacity=".35" /></linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((f) => <line key={f} className="it-grid" x1="0" x2={W} y1={H - H * f} y2={H - H * f} />)}
        {data.map((m, i) => {
          const h = m.income > 0 ? Math.max(6, (m.income / max) * (H - 8)) : 3;
          const x = i * (bw + gap), on = m.key === active?.key;
          return (
            <g key={m.key} className={`it-bar${on ? ' on' : ''}`} onMouseEnter={() => setHover(m.key)} onClick={() => setPicked(m.key)}
              role="button" tabIndex="0" aria-label={`${m.long}: ${money(m.income, currency)}, ${m.tours} tur`}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPicked(m.key); } }}>
              <rect className="it-hit" x={x - gap / 2} y="0" width={bw + gap} height={H + 18} />
              <rect className="it-fill" x={x} y={H - h} width={bw} height={h} rx={Math.min(6, bw / 2)} style={{ animationDelay: `${i * 45}ms` }} />
              {on && m.tours > 0 && <text className="it-count" x={x + bw / 2} y={Math.max(11, H - h - 5)} textAnchor="middle">{m.tours}</text>}
              <text className="it-label" x={x + bw / 2} y={H + 14} textAnchor="middle">{m.short}</text>
            </g>
          );
        })}
      </svg>
      <p className="it-foot">{range} ayda <b>{money(total, currency)}</b> · <b>{tours}</b> tur · Bir aya dokununca tur sayısı görünür</p>
    </article>
  );
}

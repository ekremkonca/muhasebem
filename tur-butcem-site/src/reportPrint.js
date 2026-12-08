// Builds a designed, chart-rich monthly report and prints it from a hidden
// iframe (the browser's print dialog offers "Save as PDF"). Read-only: it only
// formats numbers it is given.

const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
const compact = (n) => new Intl.NumberFormat("tr-TR", { notation: "compact", maximumFractionDigits: 1 }).format(n);

// Same validated categorical order as the dashboard.
const CAT = { income: "#1ea4dc", tips: "#e0900b", commission: "#7c5cf0", expense: "#e0457b" };

function dailyBars(daily, money, currency) {
  const w = 680, h = 190, padL = 44, padB = 24, padT = 12;
  const max = Math.max(1, ...daily.map((d) => Math.max(d.income, d.expense)));
  const innerW = w - padL - 8, innerH = h - padB - padT;
  const slot = innerW / daily.length, bw = Math.max(2, Math.min(9, slot / 2 - 2));
  const y = (v) => padT + innerH - (v / max) * innerH;
  const ticks = [0, 0.5, 1].map((f) => f * max);
  let out = `<svg viewBox="0 0 ${w} ${h}" class="chart">`;
  ticks.forEach((t) => { out += `<line x1="${padL}" x2="${w - 8}" y1="${y(t)}" y2="${y(t)}" class="grid"/><text x="${padL - 6}" y="${y(t) + 4}" text-anchor="end" class="axis">${esc(compact(t))}</text>`; });
  daily.forEach((d, i) => {
    const cx = padL + slot * i + slot / 2;
    if (d.income) out += `<rect x="${cx - bw - 1}" y="${y(d.income)}" width="${bw}" height="${padT + innerH - y(d.income)}" rx="2" fill="${CAT.income}"><title>${esc(d.day)}: ${esc(money(d.income, currency))}</title></rect>`;
    if (d.expense) out += `<rect x="${cx + 1}" y="${y(d.expense)}" width="${bw}" height="${padT + innerH - y(d.expense)}" rx="2" fill="${CAT.expense}"/>`;
    if (i % 5 === 0 || i === daily.length - 1) out += `<text x="${cx}" y="${h - 6}" text-anchor="middle" class="axis">${d.day}</text>`;
  });
  return `${out}</svg>`;
}

function donut(parts, money, currency) {
  const total = parts.reduce((s, p) => s + Math.max(0, p.value), 0);
  const r = 52, C = 2 * Math.PI * r;
  let offset = 0, arcs = "";
  parts.forEach((p) => {
    if (!total || p.value <= 0) return;
    const len = (p.value / total) * C;
    arcs += `<circle cx="70" cy="70" r="${r}" fill="none" stroke="${p.color}" stroke-width="18" stroke-dasharray="${Math.max(0.01, len - 2)} ${C}" stroke-dashoffset="${-offset}" transform="rotate(-90 70 70)"/>`;
    offset += len;
  });
  const legend = parts.map((p) => `<li><i style="background:${p.color}"></i><span>${p.emoji} ${esc(p.label)}</span><b>${esc(money(p.value, currency))}</b><em>${total ? Math.round((p.value / total) * 100) : 0}%</em></li>`).join("");
  return `<div class="donut"><svg viewBox="0 0 140 140"><circle cx="70" cy="70" r="${r}" fill="none" stroke="#eef0f3" stroke-width="18"/>${arcs}<text x="70" y="66" text-anchor="middle" class="dk">Toplam</text><text x="70" y="84" text-anchor="middle" class="dv">${esc(compact(total))}</text></svg><ul>${legend}</ul></div>`;
}

export function printMonthlyReport({ month, monthLabel, currency, money, fmtDate, rows, convert, metrics }) {
  const { income, expense, tips, commission, tourCount, pending } = metrics;
  const net = income - expense;
  const [y, m] = month.split("-").map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const daily = Array.from({ length: daysInMonth }, (_, i) => ({ day: i + 1, income: 0, expense: 0 }));
  rows.filter((r) => r.status === "Ödendi").forEach((r) => {
    const d = Number(String(r.date).slice(8, 10));
    if (!daily[d - 1]) return;
    if (r.type === "Tur Masrafı") daily[d - 1].expense += convert(r);
    else daily[d - 1].income += convert(r);
  });
  const parts = [
    { label: "Tur geliri", emoji: "💵", value: income, color: CAT.income },
    { label: "Bahşiş", emoji: "🪙", value: tips, color: CAT.tips },
    { label: "Komisyon", emoji: "🤝", value: commission, color: CAT.commission },
    { label: "Masraf", emoji: "🧾", value: expense, color: CAT.expense },
  ];
  const margin = income > 0 ? Math.round((net / income) * 100) : 0;
  const tableRows = [...rows].sort((a, b) => String(a.date).localeCompare(String(b.date))).map((r) => `
    <tr><td>${esc(fmtDate(r.date))}</td><td>${esc(r.tour || "—")}</td><td>${esc(r.agency || "—")}</td><td>${esc(r.type)}</td>
    <td><span class="pill ${r.status === "Ödendi" ? "ok" : "wait"}">${esc(r.status)}</span></td><td class="num">${esc(money(Number(r.amount) || 0, r.currency || "TRY"))}</td></tr>`).join("");
  const printed = new Date().toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });

  const html = `<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><title>Rehberlik Muhasebe — ${esc(monthLabel)}</title>
<style>
  @page{size:A4;margin:14mm}
  *{box-sizing:border-box}
  body{margin:0;font-family:"Inter","Segoe UI",system-ui,sans-serif;color:#111827;font-size:11.5px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .head{display:flex;justify-content:space-between;align-items:flex-end;padding:18px 20px;border-radius:14px;background:linear-gradient(135deg,#0f7fb0,#1ea4dc 60%,#5cc8f0);color:#fff}
  .head small{display:block;letter-spacing:.14em;font-size:9.5px;font-weight:700;opacity:.85}
  .head h1{margin:4px 0 0;font-size:24px;letter-spacing:-.02em}
  .head .meta{text-align:right;font-size:10.5px;opacity:.9;line-height:1.5}
  .kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:14px 0}
  .kpi{border:1px solid #e9ebef;border-radius:12px;padding:10px 12px}
  .kpi span{display:block;color:#6b7280;font-size:10px;font-weight:600}
  .kpi b{display:block;margin-top:4px;font-size:16px;letter-spacing:-.01em}
  .kpi.net{background:#f0f9ff;border-color:#bae6fd}.kpi.net b{color:#0369a1}
  .kpi em{font-style:normal;font-size:9.5px;color:#6b7280}
  .grid2{display:grid;grid-template-columns:1.45fr 1fr;gap:10px}
  .card{border:1px solid #e9ebef;border-radius:12px;padding:12px}
  .card h2{margin:0 0 8px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#6b7280}
  .chart{width:100%;height:auto}.grid{stroke:#eef0f3}.axis{fill:#6b7280;font-size:9px}
  .legend{display:flex;gap:14px;font-size:10px;color:#374151;margin-top:4px}.legend i{display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:5px}
  .donut{display:flex;align-items:center;gap:10px}.donut svg{width:120px;flex:0 0 120px}
  .dk{font-size:9px;fill:#6b7280}.dv{font-size:15px;font-weight:700;fill:#111827}
  .donut ul{list-style:none;margin:0;padding:0;flex:1;display:grid;gap:6px}
  .donut li{display:grid;grid-template-columns:9px 1fr auto 30px;align-items:center;gap:6px;font-size:10.5px}
  .donut li i{width:9px;height:9px;border-radius:3px}.donut li b{font-weight:700}.donut li em{font-style:normal;color:#6b7280;text-align:right}
  table{width:100%;border-collapse:collapse;margin-top:6px;font-size:10.5px}
  th{text-align:left;font-size:9.5px;color:#6b7280;text-transform:uppercase;letter-spacing:.06em;padding:7px 6px;border-bottom:1.5px solid #e5e7eb}
  td{padding:7px 6px;border-bottom:1px solid #f1f2f4}.num{text-align:right;font-variant-numeric:tabular-nums;font-weight:600}
  tr:nth-child(even) td{background:#fafbfc}
  .pill{display:inline-block;padding:2px 7px;border-radius:99px;font-size:9.5px;font-weight:600}
  .pill.ok{background:#e7f7ee;color:#15803d}.pill.wait{background:#fff4e5;color:#b45309}
  .foot{margin-top:14px;display:flex;justify-content:space-between;color:#9ca3af;font-size:9.5px}
  .empty{color:#6b7280;padding:16px;text-align:center}
  .section{margin-top:10px;break-inside:avoid}
</style></head><body>
  <div class="head"><div><small>REHBERLİK MUHASEBE · AYLIK RAPOR</small><h1>${esc(monthLabel)}</h1></div>
  <div class="meta">${tourCount} tur · ${rows.length} kayıt<br>Para birimi: ${esc(currency)}</div></div>
  <div class="kpis">
    <div class="kpi"><span>💵 Gelir</span><b>${esc(money(income, currency))}</b></div>
    <div class="kpi"><span>🧾 Masraf</span><b>${esc(money(expense, currency))}</b></div>
    <div class="kpi net"><span>✅ Net</span><b>${esc(money(net, currency))}</b><em>Kâr marjı %${margin}</em></div>
    <div class="kpi"><span>⏳ Bekleyen tahsilat</span><b>${esc(money(pending, currency))}</b></div>
  </div>
  <div class="grid2 section">
    <div class="card"><h2>Günlük akış</h2>${dailyBars(daily, money, currency)}
      <div class="legend"><span><i style="background:${CAT.income}"></i>Gelir</span><span><i style="background:${CAT.expense}"></i>Masraf</span></div></div>
    <div class="card"><h2>Kategori dağılımı</h2>${donut(parts, money, currency)}</div>
  </div>
  <div class="card section"><h2>Kayıtlar</h2>
    ${rows.length ? `<table><thead><tr><th>Tarih</th><th>Tur</th><th>Acente</th><th>Tür</th><th>Durum</th><th class="num">Tutar</th></tr></thead><tbody>${tableRows}</tbody></table>` : `<p class="empty">Bu ay kayıt yok.</p>`}
  </div>
  <div class="foot"><span>Rehberlik Muhasebe</span><span>Oluşturulma: ${esc(printed)}</span></div>
</body></html>`;

  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  Object.assign(frame.style, { position: "fixed", right: "0", bottom: "0", width: "0", height: "0", border: "0" });
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  doc.open(); doc.write(html); doc.close();
  const cleanup = () => setTimeout(() => frame.remove(), 500);
  frame.contentWindow.addEventListener("afterprint", cleanup);
  setTimeout(() => {
    try { frame.contentWindow.focus(); frame.contentWindow.print(); } catch { window.print(); }
    setTimeout(() => frame.isConnected && frame.remove(), 60000);
  }, 250);
}

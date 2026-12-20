// Builds a designed, chart-rich monthly report and prints it from a hidden
// iframe (the browser's print dialog offers "Save as PDF"). Read-only: it only
// formats numbers it is given.

const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
const compact = (n) => new Intl.NumberFormat("tr-TR", { notation: "compact", maximumFractionDigits: 1 }).format(n);

// Same validated categorical order as the dashboard.
const BASE_CSS = `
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
`;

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

export function printMonthlyReport({ month, monthLabel, currency, money, fmtDate, rows, convert, metrics, agencies = [] }) {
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
<style>${BASE_CSS}</style></head><body>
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
  ${agencies.length ? `<div class="card section"><h2>Bu ayın acentaları</h2>${agencyTable(agencies, money, currency)}</div>` : ""}
  <div class="card section"><h2>Kayıtlar</h2>
    ${rows.length ? `<table><thead><tr><th>Tarih</th><th>Tur</th><th>Acente</th><th>Tür</th><th>Durum</th><th class="num">Tutar</th></tr></thead><tbody>${tableRows}</tbody></table>` : `<p class="empty">Bu ay kayıt yok.</p>`}
  </div>
  <div class="foot"><span>Rehberlik Muhasebe</span><span>Oluşturulma: ${esc(printed)}</span></div>
</body></html>`;

  printHtml(html, `Muhasebe-${month}`);
}

const dayTxtA = (d) => (d === null || d === undefined ? "—" : `~${Math.round(d)} gün`);
const AGENCY_CSS = `
  .podium{display:grid;grid-template-columns:1fr 1.15fr 1fr;gap:10px;align-items:end;margin-top:12px}
  .pod{border:1px solid #e9ebef;border-radius:14px;padding:12px 10px;text-align:center}
  .pod.first{border-color:#c7d2fe;background:#eef2ff;padding:18px 10px}
  .pod .m{font-size:24px;line-height:1}.pod.first .m{font-size:30px}
  .pod b{display:block;font-size:13px;margin-top:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .pod strong{display:block;font-size:15px;margin-top:3px}.pod.first strong{font-size:18px}
  .pod em{display:block;font-style:normal;font-size:10px;color:#6b7280;margin-top:4px}
  .score{display:inline-block;min-width:26px;padding:1px 6px;border-radius:999px;background:#eef2ff;color:#3730a3;font-weight:700;font-size:10px;text-align:center}
  .bar{height:5px;border-radius:99px;background:#eef0f3;margin-top:3px;overflow:hidden}.bar i{display:block;height:100%;background:#4f46e5;border-radius:99px}
`;
function agencyTable(list, money, currency, withScore = false) {
  const max = Math.max(1, ...list.map((a) => a.total));
  const rows = list.map((a, i) => `<tr><td>${a.medal && withScore ? a.medal : `${i + 1}.`} ${esc(a.name)}<div class="bar"><i style="width:${Math.max(2, (a.total / max) * 100)}%"></i></div></td>${withScore ? `<td class="num"><span class="score">${a.score}</span></td>` : ""}<td class="num">${esc(money(a.total, currency))}</td><td class="num">${a.tours}</td><td class="num">${a.tours ? esc(money(a.perTour, currency)) : "—"}</td><td class="num">%${Math.round((a.collectRate || 0) * 100)}</td><td class="num">${dayTxtA(a.avgDelay)}</td><td class="num">${a.pending > 0 ? esc(money(a.pending, currency)) : "—"}</td></tr>`).join("");
  return `<style>${AGENCY_CSS}</style><table><thead><tr><th>Acenta</th>${withScore ? '<th class="num">Puan</th>' : ""}<th class="num">Gelir</th><th class="num">Tur</th><th class="num">Tur başı</th><th class="num">Tahsil</th><th class="num">Ödeme</th><th class="num">Bekleyen</th></tr></thead><tbody>${rows}</tbody></table>`;
}

/** Acenta performans raporu: kürsü (ilk 3), özet kartları ve puanlı tam sıralama. */
export function printAgencyReport({ ranked, label, currency, money }) {
  const total = ranked.reduce((s, a) => s + a.total, 0);
  const pending = ranked.reduce((s, a) => s + a.pending, 0);
  const tours = ranked.reduce((s, a) => s + a.tours, 0);
  const rated = ranked.filter((a) => a.delays && a.delays.length >= 2);
  const fastest = rated.reduce((b, a) => (!b || a.avgDelay < b.avgDelay ? a : b), null);
  const slowest = rated.reduce((b, a) => (!b || a.avgDelay > b.avgDelay ? a : b), null);
  const pod = (a, cls) => (a ? `<div class="pod ${cls}"><div class="m">${a.medal}</div><b>${esc(a.name)}</b><strong>${esc(money(a.total, currency))}</strong><em>${a.score} puan · ${a.tours} tur · %${Math.round(a.collectRate * 100)} tahsil</em></div>` : '<div></div>');
  const printed = new Date().toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const html = `<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><title>Rehberlik Muhasebe — Acenta raporu</title>
<style>${BASE_CSS}${AGENCY_CSS}</style></head><body>
  <div class="head"><div><small>REHBERLİK MUHASEBE · ACENTA RAPORU</small><h1>${esc(label)}</h1></div>
  <div class="meta">${ranked.length} acenta · ${tours} tur<br>Para birimi: ${esc(currency)}</div></div>
  <div class="kpis">
    <div class="kpi"><span>💵 Toplam gelir</span><b>${esc(money(total, currency))}</b></div>
    <div class="kpi"><span>⚡ En hızlı ödeyen</span><b>${fastest ? esc(fastest.name) : "—"}</b><em>${fastest ? dayTxtA(fastest.avgDelay) : "Yeterli veri yok"}</em></div>
    <div class="kpi"><span>🐢 En geç ödeyen</span><b>${slowest && slowest !== fastest ? esc(slowest.name) : "—"}</b><em>${slowest && slowest !== fastest ? dayTxtA(slowest.avgDelay) : "Yeterli veri yok"}</em></div>
    <div class="kpi"><span>⏳ Bekleyen tahsilat</span><b>${esc(money(pending, currency))}</b></div>
  </div>
  <div class="card section"><h2>En iyi 3 acenta</h2><div class="podium">${pod(ranked[1], "")}${pod(ranked[0], "first")}${pod(ranked[2], "")}</div></div>
  <div class="card section"><h2>Tam sıralama</h2>${agencyTable(ranked, money, currency, true)}
    <p style="color:#9ca3af;font-size:9px;margin:8px 0 0">Puan: getirdiği gelir %50 · tahsil oranı %25 · ödeme hızı %25. Ödeme süresi tahminidir; kaydın “Ödendi” yapıldığı zamana göre hesaplanır.</p></div>
  <div class="foot"><span>Rehberlik Muhasebe</span><span>Oluşturulma: ${esc(printed)}</span></div>
</body></html>`;
  printHtml(html, "Muhasebe-Acenta-Raporu");
}

/**
 * Prints a complete HTML document. In the Android app the native bridge renders
 * it with the system print service (Save as PDF / share); in browsers a hidden
 * iframe opens the print dialog.
 */
export function printHtml(html, title = "Rapor") {
  if (window.AndroidAuth?.printHtml) {
    try { window.AndroidAuth.printHtml(String(title), html); return; } catch { /* fall back to the browser path */ }
  }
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

const ASSET = { deposit: "#1ea4dc", fund: "#7c5cf0", earned: "#1ea4dc", left: "#7c5cf0", tax: "#e0457b" };
const ASSET_CSS = `
  .head.assets{background:linear-gradient(135deg,#3b2fa8,#7c5cf0 55%,#1ea4dc)}
  .grid2.even{grid-template-columns:1fr 1fr}
  .facts{display:grid;grid-template-columns:1fr 1fr;gap:6px 14px;margin:0}
  .facts div{display:flex;justify-content:space-between;gap:8px;padding:5px 0;border-bottom:1px solid #f1f2f4}
  .facts dt{color:#6b7280;font-size:10px}.facts dd{margin:0;font-weight:700;font-size:10.5px;text-align:right;font-variant-numeric:tabular-nums}
  .bank{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px}
  .bank b{font-size:14px}.bank span{color:#6b7280;font-size:10px}
  .progress{height:7px;border-radius:99px;background:#eef0f3;overflow:hidden;margin:6px 0 4px}
  .progress i{display:block;height:100%;border-radius:inherit;background:linear-gradient(90deg,#1ea4dc,#16a34a)}
  .muted{color:#6b7280;font-size:9.5px}
  .donut li span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
  .up{color:#15803d}.down{color:#b91c1c}
  .pill.buy{background:#e7f7ee;color:#15803d}.pill.sell{background:#fdecef;color:#b91c1c}.pill.adj{background:#eef0f3;color:#374151}
`;

function accrualBars(deposit, money) {
  const days = Number(deposit.days) || 0;
  if (!days || !deposit.startDate) return `<p class="empty">Vade bilgisi yok.</p>`;
  const step = days <= 120 ? 7 : 30, list = [];
  for (let end = Math.min(step, days); ; end = Math.min(end + step, days)) { list.push(end); if (end >= days) break; }
  const w = 330, h = 150, padL = 40, padB = 20, padT = 10, innerW = w - padL - 6, innerH = h - padB - padT;
  const max = (deposit.dailyNet * days) * 1.1 || 1, slot = innerW / list.length, bw = Math.max(4, Math.min(26, slot * 0.6));
  const y = (v) => padT + innerH - (v / max) * innerH;
  let out = `<svg viewBox="0 0 ${w} ${h}" class="chart">`;
  [0, 0.5, 1].forEach((f) => { const v = (max / 1.1) * f; out += `<line x1="${padL}" x2="${w - 6}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${padL - 5}" y="${y(v) + 3}" text-anchor="end" class="axis">${esc(compact(v))}</text>`; });
  const every = Math.max(1, Math.ceil(list.length / 6));
  list.forEach((end, i) => {
    const v = deposit.dailyNet * end, cx = padL + slot * (i + 0.5), future = end - step >= deposit.elapsedDays;
    out += `<rect x="${cx - bw / 2}" y="${y(v)}" width="${bw}" height="${padT + innerH - y(v)}" rx="2" fill="${ASSET.deposit}" fill-opacity="${future ? 0.25 : 0.95}"><title>${esc(money(v))}</title></rect>`;
    if (i % every === 0 || i === list.length - 1) {
      const [yy, mm, dd] = String(deposit.startDate).split("-").map(Number);
      const d = new Date(yy, mm - 1, dd + end);
      out += `<text x="${cx}" y="${h - 5}" text-anchor="middle" class="axis">${esc(d.toLocaleDateString("tr-TR", { day: "numeric", month: "short" }))}</text>`;
    }
  });
  return `${out}</svg><div class="legend"><span><i style="background:${ASSET.deposit}"></i>Gerçekleşen</span><span><i style="background:${ASSET.deposit};opacity:.3"></i>Tahmini</span></div>`;
}

function plainDonut(parts, money, centerLabel) {
  const total = parts.reduce((s, p) => s + Math.max(0, p.value), 0);
  const r = 52, C = 2 * Math.PI * r;
  let offset = 0, arcs = "";
  parts.forEach((p) => {
    if (!total || p.value <= 0) return;
    const len = (p.value / total) * C;
    arcs += `<circle cx="70" cy="70" r="${r}" fill="none" stroke="${p.color}" stroke-width="18" stroke-dasharray="${Math.max(0.01, len - 2)} ${C}" stroke-dashoffset="${-offset}" transform="rotate(-90 70 70)"/>`;
    offset += len;
  });
  const lead = parts.reduce((a, b) => (b.value > a.value ? b : a), parts[0]);
  const legend = parts.map((p) => `<li><i style="background:${p.color}"></i><span>${p.emoji} ${esc(p.label)}</span><b>${esc(money(p.value))}</b><em>${total ? Math.round((p.value / total) * 100) : 0}%</em></li>`).join("");
  return `<div class="donut"><svg viewBox="0 0 140 140"><circle cx="70" cy="70" r="${r}" fill="none" stroke="#eef0f3" stroke-width="18"/>${arcs}<text x="70" y="66" text-anchor="middle" class="dk">${esc(centerLabel || lead.label)}</text><text x="70" y="84" text-anchor="middle" class="dv">%${total ? Math.round((lead.value / total) * 100) : 0}</text></svg><ul>${legend}</ul></div>`;
}

/**
 * Varlıklar monthly report (A4). deposit = deriveDeposit() output,
 * fund = applyFundTransactions() output, fundTotal = current fund value (TL).
 */
export function printAssetReport({ month, monthLabel, deposit, fund, fundTotal, transactions, bought, sold, money, num, fmtDate }) {
  const fundCost = fund.units * fund.averagePrice;
  const fundValue = Number.isFinite(fundTotal) && fundTotal > 0 ? fundTotal : fundCost;
  const fundProfit = fundValue - fundCost;
  const fundReturn = fundCost ? (fundProfit / fundCost) * 100 : 0;
  const total = deposit.currentTotal + fundValue;
  const progress = deposit.days ? Math.min(100, (deposit.elapsedDays / deposit.days) * 100) : 0;
  const daysLeft = Math.max(0, deposit.days - deposit.elapsedDays);
  const sign = (v) => (v >= 0 ? "+" : "");
  const printed = new Date().toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const typeName = (t) => (t === "buy" ? "Alım" : t === "sell" ? "Satım" : "Portföy ayarı");
  const typeClass = (t) => (t === "buy" ? "buy" : t === "sell" ? "sell" : "adj");
  const rows = [...transactions].sort((a, b) => String(a.date).localeCompare(String(b.date))).map((r) => {
    const units = Number(r.units) || 0, price = Number(r.price) || 0;
    return `<tr><td>${esc(fmtDate(r.date))}</td><td><span class="pill ${typeClass(r.type)}">${typeName(r.type)}</span></td><td class="num">${esc(num(units, 3))}</td><td class="num">${esc(num(price, 6))} TL</td><td class="num">${esc(money(units * price))}</td></tr>`;
  }).join("");

  const html = `<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><title>Varlık raporu — ${esc(monthLabel)}</title>
<style>${BASE_CSS}${ASSET_CSS}</style></head><body>
  <div class="head assets"><div><small>REHBERLİK MUHASEBE · VARLIK RAPORU</small><h1>${esc(monthLabel)}</h1></div>
  <div class="meta">Mevduat + fon<br>${esc(deposit.bank || "")} · ${esc(fund.fundCode || "ALE")}</div></div>
  <div class="kpis">
    <div class="kpi net"><span>💰 Toplam varlık</span><b>${esc(money(total))}</b><em>Bugünkü değer</em></div>
    <div class="kpi"><span>🏦 Mevduat</span><b>${esc(money(deposit.currentTotal))}</b><em>+${esc(money(deposit.accruedNet))} birikmiş</em></div>
    <div class="kpi"><span>📈 Fon</span><b>${esc(money(fundValue))}</b><em>${esc(num(fund.units, 3))} adet</em></div>
    <div class="kpi"><span>${fundProfit >= 0 ? "✅" : "🔻"} Fon kâr / zarar</span><b class="${fundProfit >= 0 ? "up" : "down"}">${sign(fundProfit)}${esc(money(fundProfit))}</b><em>Maliyete göre ${sign(fundReturn)}%${esc(num(fundReturn, 2))}</em></div>
  </div>
  <div class="grid2 even section">
    <div class="card"><h2>Varlık dağılımı</h2>${plainDonut([
      { label: "Mevduat", emoji: "🏦", value: deposit.currentTotal, color: ASSET.deposit },
      { label: "Fon", emoji: "📈", value: fundValue, color: ASSET.fund },
    ], money)}</div>
    <div class="card"><h2>Faiz dağılımı</h2>${plainDonut([
      { label: "Kazanılan", emoji: "✅", value: Math.max(0, deposit.accruedNet), color: ASSET.earned },
      { label: "Kalan", emoji: "⏳", value: Math.max(0, deposit.netInterest - deposit.accruedNet), color: ASSET.left },
      { label: "Stopaj", emoji: "🧾", value: Math.max(0, deposit.withholding), color: ASSET.tax },
    ], money, "Kazanılan")}</div>
  </div>
  <div class="grid2 even section">
    <div class="card"><h2>Mevduat</h2>
      <div class="bank"><b>${esc(deposit.bank || "Mevduat")}</b><span>%${esc(num(deposit.annualRate, 2))} yıllık brüt</span></div>
      <div class="progress"><i style="width:${progress.toFixed(1)}%"></i></div>
      <div class="muted">${esc(fmtDate(deposit.startDate))} – ${esc(fmtDate(deposit.endDate))} · ${deposit.elapsedDays}/${deposit.days} gün · ${daysLeft ? `${daysLeft} gün kaldı` : "vade doldu"}</div>
      <dl class="facts" style="margin-top:8px">
        <div><dt>Ana para</dt><dd>${esc(money(deposit.principal))}</dd></div>
        <div><dt>Günlük net faiz</dt><dd>${esc(money(deposit.dailyNet))}</dd></div>
        <div><dt>Birikmiş net faiz</dt><dd class="up">+${esc(money(deposit.accruedNet))}</dd></div>
        <div><dt>Vade sonu net faiz</dt><dd>${esc(money(deposit.netInterest))}</dd></div>
        <div><dt>Stopaj</dt><dd>${esc(money(deposit.withholding))} · %${esc(num(deposit.withholdingRate, 1))}</dd></div>
        <div><dt>Net vade sonu</dt><dd>${esc(money(deposit.netEnd))}</dd></div>
      </dl></div>
    <div class="card"><h2>Birikim takvimi</h2>${accrualBars(deposit, money)}</div>
  </div>
  <div class="card section"><h2>Fon pozisyonu · ${esc(fund.fundCode || "ALE")}</h2>
    <dl class="facts">
      <div><dt>Fon adedi</dt><dd>${esc(num(fund.units, 3))}</dd></div>
      <div><dt>Ortalama maliyet</dt><dd>${esc(num(fund.averagePrice, 6))} TL</dd></div>
      <div><dt>Toplam maliyet</dt><dd>${esc(money(fundCost))}</dd></div>
      <div><dt>Güncel değer</dt><dd>${esc(money(fundValue))}</dd></div>
      <div><dt>Bu ay alım</dt><dd>${esc(money(bought))}</dd></div>
      <div><dt>Bu ay satım</dt><dd>${esc(money(sold))}</dd></div>
    </dl></div>
  <div class="card section"><h2>${esc(monthLabel)} fon hareketleri</h2>
    ${rows ? `<table><thead><tr><th>Tarih</th><th>İşlem</th><th class="num">Adet</th><th class="num">Fiyat</th><th class="num">Tutar</th></tr></thead><tbody>${rows}</tbody></table>` : `<p class="empty">Bu ay fon hareketi yok.</p>`}
  </div>
  <div class="foot"><span>Rehberlik Muhasebe · Varlıklar</span><span>Oluşturulma: ${esc(printed)}</span></div>
</body></html>`;
  printHtml(html, `Varliklar-${month}`);
}

// ---- Season report ---------------------------------------------------------
function monthBars(months) {
  const w = 680, h = 210, padL = 44, padB = 26, padT = 12;
  const max = Math.max(1, ...months.map((m) => Math.max(m.income, m.expense)));
  const innerW = w - padL - 8, innerH = h - padB - padT;
  const slot = innerW / Math.max(1, months.length), bw = Math.max(4, Math.min(20, slot / 2 - 4));
  const y = (v) => padT + innerH - (v / max) * innerH;
  let out = `<svg viewBox="0 0 ${w} ${h}" class="chart">`;
  [0, 0.5, 1].forEach((f) => { const t = f * max; out += `<line x1="${padL}" x2="${w - 8}" y1="${y(t)}" y2="${y(t)}" class="grid"/><text x="${padL - 6}" y="${y(t) + 4}" text-anchor="end" class="axis">${esc(compact(t))}</text>`; });
  months.forEach((m, i) => {
    const cx = padL + slot * i + slot / 2;
    if (m.income) out += `<rect x="${cx - bw - 1}" y="${y(m.income)}" width="${bw}" height="${padT + innerH - y(m.income)}" rx="3" fill="${CAT.income}"/>`;
    if (m.expense) out += `<rect x="${cx + 1}" y="${y(m.expense)}" width="${bw}" height="${padT + innerH - y(m.expense)}" rx="3" fill="${CAT.expense}"/>`;
    out += `<text x="${cx}" y="${h - 8}" text-anchor="middle" class="axis">${esc(m.short)}</text>`;
  });
  return `${out}</svg>`;
}

export function printSeasonReport({ months, totals: t, agencies, currency, money }) {
  const first = months[0], last = months[months.length - 1];
  const title = first && last ? `${first.label} – ${last.label}` : "Sezon";
  const pctTxt = (n) => (n === null ? "—" : Math.abs(n) < 0.5 ? "≈ %0" : `${n >= 0 ? "▲" : "▼"} %${Math.abs(Math.round(n))}`);
  const monthRows = months.map((m) => `<tr><td>${esc(m.label)}</td><td class="num">${esc(money(m.income, currency))}</td><td class="num">${esc(money(m.expense, currency))}</td><td class="num" style="color:${m.net < 0 ? "#be123c" : "#111827"}">${esc(money(m.net, currency))}</td><td class="num">${m.tourCount}</td><td class="num" style="color:${m.change === null ? "#9ca3af" : m.change >= 0 ? "#15803d" : "#be123c"}">${pctTxt(m.change)}</td></tr>`).join("");
  const colors = [CAT.income, CAT.tips, CAT.commission, CAT.expense, "#9ca3af"];
  const top = agencies.slice(0, 4), rest = agencies.slice(4);
  const parts = [...top.map((a, i) => ({ label: a.name, emoji: "", value: a.total, color: colors[i] })), ...(rest.length ? [{ label: `Diğer (${rest.length})`, emoji: "", value: rest.reduce((s, a) => s + a.total, 0), color: colors[4] }] : [])];
  const dayTxt = (d) => (d === null ? "—" : `~${Math.round(d)} gün`);
  const agencyRows = agencies.map((a, i) => `<tr><td>${i + 1}. ${esc(a.name)}</td><td class="num">${esc(money(a.total, currency))}</td><td class="num">%${Math.round(a.share * 100)}</td><td class="num">${a.tours}</td><td class="num">${a.tours ? esc(money(a.perTour, currency)) : "—"}</td><td class="num">${dayTxt(a.avgDelay)}</td><td class="num">${a.pending > 0 ? `<span class="pill wait">${esc(money(a.pending, currency))}</span>` : `<span class="pill ok">Yok</span>`}</td></tr>`).join("");
  const printed = new Date().toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const html = `<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><title>Rehberlik Muhasebe — Sezon raporu</title>
<style>${BASE_CSS}
  .kpis.six{grid-template-columns:repeat(3,1fr)}
  .hl{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}
  .hl div{border:1px solid #e9ebef;border-radius:12px;padding:10px 12px}.hl span{display:block;font-size:10px;color:#6b7280;font-weight:600}.hl b{display:block;font-size:14px;margin-top:3px}.hl em{font-style:normal;font-size:10px;color:#6b7280}
  .page2{break-before:page}
</style></head><body>
  <div class="head"><div><small>REHBERLİK MUHASEBE · SEZON RAPORU</small><h1>${esc(title)}</h1></div>
  <div class="meta">${t.tourCount} tur · ${t.records} kayıt · ${t.activeMonths} aktif ay<br>Para birimi: ${esc(currency)}</div></div>
  <div class="kpis six">
    <div class="kpi"><span>💵 Sezon geliri</span><b>${esc(money(t.income, currency))}</b></div>
    <div class="kpi"><span>🧾 Masraf</span><b>${esc(money(t.expense, currency))}</b></div>
    <div class="kpi net"><span>✅ Net</span><b>${esc(money(t.net, currency))}</b><em>Kâr marjı %${t.margin}</em></div>
    <div class="kpi"><span>🚌 Tur</span><b>${t.tourCount}</b><em>Tur başı ${esc(money(t.perTour, currency))}</em></div>
    <div class="kpi"><span>🪙 Bahşiş + 🤝 komisyon</span><b>${esc(money(t.tips + t.commission, currency))}</b></div>
    <div class="kpi"><span>⏳ Bekleyen tahsilat</span><b>${esc(money(t.pending, currency))}</b></div>
  </div>
  <div class="card section"><h2>Aylara göre gelir ve masraf</h2>${monthBars(months)}
    <div class="legend"><span><i style="background:${CAT.income}"></i>Gelir</span><span><i style="background:${CAT.expense}"></i>Masraf</span></div>
    <div class="hl">${t.best ? `<div><span>🏆 En iyi ay</span><b>${esc(t.best.label)}</b><em>${esc(money(t.best.net, currency))} net · ${t.best.tourCount} tur</em></div>` : ""}${t.worst && t.worst.key !== t.best?.key ? `<div><span>📉 En zayıf ay</span><b>${esc(t.worst.label)}</b><em>${esc(money(t.worst.net, currency))} net · ${t.worst.tourCount} tur</em></div>` : ""}</div>
  </div>
  <div class="card section"><h2>Ay ay karşılaştırma</h2>
    <table><thead><tr><th>Ay</th><th class="num">Gelir</th><th class="num">Masraf</th><th class="num">Net</th><th class="num">Tur</th><th class="num">Önceki aya göre</th></tr></thead><tbody>${monthRows}</tbody></table>
  </div>
  ${agencies.length ? `<div class="page2">
    <div class="card section"><h2>Gelir payı (acentalar)</h2>${donut(parts, money, currency)}</div>
    <div class="card section"><h2>Acenta performansı</h2>
      <table><thead><tr><th>Acenta</th><th class="num">Gelir</th><th class="num">Pay</th><th class="num">Tur</th><th class="num">Tur başı</th><th class="num">Ödeme</th><th class="num">Bekleyen</th></tr></thead><tbody>${agencyRows}</tbody></table>
      <p style="color:#9ca3af;font-size:9px;margin:8px 0 0">Ödeme süresi tahminidir; kaydın “Ödendi” yapıldığı zamana göre hesaplanır.</p></div>
  </div>` : ""}
  <div class="foot"><span>Rehberlik Muhasebe</span><span>Oluşturulma: ${esc(printed)}</span></div>
</body></html>`;
  printHtml(html, "Muhasebe-Sezon-Raporu");
}

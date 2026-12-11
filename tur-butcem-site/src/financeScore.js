// Finance score (0–100) built from the same numbers as the income balance on
// the dashboard: net / income margin, how much of the income is collected and
// whether pending payments are overdue. Every point can be explained.
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const finite = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);

export function financeScore({ income = 0, expense = 0, pending = 0, overdue = 0 } = {}) {
  const inc = Math.max(0, finite(income));
  const exp = Math.max(0, finite(expense));
  const pend = Math.max(0, finite(pending));
  const late = clamp(finite(overdue), 0, pend);
  const net = inc - exp;
  const margin = inc > 0 ? net / inc : 0;
  const collected = inc + pend > 0 ? inc / (inc + pend) : 0;
  const onTime = pend > 0 ? 1 - late / pend : 1;

  const parts = [
    { key: 'margin', label: 'Gelir dengesi', max: 50, points: Math.round(clamp(margin / 0.8, 0, 1) * 50), detail: inc > 0 ? `Net / gelir oranı %${Math.round(margin * 100)}` : 'Henüz gelir yok' },
    { key: 'collect', label: 'Tahsilat oranı', max: 30, points: Math.round(clamp(collected, 0, 1) * 30), detail: `Gelirin %${Math.round(collected * 100)} tahsil edildi` },
    { key: 'ontime', label: 'Vade düzeni', max: 20, points: Math.round(clamp(onTime, 0, 1) * 20), detail: pend > 0 ? `Bekleyenin %${Math.round((1 - onTime) * 100)} vadesi geçmiş` : 'Bekleyen ödeme yok' },
  ];
  const score = inc > 0 ? clamp(parts.reduce((sum, part) => sum + part.points, 0), 0, 100) : 0;
  const message = inc <= 0 ? 'Henüz tahsil edilmiş gelir yok.'
    : score >= 80 ? 'Gelir dengen çok güçlü.'
    : score >= 60 ? 'Gelir dengen sağlıklı.'
    : score >= 40 ? 'Dengede iyileştirme alanı var.'
    : 'Gelir dengesi zayıf; giderleri ve bekleyenleri gözden geçir.';
  const tip = inc <= 0 ? 'İlk tahsilatını kaydettiğinde skor hesaplanır.'
    : parts[0].points < 30 ? 'Giderlerin gelire oranı yüksek; masrafları gözden geçir.'
    : parts[1].points < 20 ? 'Bekleyen alacakları tahsil etmek skoru en hızlı yükseltir.'
    : parts[2].points < 14 ? 'Vadesi geçmiş ödemeleri takip et.'
    : 'Düzenli takibe devam et.';
  return { score, parts, net, margin, message, tip };
}

// 2027 台灣 ETF 存股配息「二代健保 2.11% 避稅張數」＆ 54C 實領計算引擎（純本機、MIT）
export const NHI_RATE = 0.0211;
export const NHI_THRESHOLD = 20000;
export const NHI_CAP_BASE = 10000000;
export const DIVIDEND_CREDIT_RATE = 0.085;
export const DIVIDEND_CREDIT_CAP = 80000;

export const ETF_PRESETS = [
  {
    id: 'q_high_div_a',
    label: '季配高股息範例（如 00878 / 00919 類）',
    freqPerYear: 4,
    dividendPerShare: 0.55,
    ratio54cPct: 45,
    sharePrice: 22.5,
    sharesLots: 50,
    note: '範例數據：季配息且含收益平準金／資本利得，實際請依投信當期公告調整。',
  },
  {
    id: 'q_high_div_b',
    label: '季配高配息範例（如 0056 / 00713 類）',
    freqPerYear: 4,
    dividendPerShare: 0.86,
    ratio54cPct: 55,
    sharePrice: 36.5,
    sharesLots: 40,
    note: '範例數據：單次每股配息較高，建議留意 54C 佔比與單次 2 萬元門檻。',
  },
  {
    id: 'm_high_div',
    label: '月配高股息範例（如 00929 類）',
    freqPerYear: 12,
    dividendPerShare: 0.11,
    ratio54cPct: 65,
    sharePrice: 18.5,
    sharesLots: 100,
    note: '範例數據：一年拆成 12 次發放，單次 54C 門檻更寬鬆，但跨行匯費 10 元會收 12 次。',
  },
  {
    id: 's_market_cap',
    label: '半年配市值型範例（如 0050 / 006208 類）',
    freqPerYear: 2,
    dividendPerShare: 1.2,
    ratio54cPct: 85,
    sharePrice: 48.0,
    sharesLots: 20,
    note: '範例數據：半年配發放次數少且 54C 佔比偏高，較容易觸及單次 2 萬元門檻。',
  },
  {
    id: 'y_stock',
    label: '年配金融／存股個股（100% 皆為 54C）',
    freqPerYear: 1,
    dividendPerShare: 1.4,
    ratio54cPct: 100,
    sharePrice: 28.0,
    sharesLots: 15,
    note: '個股現金股利 100% 屬 54C 股利所得，無收益平準金免稅緩衝。',
  },
  {
    id: 'q_us_bond',
    label: '海外債券 ETF 範例（境內 54C = 0%）',
    freqPerYear: 4,
    dividendPerShare: 0.35,
    ratio54cPct: 0,
    sharePrice: 30.0,
    sharesLots: 100,
    note: '純海外債券 ETF 配息屬海外所得，非境內 54C 股利，免課 2.11% 二代健保補充保費。',
  },
];

export function computeNhiFee(taxable54c) {
  const base = Math.max(0, Math.round(Number(taxable54c) || 0));
  if (base < NHI_THRESHOLD) return 0;
  const capped = Math.min(base, NHI_CAP_BASE);
  return Math.round(capped * NHI_RATE);
}

export function calculateEtfDividend({
  sharesLots = 0,
  oddShares = 0,
  dividendPerShare = 0,
  ratio54cPct = 100,
  freqPerYear = 4,
  sharePrice = 0,
  bankFeePerPayout = 10,
} = {}) {
  const lots = Math.max(0, Math.floor(Number(sharesLots) || 0));
  const odd = Math.max(0, Math.floor(Number(oddShares) || 0));
  const dps = Math.max(0, Number(dividendPerShare) || 0);
  const ratio54c = Math.min(100, Math.max(0, Number(ratio54cPct) || 0));
  const freq = Math.min(12, Math.max(1, Math.floor(Number(freqPerYear) || 4)));
  const price = Math.max(0, Number(sharePrice) || 0);
  const bankFee = Math.max(0, Math.round(Number(bankFeePerPayout) || 0));

  const totalShares = lots * 1000 + odd;
  const grossPerPayout = Math.round(totalShares * dps);
  const taxable54cPerPayout = Math.round(grossPerPayout * (ratio54c / 100));
  const exemptPerPayout = Math.max(0, grossPerPayout - taxable54cPerPayout);

  const nhiPerPayout = computeNhiFee(taxable54cPerPayout);
  const triggersNhi = nhiPerPayout > 0;
  const effectiveBankFee = grossPerPayout > 0 ? Math.min(bankFee, grossPerPayout) : 0;
  const netPerPayout = Math.max(0, grossPerPayout - nhiPerPayout - effectiveBankFee);

  // Safe max shares without triggering NT$20,000 (keep taxable54c <= 19,999)
  const taxablePerShareActual = dps * (ratio54c / 100);
  const maxSafeSharesActual =
    taxablePerShareActual > 0 ? Math.floor((NHI_THRESHOLD - 0.5) / taxablePerShareActual) : Infinity;
  const maxSafeLotsActual = Number.isFinite(maxSafeSharesActual) ? Math.floor(maxSafeSharesActual / 1000) : Infinity;
  const maxSafeOddActual = Number.isFinite(maxSafeSharesActual) ? maxSafeSharesActual % 1000 : 0;

  // Conservative safe max assuming 54C jumps to 100%
  const maxSafeShares100 = dps > 0 ? Math.floor((NHI_THRESHOLD - 0.5) / dps) : Infinity;
  const maxSafeLots100 = Number.isFinite(maxSafeShares100) ? Math.floor(maxSafeShares100 / 1000) : Infinity;

  const headroom54c = triggersNhi ? 0 : Math.max(0, NHI_THRESHOLD - 1 - taxable54cPerPayout);
  const thresholdProgressPct = Math.min(100, Math.round((taxable54cPerPayout / NHI_THRESHOLD) * 100));

  // Cliff preview: compare safe max lots vs safe max lots + 1
  let cliffPreview = null;
  if (Number.isFinite(maxSafeLotsActual) && maxSafeLotsActual >= 0 && dps > 0) {
    const safeGross = Math.round(maxSafeLotsActual * 1000 * dps);
    const safeTaxable = Math.round(safeGross * (ratio54c / 100));
    const safeNhi = computeNhiFee(safeTaxable);
    const safeNet = Math.max(0, safeGross - safeNhi - (safeGross > 0 ? effectiveBankFee : 0));

    const overLots = maxSafeLotsActual + 1;
    const overGross = Math.round(overLots * 1000 * dps);
    const overTaxable = Math.round(overGross * (ratio54c / 100));
    const overNhi = computeNhiFee(overTaxable);
    const overNet = Math.max(0, overGross - overNhi - (overGross > 0 ? effectiveBankFee : 0));

    cliffPreview = {
      safeLots: maxSafeLotsActual,
      safeNet,
      overLots,
      overNhi,
      overNet,
      netDeltaOnExtraLot: overNet - safeNet,
    };
  }

  // Annual summary
  const annualGross = grossPerPayout * freq;
  const annual54c = taxable54cPerPayout * freq;
  const annualExempt = exemptPerPayout * freq;
  const annualNhi = nhiPerPayout * freq;
  const annualBankFee = effectiveBankFee * freq;
  const annualNet = netPerPayout * freq;

  const estimatedCost = Math.round(totalShares * price);
  const grossYieldPct = estimatedCost > 0 ? Number(((annualGross / estimatedCost) * 100).toFixed(2)) : 0;
  const netYieldPct = estimatedCost > 0 ? Number(((annualNet / estimatedCost) * 100).toFixed(2)) : 0;

  // Taiwan 8.5% dividend tax credit (capped at NT$80,000, applies ONLY to 54C!)
  const dividendTaxCredit85 = Math.min(Math.round(annual54c * DIVIDEND_CREDIT_RATE), DIVIDEND_CREDIT_CAP);

  // Split strategy: split exact same holding evenly across 3 different ETFs (e.g. 3 staggered quarterly ETFs)
  const split3TaxablePerPayout = Math.round(taxable54cPerPayout / 3);
  const split3NhiPerPayoutEach = computeNhiFee(split3TaxablePerPayout);
  const split3AnnualNhi = split3NhiPerPayoutEach * 3 * freq;
  const split3AnnualNhiSaved = Math.max(0, annualNhi - split3AnnualNhi);

  return {
    totalShares,
    lots,
    odd,
    freq,
    ratio54c,
    grossPerPayout,
    taxable54cPerPayout,
    exemptPerPayout,
    nhiPerPayout,
    triggersNhi,
    effectiveBankFee,
    netPerPayout,
    maxSafeSharesActual,
    maxSafeLotsActual,
    maxSafeOddActual,
    maxSafeShares100,
    maxSafeLots100,
    headroom54c,
    thresholdProgressPct,
    cliffPreview,
    annualGross,
    annual54c,
    annualExempt,
    annualNhi,
    annualBankFee,
    annualNet,
    estimatedCost,
    grossYieldPct,
    netYieldPct,
    dividendTaxCredit85,
    split3AnnualNhi,
    split3AnnualNhiSaved,
  };
}

export function buildShareSummary(res, title = '我的 ETF 配息健檢') {
  const fmt = (n) => Number(n || 0).toLocaleString('zh-TW');
  const safeActualText = Number.isFinite(res.maxSafeLotsActual)
    ? `${fmt(res.maxSafeLotsActual)} 張 ${res.maxSafeOddActual} 股`
    : '無上限（免扣 54C）';
  const safe100Text = Number.isFinite(res.maxSafeLots100) ? `${fmt(res.maxSafeLots100)} 張` : '無上限';

  return [
    `【${title}｜2027 ETF 二代健保 2.11% 試算】`,
    `• 持有股數：${fmt(res.lots)} 張 ${res.odd} 股（年配 ${res.freq} 次｜54C 佔比 ${res.ratio54c}%）`,
    `• 單次配息總額：NT$${fmt(res.grossPerPayout)}（應計 54C：NT$${fmt(res.taxable54cPerPayout)}／免稅平準金與資本利得：NT$${fmt(res.exemptPerPayout)}）`,
    `• 單次二代健保 (2.11%)：NT$${fmt(res.nhiPerPayout)}（${res.triggersNhi ? '⚠️ 已達 2 萬門檻' : `✅ 安全，離 2 萬門檻還差 NT$${fmt(res.headroom54c)}`}）`,
    `• 單次實領現金：NT$${fmt(res.netPerPayout)}（扣匯費 NT$${fmt(res.effectiveBankFee)}）`,
    `• 免扣二代健保安全上限：依 54C 估最多 ${safeActualText}｜若 54C 跳 100% 保守上限 ${safe100Text}`,
    `• 全年實領：NT$${fmt(res.annualNet)}｜54C 股利 8.5% 抵減額約 NT$${fmt(res.dividendTaxCredit85)}`,
    res.split3AnnualNhiSaved > 0
      ? `• 拆成 3 檔不同除息月 ETF 可省全年二代健保：NT$${fmt(res.split3AnnualNhiSaved)}`
      : '',
    `免費純本機試算工具：https://wei1212wei.github.io/tw-etf-dividend-calc/`,
  ]
    .filter(Boolean)
    .join('\n');
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { computeNhiFee, calculateEtfDividend, buildShareSummary } from './calc.js';

test('computeNhiFee enforces NT$20,000 cliff threshold and NT$10M cap', () => {
  assert.equal(computeNhiFee(0), 0);
  assert.equal(computeNhiFee(19999), 0);
  assert.equal(computeNhiFee(20000), 422);
  assert.equal(computeNhiFee(50000), 1055);
  assert.equal(computeNhiFee(12000000), 211000);
});

test('54C ratio exemption avoids NHI when total payout exceeds 20,000 but 54C stays under 20,000', () => {
  // 30 lots * 1000 * 1.0 = 30,000 gross; 50% 54C = 15,000 (< 20,000) -> 0 NHI
  const res = calculateEtfDividend({
    sharesLots: 30,
    dividendPerShare: 1.0,
    ratio54cPct: 50,
    freqPerYear: 4,
    sharePrice: 25,
    bankFeePerPayout: 10,
  });
  assert.equal(res.grossPerPayout, 30000);
  assert.equal(res.taxable54cPerPayout, 15000);
  assert.equal(res.exemptPerPayout, 15000);
  assert.equal(res.triggersNhi, false);
  assert.equal(res.nhiPerPayout, 0);
  assert.equal(res.netPerPayout, 29990);
  assert.equal(res.maxSafeLotsActual, 39);
  assert.equal(res.maxSafeLots100, 19);
});

test('high-54C single ETF triggers NHI and 3-ETF split simulation quantifies annual savings', () => {
  // 50 lots * 1000 * 0.8 = 40,000 gross; 100% 54C -> triggers 844 NHI per payout (3,376/yr)
  // Splitting into 3 ETFs -> 13,333 per ETF (< 20,000) -> 0 NHI -> saves 3,376/yr
  const res = calculateEtfDividend({
    sharesLots: 50,
    dividendPerShare: 0.8,
    ratio54cPct: 100,
    freqPerYear: 4,
    sharePrice: 35,
    bankFeePerPayout: 0,
  });
  assert.equal(res.triggersNhi, true);
  assert.equal(res.nhiPerPayout, 844);
  assert.equal(res.annualNhi, 3376);
  assert.equal(res.split3AnnualNhi, 0);
  assert.equal(res.split3AnnualNhiSaved, 3376);
  assert.equal(res.dividendTaxCredit85, Math.round(160000 * 0.085));
});

test('overseas bond ETF with 0% domestic 54C never triggers NHI and generates clean share summary', () => {
  const res = calculateEtfDividend({
    sharesLots: 200,
    dividendPerShare: 0.35,
    ratio54cPct: 0,
    freqPerYear: 4,
    sharePrice: 30,
    bankFeePerPayout: 0,
  });
  assert.equal(res.grossPerPayout, 70000);
  assert.equal(res.taxable54cPerPayout, 0);
  assert.equal(res.nhiPerPayout, 0);
  assert.equal(res.maxSafeLotsActual, Infinity);
  const summary = buildShareSummary(res, '美債 ETF 試算');
  assert.ok(summary.includes('NT$70,000'));
  assert.ok(summary.includes('https://wei1212wei.github.io/tw-etf-dividend-calc/'));
});

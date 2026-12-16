import test from 'node:test';
import assert from 'node:assert/strict';
import { project, projectAll, normalize, solveExtraMonthly, solveRetireLater, summarize, DEFAULTS } from '../js/engine.js';

test('defaults project to the horizon with yearly rows', () => {
  const r = project(DEFAULTS, 'base');
  assert.equal(r.series[0].age, 30);
  assert.equal(r.series.at(-1).age, 90);
  assert.equal(r.series.length, 61);
});

test('cash scenario never beats base when growth > savings rate and surplus > 0', () => {
  const all = projectAll(DEFAULTS);
  assert.ok(all.base.atRetire > all.cash.atRetire);
  assert.ok(all.best.atRetire > all.base.atRetire);
});

test('money runs out when spending exceeds income with no assets', () => {
  const r = project({ ...DEFAULTS, income: 10000, expense: 20000, savings: 50000, invest: 0 }, 'base');
  assert.ok(r.runsOutAge !== null && r.runsOutAge < 31);
  assert.equal(r.series.at(-1).total, 0);
});

test('retirement spending reduces to retireSpendPct and pension helps', () => {
  const noPension = project({ ...DEFAULTS }, 'base');
  const withPension = project({ ...DEFAULTS, pension: 15000 }, 'base');
  assert.ok(withPension.atEnd > noPension.atEnd);
});

test('one-off goal lowers wealth from that age on', () => {
  const base = project(DEFAULTS, 'base');
  const goal = project({ ...DEFAULTS, goals: [{ age: 35, amount: 500000 }] }, 'base');
  const at34 = (r) => r.series.find((x) => x.age === 34).total;
  const at36 = (r) => r.series.find((x) => x.age === 36).total;
  assert.ok(Math.abs(at34(base) - at34(goal)) < 1);
  assert.ok(at36(base) - at36(goal) > 450000);
});

test('normalize clamps nonsense', () => {
  const n = normalize({ age: 50, retireAge: 40, endAge: 30, income: -5, growth: 'x' });
  assert.equal(n.retireAge, 51);
  assert.equal(n.endAge, 52);
  assert.equal(n.income, 0);
  assert.equal(n.growth, 0);
});

test('solveExtraMonthly returns 0 when plan already lasts, a positive multiple of 500 otherwise', () => {
  const ok = solveExtraMonthly({ ...DEFAULTS, income: 80000 });
  assert.equal(ok, 0);
  const tight = { ...DEFAULTS, income: 30000, expense: 28000, savings: 50000, invest: 0 };
  const need = solveExtraMonthly(tight);
  assert.ok(need > 0 && need % 500 === 0);
  assert.equal(project({ ...tight, extraMonthly: need }, 'base').runsOutAge, null);
});

test('solveRetireLater finds a delay or null', () => {
  const tight = { ...DEFAULTS, income: 30000, expense: 28000, savings: 50000, invest: 0 };
  const d = solveRetireLater(tight);
  assert.ok(d === null || d >= 1);
});

test('summarize exposes the three lastsTo values', () => {
  const s = summarize(DEFAULTS);
  assert.deepEqual(Object.keys(s.lastsTo), ['best', 'base', 'cash']);
  assert.ok('extraNeeded' in s && 'retireLater' in s);
});

test('engine is fast enough for live redraw (3 scenarios + solvers < 50 ms)', () => {
  const t0 = performance.now();
  summarize(DEFAULTS);
  assert.ok(performance.now() - t0 < 50);
});

import { loanTerms, FINANCE_KINDS, emptyFinance, financeComplete, cashflowAt } from '../js/engine.js';

test('loanTerms: flat vs reducing-balance, and zero down means a bigger loan', () => {
  const flat = loanTerms({ price: 800000, downPct: 15, ratePct: 2.5, years: 7, flat: true });
  assert.equal(Math.round(flat.down), 120000);
  assert.equal(flat.months, 84);
  assert.ok(Math.abs(flat.monthly - (680000 + 680000 * 0.025 * 7) / 84) < 0.01);
  const eff = loanTerms({ price: 3000000, downPct: 10, ratePct: 6, years: 30, flat: false });
  assert.ok(eff.monthly > 16000 && eff.monthly < 16300); // standard amortisation ≈ 16,189
  const noDown = loanTerms({ price: 3000000, downPct: 0, ratePct: 6, years: 30, flat: false });
  assert.ok(noDown.monthly > eff.monthly && noDown.totalInterest > eff.totalInterest);
  const cash = loanTerms({ price: 100000, downPct: 100, ratePct: 6, years: 5 });
  assert.equal(cash.monthly, 0);
});

test('a financed purchase costs more over the plan than a cash one, but hurts less at purchase time', () => {
  const base = { ...DEFAULTS, savings: 1500000 };
  const cash = project({ ...base, goals: [{ age: 40, amount: 1000000, label: 'car' }] }, 'base');
  const fin = project({ ...base, goals: [{ age: 40, amount: 1000000, label: 'car', finance: { downPct: 15, ratePct: 2.5, years: 7, flat: FINANCE_KINDS.car.flat } }] }, 'base');
  const at = (r, a) => r.series.find((x) => x.age === a).total;
  assert.ok(at(fin, 41) > at(cash, 41));          // right after buying, the financed path keeps more money
  assert.ok(at(fin, 60) < at(cash, 60));          // but interest means less money later on
});

test('existing installments drain money until they end', () => {
  const none = project(DEFAULTS, 'base');
  const loan = project({ ...DEFAULTS, loans: [{ label: 'car', monthly: 8000, monthsLeft: 36 }] }, 'base');
  const at = (r, a) => r.series.find((x) => x.age === a).total;
  const gap33 = at(none, 33) - at(loan, 33);
  const gap40 = at(none, 40) - at(loan, 40);
  assert.ok(gap33 > 8000 * 36 * 0.95);
  assert.ok(gap40 > gap33);                        // the gap keeps compounding, never shrinks
  assert.equal(loan.installmentNow, 8000);
});

test('an incomplete financed purchase has no effect until all three numbers are typed', () => {
  const plain = project(DEFAULTS, 'base');
  const half = project({ ...DEFAULTS, goals: [{ age: 40, amount: 1000000, kind: 'car', finance: { ...emptyFinance('car'), ratePct: 3 } }] }, 'base');
  assert.equal(half.atEnd, plain.atEnd);
  assert.equal(financeComplete(emptyFinance('home')), false);
  assert.equal(financeComplete({ downPct: 0, ratePct: 0, years: 5, flat: false }), true);
});

test('cash flow: salary growth, inflation and installments all reach the monthly figure', () => {
  const p = { ...DEFAULTS, loans: [{ label: 'car', monthly: 8000, monthsLeft: 24 }] };
  const now = cashflowAt(p, 30);
  assert.ok(Math.abs(now.net - (40000 - 25000 - 8000)) < 1);
  const later = cashflowAt(p, 59);
  assert.ok(later.salary > 40000 * Math.pow(1.03, 28) && later.salary < 40000 * Math.pow(1.03, 29.1));
  assert.ok(later.expense > 25000 * Math.pow(1.025, 28));
  assert.equal(later.installment, 0);
  const retired = cashflowAt(p, 60);
  assert.equal(retired.salary, 0);
  assert.ok(retired.net < 0);
});

test('extra saving is a spending cut, not extra income', () => {
  const a = cashflowAt({ ...DEFAULTS, extraMonthly: 5000 }, 30);
  assert.ok(Math.abs(a.net - (40000 - 20000)) < 1);
  assert.ok(Math.abs(a.expense - 20000) < 1);
  const noCut = project(DEFAULTS, 'base'), cut = project({ ...DEFAULTS, extraMonthly: 5000 }, 'base');
  assert.ok(cut.atRetire > noCut.atRetire);
  const tooMuch = cashflowAt({ ...DEFAULTS, extraMonthly: 99999 }, 30);
  assert.ok(Math.abs(tooMuch.expense) < 1); // cannot cut more than you spend
});

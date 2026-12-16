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

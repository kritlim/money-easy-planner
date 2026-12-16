// Money Easy Planner projection engine.
// Pure functions, no DOM. Runs in the browser (ES module) and in Node tests.
// All money is nominal baht unless stated. Rates are percent per year.

export const DEFAULTS = Object.freeze({
  // six basics
  age: 30,
  retireAge: 60,
  income: 40000,        // per month, today
  expense: 25000,       // per month, today
  savings: 200000,      // cash / deposit balance
  savingsRate: 1.5,     // % per year on cash
  invest: 100000,       // investment balance
  growth: 6,            // % per year expected on investments
  // detail (shown after the first chart)
  inflation: 2.5,       // % per year on expenses and pension
  salaryGrowth: 3,      // % per year on income while working
  retireSpendPct: 70,   // retirement spending as % of today's expense (then inflated)
  endAge: 90,           // plan horizon
  pension: 0,           // per month from retirement, today's baht
  extraMonthly: 0,      // extra saving per month while working, nominal
  goals: [],            // [{ age, amount, label, finance?: { downPct, ratePct, years, flat } }] big purchases, cash or financed
  loans: [],            // [{ label, monthly, monthsLeft }] installments already being paid today
});

// Purchase kinds only decide HOW interest is computed. No default numbers: the person types down payment, rate and term
// (later, a bank connection can supply its real rates). Car finance quotes a flat rate (interest on the full principal for
// the whole term); home loans and personal loans quote an effective (reducing-balance) rate.
export const FINANCE_KINDS = Object.freeze({
  home: { flat: false },
  car: { flat: true },
  other: { flat: false },
});
export const emptyFinance = (kind) => ({ downPct: null, ratePct: null, years: null, flat: !!FINANCE_KINDS[kind]?.flat });
export const financeComplete = (f) => !!f && [f.downPct, f.ratePct, f.years].every((v) => Number.isFinite(v)) && f.years > 0;

/** Loan arithmetic for one financed purchase. All amounts nominal baht. */
export function loanTerms({ price, downPct = 0, ratePct = 0, years = 1, flat = false }) {
  const down = Math.max(0, Math.min(100, downPct)) / 100 * price;
  const principal = Math.max(0, price - down);
  const months = Math.max(1, Math.round(years * 12));
  let monthly;
  if (principal <= 0) monthly = 0;
  else if (flat) monthly = (principal + principal * (ratePct / 100) * (months / 12)) / months;
  else {
    const r = ratePct / 100 / 12;
    monthly = r === 0 ? principal / months : (principal * r) / (1 - Math.pow(1 + r, -months));
  }
  const totalPaid = monthly * months;
  return { down, principal, months, monthly, totalPaid, totalInterest: Math.max(0, totalPaid - principal) };
}

export const SCENARIOS = Object.freeze(['best', 'base', 'cash']);

// Best case: investments earn this much more than the user's own estimate.
export const BEST_CASE_BONUS = 2;
// Best case keeps this many months of expenses in cash and invests the rest.
export const BUFFER_MONTHS = 6;

const monthly = (ratePct) => Math.pow(1 + ratePct / 100, 1 / 12);

export function normalize(raw) {
  const n = { ...DEFAULTS, ...(raw || {}) };
  const num = (v, d) => (Number.isFinite(+v) ? +v : d);
  n.age = clamp(Math.round(num(n.age, DEFAULTS.age)), 15, 80);
  n.retireAge = clamp(Math.round(num(n.retireAge, DEFAULTS.retireAge)), n.age + 1, 85);
  n.endAge = clamp(Math.round(num(n.endAge, DEFAULTS.endAge)), n.retireAge + 1, 110);
  n.income = Math.max(0, num(n.income, 0));
  n.expense = Math.max(0, num(n.expense, 0));
  n.savings = Math.max(0, num(n.savings, 0));
  n.invest = Math.max(0, num(n.invest, 0));
  n.savingsRate = clamp(num(n.savingsRate, 0), -5, 30);
  n.growth = clamp(num(n.growth, 0), -20, 40);
  n.inflation = clamp(num(n.inflation, 0), -5, 30);
  n.salaryGrowth = clamp(num(n.salaryGrowth, 0), -10, 30);
  n.retireSpendPct = clamp(num(n.retireSpendPct, 70), 10, 300);
  n.pension = Math.max(0, num(n.pension, 0));
  n.extraMonthly = Math.max(0, num(n.extraMonthly, 0));
  n.goals = (Array.isArray(n.goals) ? n.goals : [])
    .map((g) => {
      const out = { age: Math.round(num(g.age, n.age)), amount: Math.max(0, num(g.amount, 0)), label: g.label || '', kind: g.kind || 'cash' };
      if (g.finance && typeof g.finance === 'object') {
        const f = g.finance, opt = (v, lo, hi) => (v !== null && v !== '' && Number.isFinite(+v) ? clamp(+v, lo, hi) : null);
        out.finance = { downPct: opt(f.downPct, 0, 100), ratePct: opt(f.ratePct, 0, 60), years: opt(f.years, 0.25, 40), flat: !!f.flat };
      }
      return out;
    })
    .filter((g) => g.amount > 0 && g.age >= n.age && g.age <= n.endAge);
  n.loans = (Array.isArray(n.loans) ? n.loans : [])
    .map((l) => ({ label: l.label || '', monthly: Math.max(0, num(l.monthly, 0)), monthsLeft: Math.max(0, Math.round(num(l.monthsLeft, 0))) }))
    .filter((l) => l.monthly > 0 && l.monthsLeft > 0);
  return n;
}

function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

function scenarioParams(p, scenario) {
  const total = p.savings + p.invest;
  switch (scenario) {
    case 'cash':
      return { investRate: p.savingsRate, startCash: total, startInvest: 0, alloc: 'cash' };
    case 'best':
      return { investRate: p.growth + BEST_CASE_BONUS, startCash: p.savings, startInvest: p.invest, alloc: 'buffer' };
    case 'base':
    default: {
      const w = total > 0 ? p.invest / total : 0.5;
      return { investRate: p.growth, startCash: p.savings, startInvest: p.invest, alloc: 'ratio', investShare: w };
    }
  }
}

/** Lump sums (cash purchases, down payments) by month index, and the installment outflow per month index (1-based). */
function buildSchedule(p, months) {
  const goalsByMonth = new Map();
  const installments = new Float64Array(months + 2);
  const addInstallment = (from, count, amount) => { for (let k = 0; k < count; k++) { const idx = from + k; if (idx >= 1 && idx <= months) installments[idx] += amount; } };
  for (const g of p.goals) {
    const m = (g.age - p.age) * 12;
    if (g.finance && !financeComplete(g.finance)) continue; // not enough information yet: no effect until the person fills it in
    if (g.finance) {
      const terms = loanTerms({ price: g.amount, ...g.finance });
      goalsByMonth.set(m, (goalsByMonth.get(m) || 0) + terms.down);
      addInstallment(m + 1, terms.months, terms.monthly);
    } else goalsByMonth.set(m, (goalsByMonth.get(m) || 0) + g.amount);
  }
  for (const l of p.loans) addInstallment(1, l.monthsLeft, l.monthly);
  return { goalsByMonth, installments };
}

/** The month's cash flow at a given month index (1-based) for normalized params p. Extra saving is a spending cut, so it
 *  lowers the expense line (and inflates with it) instead of adding income. */
function flowAt(p, m, installments) {
  const years = (m - 1) / 12;
  const ageNow = p.age + (m - 1) / 12;
  const retired = ageNow >= p.retireAge;
  const infl = Math.pow(1 + p.inflation / 100, years);
  const salary = retired ? 0 : p.income * Math.pow(1 + p.salaryGrowth / 100, years);
  const cut = retired ? 0 : Math.min(p.extraMonthly, p.expense);
  const expense = retired ? p.expense * (p.retireSpendPct / 100) * infl : (p.expense - cut) * infl;
  const pension = retired ? p.pension * infl : 0;
  const installment = installments[m] || 0;
  return { age: ageNow, retired, salary, pension, expense, installment, net: salary + pension - expense - installment };
}

/** Cash flow for the year starting at `age`: what comes in, what goes out, what is left to save (or must be withdrawn). */
export function cashflowAt(raw, age) {
  const p = normalize(raw);
  const months = (p.endAge - p.age) * 12;
  const { installments } = buildSchedule(p, months);
  const m = Math.min(months, Math.max(1, Math.round((age - p.age) * 12) + 1));
  return flowAt(p, m, installments);
}

/**
 * Project one scenario month by month.
 * @returns {{series: Array<{age:number, cash:number, invest:number, total:number}>, runsOutAge: number|null,
 *            atRetire: number, atEnd: number, peak: {age:number,total:number}, params: object}}
 */
export function project(raw, scenario = 'base') {
  const p = normalize(raw);
  const s = scenarioParams(p, scenario);
  const gCash = monthly(p.savingsRate);
  const gInv = monthly(s.investRate);
  const months = (p.endAge - p.age) * 12;

  let cash = s.startCash;
  let inv = s.startInvest;
  let runsOutAge = null;
  let atRetire = null;
  const peak = { age: p.age, total: cash + inv };
  const series = [{ age: p.age, cash, invest: inv, total: cash + inv }];
  const { goalsByMonth, installments } = buildSchedule(p, months);

  const withdraw = (amt) => {
    if (cash >= amt) { cash -= amt; return; }
    amt -= cash; cash = 0;
    inv = Math.max(0, inv - amt);
  };

  for (let m = 1; m <= months; m++) {
    const f = flowAt(p, m, installments);
    const exp = f.expense, net = f.net;

    // returns accrue on balances held during the month
    cash *= gCash;
    inv *= gInv;

    if (net >= 0) {
      if (s.alloc === 'cash') cash += net;
      else if (s.alloc === 'ratio') { inv += net * s.investShare; cash += net * (1 - s.investShare); }
      else { // buffer: fill cash to BUFFER_MONTHS of current expenses, invest the rest
        const want = exp * BUFFER_MONTHS;
        const toCash = Math.max(0, Math.min(net, want - cash));
        cash += toCash; inv += net - toCash;
      }
    } else {
      withdraw(-net);
    }

    if (goalsByMonth.has(m - 1)) withdraw(goalsByMonth.get(m - 1)); // purchase happens at the start of that month

    const total = cash + inv;
    const ageAfter = p.age + m / 12;
    if (total <= 0.5 && runsOutAge === null) runsOutAge = Math.floor(ageAfter * 10) / 10;
    if (total > peak.total) { peak.total = total; peak.age = Math.round(ageAfter); }
    if (Math.abs(ageAfter - p.retireAge) < 1e-9) atRetire = total;
    if (m % 12 === 0) series.push({ age: Math.round(ageAfter), cash, invest: inv, total });
  }
  if (atRetire === null) atRetire = series.find((r) => r.age === p.retireAge)?.total ?? 0;
  const installmentNow = p.loans.reduce((t, l) => t + l.monthly, 0);
  return { series, runsOutAge, atRetire, atEnd: series[series.length - 1].total, peak, params: p, scenario, installmentNow };
}

export function projectAll(raw) {
  const out = {};
  for (const sc of SCENARIOS) out[sc] = project(raw, sc);
  return out;
}

/** Smallest extra monthly saving (rounded up to 500) that makes the base case last to endAge. null if impossible. */
export function solveExtraMonthly(raw) {
  const p = normalize(raw);
  const lasts = (x) => project({ ...p, extraMonthly: p.extraMonthly + x }, 'base').runsOutAge === null;
  if (lasts(0)) return 0;
  let hi = Math.max(500, p.income - p.expense);
  let tries = 0;
  while (!lasts(hi) && tries < 12) { hi *= 2; tries++; }
  if (!lasts(hi)) return null;
  let lo = 0;
  while (hi - lo > 100) { const mid = (lo + hi) / 2; if (lasts(mid)) hi = mid; else lo = mid; }
  return Math.ceil(hi / 500) * 500;
}

/** Smallest number of extra working years that makes the base case last. null if none up to endAge-5. */
export function solveRetireLater(raw) {
  const p = normalize(raw);
  if (project(p, 'base').runsOutAge === null) return 0;
  for (let d = 1; p.retireAge + d <= p.endAge - 5; d++) {
    if (project({ ...p, retireAge: p.retireAge + d }, 'base').runsOutAge === null) return d;
  }
  return null;
}

/** Smallest cut in today's monthly expenses (rounded up to 500) that makes the base case last. null if none. */
export function solveExpenseCut(raw) {
  const p = normalize(raw);
  const lasts = (x) => project({ ...p, expense: p.expense - x }, 'base').runsOutAge === null;
  if (lasts(0)) return 0;
  if (!lasts(p.expense)) return null;
  let lo = 0, hi = p.expense;
  while (hi - lo > 100) { const mid = (lo + hi) / 2; if (lasts(mid)) hi = mid; else lo = mid; }
  return Math.ceil(hi / 500) * 500;
}

/** Compact, human summary numbers used by the UI and share text. */
export function summarize(raw) {
  const p = normalize(raw);
  const r = projectAll(p);
  const lastsTo = (res) => (res.runsOutAge === null ? null : res.runsOutAge);
  return {
    params: p,
    results: r,
    lastsTo: { best: lastsTo(r.best), base: lastsTo(r.base), cash: lastsTo(r.cash) },
    atRetire: { best: r.best.atRetire, base: r.base.atRetire, cash: r.cash.atRetire },
    atEnd: { best: r.best.atEnd, base: r.base.atEnd, cash: r.cash.atEnd },
    extraNeeded: solveExtraMonthly(p),
    retireLater: solveRetireLater(p),
    expenseCut: solveExpenseCut(p),
    surplus: p.income - p.expense,
    installmentNow: p.loans.reduce((t, l) => t + l.monthly, 0),
    goalTerms: p.goals.map((g) => (financeComplete(g.finance) ? loanTerms({ price: g.amount, ...g.finance }) : null)),
  };
}

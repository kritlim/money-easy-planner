// Money Easy Planner v3: น้องเติม asks six numbers (plus installments), then shows the money path.
import { CONFIG } from './config.js';
import { DEFAULTS, summarize, project, loanTerms, emptyFinance, financeComplete, cashflowAt, BEST_CASE_BONUS, BUFFER_MONTHS } from './engine.js';
import { STR, makeFmt } from './i18n.js';
import { drawChart, COLORS, SERIES } from './chart.js';
import { ic } from './icons.js';
import { hydrate3d, actor } from './mascot3d.js';

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const BASIC_KEYS = ['age', 'retireAge', 'income', 'expense', 'savings', 'savingsRate', 'invest', 'growth'];
const AMOUNT_KEYS = BASIC_KEYS; // every one is typed by the person; nothing is prefilled
const DETAIL_KEYS = ['inflation', 'salaryGrowth', 'retireSpendPct', 'endAge', 'pension', 'extraMonthly'];
const URL_KEYS = { age: 'a', retireAge: 'r', income: 'i', expense: 'e', savings: 's', savingsRate: 'sr', invest: 'v', growth: 'g', inflation: 'inf', salaryGrowth: 'sg', retireSpendPct: 'rp', endAge: 'ea', pension: 'pn', extraMonthly: 'xm' };
const RATE_KEYS = new Set(['savingsRate', 'growth', 'inflation', 'salaryGrowth']);
const PLACEHOLDER = { age: '35', retireAge: '60', income: '40,000', expense: '25,000', savings: '200,000', savingsRate: '1.5', invest: '100,000', growth: '6' };
const GROUPS = [
  { key: 'you', icon: 'user', tone: 'lilac', fields: ['age', 'retireAge'] },
  { key: 'monthly', icon: 'wallet', tone: 'sky', fields: ['income', 'expense'] },
  { key: 'savings', icon: 'piggy', tone: 'mint', fields: ['savings', 'savingsRate'] },
  { key: 'invest', icon: 'sprout', tone: 'peach', fields: ['invest', 'growth'] },
];
const TONE = { best: 'peach', base: 'mint', cash: 'sky' };
const KIND_ICON = { cash: 'coin', home: 'home', car: 'car', other: 'card' };
const STORE_KEY = 'mep.plan.v2', VIDEO_KEY = 'mep.video.seen';

const state = {
  lang: 'th', step: 'start',
  plan: { ...DEFAULTS, goals: [], loans: [] },
  entered: new Set(), summary: null, hoverAge: null, range: 'all',
  liffReady: false, inClient: false, profileName: null, foldOpen: false, loansOpen: false,
};
let t = STR.th, fmt = makeFmt('th'), geom = null;

// ---------- url / storage ----------
function planFromUrl(q = new URLSearchParams(location.search)) {
  if (![...q.keys()].some((k) => Object.values(URL_KEYS).includes(k))) return null;
  const p = { goals: [], loans: [] };
  for (const [k, short] of Object.entries(URL_KEYS)) if (q.has(short)) p[k] = Number(q.get(short));
  for (const g of q.getAll('gl')) {
    const [age, amount, label, kind, down, rate, years, flat] = g.split(':');
    const goal = { age: +age, amount: +amount, label: label ? decodeURIComponent(label) : '', kind: kind || 'cash' };
    if (kind && kind !== 'cash') goal.finance = { downPct: +down, ratePct: +rate, years: +years, flat: flat === '1' };
    p.goals.push(goal);
  }
  for (const l of q.getAll('ln')) { const [monthly, monthsLeft, label] = l.split(':'); p.loans.push({ monthly: +monthly, monthsLeft: +monthsLeft, label: label ? decodeURIComponent(label) : '' }); }
  if (q.get('lang')) p._lang = q.get('lang');
  return p;
}
function planToQuery(plan, lang) {
  const q = new URLSearchParams();
  for (const [k, short] of Object.entries(URL_KEYS)) if (plan[k] !== DEFAULTS[k]) q.set(short, String(plan[k]));
  for (const g of plan.goals || []) { const f = g.finance; q.append('gl', [g.age, g.amount, encodeURIComponent(g.label || ''), g.kind || 'cash', f ? f.downPct : '', f ? f.ratePct : '', f ? f.years : '', f ? (f.flat ? 1 : 0) : ''].join(':')); }
  for (const l of plan.loans || []) q.append('ln', [l.monthly, l.monthsLeft, encodeURIComponent(l.label || '')].join(':'));
  q.set('lang', lang);
  return q.toString();
}
const loadStored = () => { try { return JSON.parse(localStorage.getItem(STORE_KEY)); } catch { return null; } };
const store = () => { try { localStorage.setItem(STORE_KEY, JSON.stringify({ plan: state.plan, lang: state.lang, entered: [...state.entered] })); } catch { /* private mode */ } };

// ---------- helpers ----------
const parseNum = (s) => { const v = parseFloat(String(s).replace(/[^0-9.\-]/g, '')); return Number.isFinite(v) ? v : NaN; };
const showNum = (key, v) => (RATE_KEYS.has(key) || key === 'age' || key === 'retireAge' || key === 'endAge' ? String(v) : fmt.int(v));
const complete = () => AMOUNT_KEYS.every((k) => state.entered.has(k));
const mood = () => { const s = state.summary; if (!s) return 'happy'; return s.lastsTo.base === null ? 'cheer' : (s.lastsTo.base >= s.params.retireAge + 10 ? 'think' : 'worry'); };
const normalizePlan = () => { const p = summarize(state.plan).params; state.plan = { ...p, goals: state.plan.goals, loans: state.plan.loans }; };
function toast(msg) { const el = $('#toast'); el.textContent = msg; el.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(() => { el.hidden = true; }, 1800); }

function fieldHtml(key, { placeholder = '', value = '', hint = '' } = {}) {
  const [label, unit] = t.inputs[key];
  return `<div class="field" data-f="${key}"><label for="f-${key}">${esc(label)}</label>
    <div class="unit"><input id="f-${key}" inputmode="decimal" autocomplete="off" enterkeyhint="next" placeholder="${esc(placeholder)}" value="${esc(value)}"><span>${esc(unit)}</span></div>
    ${hint ? `<div class="hint">${esc(hint)}</div>` : ''}</div>`;
}
function bindField(root, key, onChange) {
  const input = $(`#f-${key}`, root);
  const fit = () => input.classList.toggle('long', input.value.length >= 7);
  fit();
  input.addEventListener('input', () => {
    fit();
    const v = parseNum(input.value);
    if (Number.isNaN(v)) state.entered.delete(key); else { state.plan[key] = v; state.entered.add(key); }
    input.closest('.field').classList.remove('miss');
    onChange?.();
  });
  input.addEventListener('blur', () => { if (!state.entered.has(key) && AMOUNT_KEYS.includes(key)) return; normalizePlan(); input.value = showNum(key, state.plan[key]); fit(); });
  input.addEventListener('focus', () => input.select());
}
function miniField(label, value, unit, { text = false, ph = '' } = {}) {
  if (value === null || value === undefined || value === 'null' || value === '0' || value === 0) value = '';
  return `<div class="field"><label>${esc(label)}</label><div class="unit"><input ${text ? '' : 'inputmode="decimal"'} autocomplete="off" placeholder="${esc(ph)}" value="${esc(value)}">${unit ? `<span>${esc(unit)}</span>` : ''}</div></div>`;
}
function bindMini(input, onChange, { text = false, format = null } = {}) {
  input.addEventListener('input', () => { if (text) { onChange(input.value); return; } const v = parseNum(input.value); if (!Number.isNaN(v)) onChange(v); });
  if (format) input.addEventListener('blur', () => { input.value = format(); });
  input.addEventListener('focus', () => { if (!text) input.select(); });
}

// ---------- installments being paid today ----------
function renderLoans(box, onChange) {
  box.innerHTML = state.plan.loans.map((l, i) => `<div class="item" data-i="${i}">
    <div class="g3">${miniField(t.loans.label, l.label || '', '', { text: true, ph: t.loans.labelPh })}${miniField(t.loans.monthly, l.monthly > 0 ? fmt.int(l.monthly) : '', '฿')}${miniField(t.loans.yearsLeft, l.monthsLeft > 0 ? String(Math.round((l.monthsLeft / 12) * 10) / 10) : '', t.years || 'yrs')}</div>
    <div class="rowx"><span class="terms"></span><button class="x" type="button">${ic('trash')} ${esc(t.remove)}</button></div></div>`).join('');
  box.querySelectorAll('.item').forEach((row) => {
    const l = state.plan.loans[+row.dataset.i];
    const [lbl, mon, yrs] = row.querySelectorAll('input');
    bindMini(lbl, (v) => { l.label = v; store(); }, { text: true });
    bindMini(mon, (v) => { l.monthly = v; onChange(); }, { format: () => (l.monthly > 0 ? fmt.int(l.monthly) : '') });
    bindMini(yrs, (v) => { l.monthsLeft = Math.round(v * 12); onChange(); });
    row.querySelector('.x').addEventListener('click', () => { state.plan.loans.splice(+row.dataset.i, 1); renderLoans(box, onChange); onChange(); });
  });
}

// ---------- big purchases ahead ----------
function goalTermsText(g) {
  if (!(g.amount > 0)) return { text: t.purchase.fillPrice, heavy: false };
  if (!g.finance) return { text: t.purchase.cashNote(fmt.money(g.amount)), heavy: false };
  if (!financeComplete(g.finance)) return { text: t.purchase.fill, heavy: true };
  const tm = loanTerms({ price: g.amount, ...g.finance });
  let text = t.purchase.terms(fmt.money(tm.down), fmt.moneyFull(tm.monthly), g.finance.years, fmt.money(tm.totalInterest)), heavy = false;
  // Compare the instalment with the money left in the YEAR the instalments start (salary grown, expenses inflated, other
  // loans/purchases running then), not with today's surplus. The schedule already contains this purchase, so add it back.
  const age = Math.round(Number(g.age)), f = Number.isFinite(age) ? cashflowAt(state.plan, age) : null;
  const free = f ? f.net + tm.monthly : null;
  if (f && f.retired) { heavy = true; text += ` · ${t.purchase.heavyRetired(fmt.moneyFull(tm.monthly), age)}`; }
  else if (free !== null && tm.monthly > Math.max(0, free)) { heavy = true; text += ` · ${t.purchase.heavy(fmt.moneyFull(tm.monthly), fmt.moneyFull(Math.max(0, free)), age)}`; }
  return { text, heavy };
}
function renderGoals(onChange) {
  const box = $('#goals'); if (!box) return;
  box.innerHTML = state.plan.goals.map((g, i) => {
    const kind = g.kind || 'cash', f = g.finance, terms = goalTermsText(g);
    const kinds = Object.keys(t.purchase.kinds).map((k) => `<button class="chip ${k === kind ? 'on' : ''}" type="button" data-kind="${k}">${ic(KIND_ICON[k])} ${esc(t.purchase.kinds[k])}</button>`).join('');
    return `<div class="item" data-i="${i}"><div class="kinds">${kinds}</div>
      <div class="g3">${miniField(t.purchase.age, String(g.age), t.years || 'yrs')}${miniField(t.purchase.price, g.amount > 0 ? fmt.int(g.amount) : '', '฿')}${miniField(t.purchase.label, g.label || '', '', { text: true, ph: t.purchase.labelPh })}</div>
      ${f ? `<div class="g3">${miniField(t.purchase.down, String(f.downPct), '%')}${miniField(t.purchase.rate, String(f.ratePct), f.flat ? t.purchase.rateFlat : t.purchase.rateEff)}${miniField(t.purchase.years, String(f.years), t.years || 'yrs')}</div>` : ''}
      <div class="rowx"><span class="terms ${terms.heavy ? 'heavy' : ''}">${esc(terms.text)}</span><button class="x" type="button">${ic('trash')} ${esc(t.remove)}</button></div></div>`;
  }).join('');
  box.querySelectorAll('.item').forEach((row) => {
    const g = state.plan.goals[+row.dataset.i];
    row.querySelectorAll('[data-kind]').forEach((b) => b.addEventListener('click', () => { g.kind = b.dataset.kind; if (g.kind === 'cash') delete g.finance; else g.finance = emptyFinance(g.kind); onChange(); renderGoals(onChange); }));
    const inputs = row.querySelectorAll('input');
    const refreshTerms = () => { const tm = goalTermsText(g); const cur = row.querySelector('.terms'); cur.textContent = tm.text; cur.className = `terms ${tm.heavy ? 'heavy' : ''}`; };
    const change = (fn) => (v) => { fn(v); onChange(); refreshTerms(); };
    bindMini(inputs[0], change((v) => { g.age = v; }));
    bindMini(inputs[1], change((v) => { g.amount = v; }), { format: () => (g.amount > 0 ? fmt.int(g.amount) : '') });
    bindMini(inputs[2], (v) => { g.label = v; store(); }, { text: true });
    if (g.finance) { bindMini(inputs[3], change((v) => { g.finance.downPct = v; })); bindMini(inputs[4], change((v) => { g.finance.ratePct = v; })); bindMini(inputs[5], change((v) => { g.finance.years = v; })); }
    row.querySelector('.x').addEventListener('click', () => { state.plan.goals.splice(+row.dataset.i, 1); onChange(); renderGoals(onChange); });
  });
}

// ---------- step 1: ask ----------
function renderStart() {
  const root = $('#app');
  const v = (k) => (state.entered.has(k) ? showNum(k, state.plan[k]) : '');
  const hasLoans = state.plan.loans.length > 0 || state.loansOpen;
  const groupHtml = (g) => `<div class="fgroup"><h3><span class="badge ${g.tone}">${ic(g.icon)}</span>${esc(t.groups[g.key])}</h3>
    <div class="grid g2">${g.fields.map((k) => fieldHtml(k, { placeholder: PLACEHOLDER[k], value: v(k), hint: k === 'expense' ? t.expenseHint : k === 'savingsRate' ? t.rateHint : k === 'growth' ? t.growthHint : '' })).join('')}</div>
    ${g.key === 'monthly' ? `<div id="loansStart" ${hasLoans ? '' : 'hidden'} style="margin-top:10px"><div class="subhead"><span class="small muted">${esc(t.loans.title)}</span></div><div id="loans"></div><button class="btn soft sm" id="addLoan" type="button">${ic('plus')}${esc(t.loans.addShort)}</button></div>
      <button class="chip" id="showLoans" type="button" ${hasLoans ? 'hidden' : ''} style="margin-top:10px">${ic('card')} ${esc(t.loans.add)}</button>` : ''}</div>`;
  root.innerHTML = `<section class="view">
    <div class="welcome card">
      <div class="port lg"><div class="m3d" data-frame="full" data-mood="happy"><img class="m3d-fallback" src="mascot/nong-term-still.webp" alt=""></div></div>
      <div class="txt"><div class="who">${esc(t.mascot)}</div><div class="say" id="sayStart">${esc(state.profileName ? t.askHello(state.profileName) : t.ask)}</div></div>
    </div>
    <div class="card">
      ${GROUPS.map(groupHtml).join('')}
      <div class="actions" style="margin-top:6px"><button class="btn big" id="go" type="button"><span>${esc(t.seeChart)}</span><span class="go">${ic('route')}</span></button>
        <p class="tiny muted" style="text-align:center">${esc(t.privacy)}</p></div>
    </div>
    <button class="btn ghost" id="videoBtn" type="button">${ic('sparkle')}${esc(t.video.btn)}</button>
    ${footerHtml()}
  </section>`;
  for (const k of BASIC_KEYS) bindField(root, k, () => { $('#go').disabled = !complete(); });
  $('#go').disabled = !complete();
  const loansBox = $('#loans');
  const addLoan = () => { state.plan.loans.push({ label: '', monthly: 0, monthsLeft: 0 }); renderLoans(loansBox, store); store(); loansBox.querySelector('.item:last-child input')?.focus(); };
  renderLoans(loansBox, store);
  $('#showLoans').addEventListener('click', () => { state.loansOpen = true; $('#loansStart').hidden = false; $('#showLoans').hidden = true; if (!state.plan.loans.length) addLoan(); });
  $('#addLoan').addEventListener('click', addLoan);
  $('#videoBtn').addEventListener('click', openVideo);
  $('#go').addEventListener('click', () => {
    if (!complete()) { for (const k of AMOUNT_KEYS) if (!state.entered.has(k)) $(`[data-f="${k}"]`, root).classList.add('miss'); $(`[data-f="${AMOUNT_KEYS.find((k) => !state.entered.has(k))}"] input`, root)?.focus(); return; }
    normalizePlan(); state.step = 'result'; store(); render(); window.scrollTo({ top: 0 });
  });
  const inputs = [...root.querySelectorAll('.fgroup > .grid input')];
  inputs.forEach((el, i) => el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); (inputs[i + 1] || $('#go')).focus(); } }));
}

// ---------- step 2: result ----------
function recompute() { state.summary = summarize(state.plan); state.summary.fmt = fmt.money; }
function retireSpend(p) { return p.expense * (p.retireSpendPct / 100) * Math.pow(1 + p.inflation / 100, p.retireAge - p.age); }

function heroHtml() {
  const s = state.summary, p = s.params, last = s.lastsTo.base;
  return `<div class="k">${esc(t.headline)}</div>
    <div class="n"><b id="lastAge">${last === null ? esc(t.beyond(p.endAge)) : Math.floor(last)}</b><span>${esc(t.years)}</span></div>
    <div class="s">${esc(t.atRetireLine(p.retireAge, ''))}<b>${esc(fmt.money(s.atRetire.base))}</b></div>
    <div class="verdict"><div class="port sm"><div class="m3d" data-frame="full" data-mood="${mood()}"><img class="m3d-fallback" src="mascot/nong-term-still.webp" alt=""></div></div><p><b>${esc(t.mascot)}</b><span id="sayResult">${esc(t.verdict[mood()](last === null ? null : Math.floor(last), p.endAge))}</span></p></div>`;
}
function tilesHtml() {
  const s = state.summary, p = s.params;
  return SERIES.map((k) => `<div class="tile tint ${TONE[k]}"><div class="k">${esc(t.series[k])}</div><div class="v num">${esc(fmt.money(s.atRetire[k]))}</div><div class="s">${esc(t.cards.atAge(p.retireAge))} · ${esc(t.lastsTo(s.lastsTo[k]))}</div></div>`).join('');
}
function cashflowHtml() {
  const p = state.summary.params, c = t.cashflow;
  const ages = [p.age, Math.max(p.age, p.retireAge - 1), p.retireAge];
  const cols = c.cols(...ages), tones = ['sky', 'butter', null];
  return ages.map((a, i) => {
    const f = cashflowAt(p, a);
    const tone = tones[i] || (f.net < 0 ? 'rose' : 'mint');
    const sub = f.retired ? t.flowSubRetired(f.pension ? fmt.moneyFull(f.pension) : '', fmt.moneyFull(f.expense), f.installment ? fmt.moneyFull(f.installment) : '')
                          : t.flowSub(fmt.moneyFull(f.salary), fmt.moneyFull(f.expense), f.installment ? fmt.moneyFull(f.installment) : '');
    return `<div class="prow tint ${tone}"><div class="t"><b>${esc(cols[i])}</b><span>${esc(sub)}</span></div><span class="pill ${f.net < 0 ? 'neg' : ''}">${f.net < 0 ? '−' : '+'}${esc(fmt.moneyFull(Math.abs(f.net)))}</span></div>`;
  }).join('') + `<p class="tiny muted" style="margin-top:4px">${esc(c.note)}</p>`;
}
function notesHtml() {
  const s = state.summary, p = s.params, c = t.cards, ro = s.lastsTo.base;
  let gap = ro === null ? c.gapOk(p.endAge, fmt.money(s.atEnd.base)) : c.gapShort(Math.floor(ro), p.endAge, Math.ceil(p.endAge - ro));
  if (s.lastsTo.cash !== null && (ro === null || s.lastsTo.cash < ro)) gap += c.gapCashWarn(Math.floor(s.lastsTo.cash));
  let move;
  if (ro === null) {
    const bump = Math.max(500, Math.round((p.income * 0.05) / 500) * 500);
    move = c.moveFine(fmt.moneyFull(bump), fmt.money(project({ ...p, extraMonthly: p.extraMonthly + bump }, 'base').atEnd - s.atEnd.base));
  } else {
    const o = [];
    if (s.extraNeeded !== null && s.extraNeeded > 0 && s.extraNeeded <= p.expense * 0.5) o.push(c.moveExtra(fmt.moneyFull(s.extraNeeded)));
    if (s.retireLater !== null && s.retireLater > 0 && s.retireLater <= 15) o.push(c.moveLater(s.retireLater, p.retireAge + s.retireLater));
    move = o.length ? o.slice(0, 2).join(' · ') : c.moveNone;
  }
  return `<div class="tint ${ro === null ? 'mint' : 'rose'} note">${ic(ro === null ? 'sparkle' : 'alert')}<div><b>${esc(c.gapTitle)}</b><p>${esc(gap)}</p></div></div>
    <div class="tint butter note">${ic('bulb')}<div><b>${esc(c.moveTitle)}</b><p>${esc(move)}</p></div></div>`;
}
function rangeFor(p) { return state.range === 'work' ? [p.age, p.retireAge] : state.range === 'retire' ? [p.retireAge, p.endAge] : null; }

function renderResult() {
  recompute();
  const root = $('#app'), s = state.summary, p = s.params;
  root.innerHTML = `<section class="view">
    <div class="hero ${s.lastsTo.base !== null ? 'short' : ''}" id="hero">${heroHtml()}</div>
    <div class="card">
      <div class="chart-head"><h3>${esc(t.chartTitle)}</h3><div class="seg" id="seg">${['all', 'work', 'retire'].map((r) => `<button type="button" data-r="${r}" class="${state.range === r ? 'on' : ''}">${esc(t.ranges[r])}</button>`).join('')}</div></div>
      <div class="chart-wrap"><canvas id="chart" role="img" aria-label="${esc(t.chartAria)}"></canvas><div class="tip" id="tip" hidden></div></div>
      <ul class="legend">${SERIES.map((k) => `<li style="--c:${COLORS[k]}"><b>${esc(t.series[k])}</b></li>`).join('')}</ul>
    </div>
    <div class="tiles" id="tiles">${tilesHtml()}</div>
    <div class="card"><h3 class="h-ic"><span class="badge sky">${ic('wallet')}</span>${esc(t.cashflow.title)}</h3><div class="rows" id="cashflow" style="margin-top:12px">${cashflowHtml()}</div></div>
    <div class="stack" id="notes">${notesHtml()}</div>
    <div class="card"><details class="fold" id="fold" ${state.foldOpen ? 'open' : ''}><summary><span class="badge lilac">${ic('pencil')}</span>${esc(t.moreBtn)}</summary>
      <div class="stack" style="margin-top:14px">
        <div class="grid g2">${DETAIL_KEYS.map((k) => fieldHtml(k, { value: showNum(k, p[k]) })).join('')}</div>
        <h3 class="h-ic" style="margin-top:6px"><span class="badge sky">${ic('card')}</span>${esc(t.loans.title)}</h3>
        <div id="loans"></div><button class="btn soft sm" id="addLoan" type="button">${ic('plus')}${esc(t.loans.addShort)}</button>
        <h3 class="h-ic" style="margin-top:6px"><span class="badge peach">${ic('flag')}</span>${esc(t.purchase.title)}</h3>
        <div id="goals"></div><button class="btn soft sm" id="addGoal" type="button">${ic('plus')}${esc(t.addGoal)}</button>
      </div></details></div>
    <div class="actions">
      <div class="row3"><button class="btn ghost" id="editBtn" type="button">${ic('pencil')}${esc(t.actions.edit)}</button><button class="btn ghost" id="shareBtn" type="button">${ic('globe')}${esc(t.actions.share)}</button><button class="btn ghost" id="talkBtn" type="button">${ic('chat')}${esc(t.actions.talk)}</button></div>
    </div>
    <footer class="foot"><h3>${esc(t.assumptionsTitle)}</h3><ul>${[...t.assumptions(p, BEST_CASE_BONUS, BUFFER_MONTHS), t.assumptionLoans].map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
      <p>${esc(t.disclaimer)}</p><p class="provider">${esc(t.provider(CONFIG.PROVIDER, CONFIG.SUPPORT_EMAIL))}</p></footer>
  </section>`;

  $('#fold').addEventListener('toggle', () => { state.foldOpen = $('#fold').open; });
  $('#seg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state.range = b.dataset.r; $('#seg').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); paint(); });
  const live = () => { recompute(); refreshResult(); store(); };
  for (const k of DETAIL_KEYS) bindField(root, k, live);
  const loansBox = $('#loans');
  renderLoans(loansBox, live);
  $('#addLoan').addEventListener('click', () => { state.plan.loans.push({ label: '', monthly: 0, monthsLeft: 0 }); renderLoans(loansBox, live); live(); });
  renderGoals(live);
  $('#addGoal').addEventListener('click', () => { state.plan.goals.push({ age: Math.min(state.plan.age + 5, state.plan.endAge), amount: 0, label: '', kind: 'cash' }); renderGoals(live); live(); });
  $('#editBtn').addEventListener('click', () => { state.step = 'start'; store(); render(); window.scrollTo({ top: 0 }); });
  $('#shareBtn').addEventListener('click', onShare);
  $('#talkBtn').addEventListener('click', onTalk);
  bindChart(); paint();
  if (document.fonts?.ready) document.fonts.ready.then(() => paint());
  store();
}
function refreshResult() {
  const s = state.summary, p = s.params, last = s.lastsTo.base;
  const hero = $('#hero'); hero.classList.toggle('short', last !== null);
  $('#lastAge').textContent = last === null ? t.beyond(p.endAge) : String(Math.floor(last));
  $('#hero .s b').textContent = fmt.money(s.atRetire.base);
  const say = $('#sayResult'), msg = t.verdict[mood()](last === null ? null : Math.floor(last), p.endAge);
  if (say.textContent !== msg) { say.textContent = msg; const a = actor(); a.mood(mood()); a.talk(Math.min(6000, 1200 + msg.length * 45)); }
  $('#tiles').innerHTML = tilesHtml();
  $('#cashflow').innerHTML = cashflowHtml();
  $('#notes').innerHTML = notesHtml();
  paint();
}

function paint() {
  const canvas = $('#chart'); if (!canvas) return;
  const p = state.summary.params;
  const events = p.goals.filter((g) => g.amount > 0).map((g) => ({ age: g.age, label: g.label || t.purchase.kinds[g.kind || 'cash'], financed: !!g.finance }));
  geom = drawChart(canvas, { results: state.summary.results, params: p, fmt, labels: { retireMarker: t.retireMarker, series: t.series }, hoverAge: state.hoverAge, events, range: rangeFor(p) });
  const tip = $('#tip');
  if (geom.hover) {
    const h = geom.hover;
    tip.innerHTML = `<b>${esc(t.tipAge(h.age))}</b>` + SERIES.map((k) => `<div><i style="background:${COLORS[k]}"></i>${esc(t.series[k])} ${esc(fmt.money(h.values[k]))}</div>`).join('');
    tip.hidden = false;
    const w = tip.offsetWidth, cw = canvas.clientWidth;
    tip.style.left = `${Math.min(Math.max(h.x, w / 2 + 4), cw - w / 2 - 4)}px`;
  } else tip.hidden = true;
}
function bindChart() {
  const c = $('#chart');
  const toAge = (clientX) => { const r = c.getBoundingClientRect(); const x = clientX - r.left; if (!geom) return null; return geom.aMin + ((x - geom.x0) / (geom.x1 - geom.x0)) * (geom.aMax - geom.aMin); };
  c.addEventListener('pointermove', (e) => { state.hoverAge = toAge(e.clientX); paint(); });
  c.addEventListener('pointerdown', (e) => { state.hoverAge = toAge(e.clientX); paint(); });
  c.addEventListener('pointerleave', () => { state.hoverAge = null; paint(); });
}
window.addEventListener('resize', () => { if (state.step === 'result') paint(); });
function footerHtml() { return `<footer class="foot"><p>${esc(t.disclaimer)}</p><p class="provider">${esc(t.provider(CONFIG.PROVIDER, CONFIG.SUPPORT_EMAIL))}</p></footer>`; }

// ---------- video popup ----------
function openVideo() {
  const root = $('#modalRoot');
  root.innerHTML = `<div class="modal" id="modal" role="dialog" aria-modal="true" aria-label="${esc(t.video.title)}"><div class="box">
    <video id="adVideo" src="media/nong-term-ad.mp4" poster="media/nong-term-ad-poster.jpg" controls playsinline preload="metadata"></video>
    <div class="bar"><img src="mascot/nong-term-face.png" alt=""><div><b>${esc(t.video.title)}</b><span>${esc(t.video.sub)}</span></div><button class="close" id="closeVideo" type="button" aria-label="${esc(t.video.close)}">✕</button></div>
  </div></div>`;
  const vid = $('#adVideo');
  vid.muted = true; vid.play().catch(() => { /* autoplay blocked: poster + controls stay */ });
  const close = () => { try { vid.pause(); } catch { /* ignore */ } root.innerHTML = ''; document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  $('#closeVideo').addEventListener('click', close);
  $('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') close(); });
  document.addEventListener('keydown', onKey);
  try { localStorage.setItem(VIDEO_KEY, '1'); } catch { /* ignore */ }
}

// ---------- actions ----------
function shareUrl() {
  const q = planToQuery(state.summary.params, state.lang);
  if (state.liffReady && state.inClient && window.liff?.permanentLink?.createUrlBy) return liff.permanentLink.createUrlBy(`${location.origin}${location.pathname}?${q}`).catch(() => `${CONFIG.PUBLIC_URL}?${q}`);
  return Promise.resolve(`${CONFIG.PUBLIC_URL}?${q}`);
}
function shareFlex(url) {
  const s = state.summary, p = s.params;
  const row = (label, value, color) => ({ type: 'box', layout: 'horizontal', contents: [
    { type: 'box', layout: 'vertical', width: '12px', height: '3px', backgroundColor: color, cornerRadius: '2px', offsetTop: '9px' },
    { type: 'text', text: label, size: 'sm', color: '#555555', flex: 20, margin: 'md' },
    { type: 'text', text: value, size: 'sm', color: '#111111', align: 'end', flex: 55 } ] });
  return { type: 'flex', altText: t.shareText(s), contents: { type: 'bubble',
    hero: { type: 'image', url: `${CONFIG.PUBLIC_URL}mascot/nong-term-poster.png`, size: 'full', aspectRatio: '20:13', aspectMode: 'fit', backgroundColor: '#ECE9FF' },
    body: { type: 'box', layout: 'vertical', spacing: 'md', contents: [
      { type: 'text', text: t.shareTitle, weight: 'bold', size: 'lg', color: '#000000', wrap: true, maxLines: 2 },
      { type: 'text', text: t.headlineSub(p.retireAge, fmt.money(s.atRetire.base)), size: 'sm', color: '#999999', wrap: true, maxLines: 2 },
      { type: 'box', layout: 'vertical', spacing: 'sm', contents: SERIES.map((k) => row(t.series[k], t.lastsTo(s.lastsTo[k]), COLORS[k])) } ] },
    footer: { type: 'box', layout: 'vertical', spacing: 'sm', contents: [
      { type: 'button', style: 'primary', height: 'sm', color: '#6B5BE6', action: { type: 'uri', label: t.actions.open, uri: url } },
      { type: 'box', layout: 'horizontal', spacing: 'sm', margin: 'md', contents: [
        { type: 'image', url: `${CONFIG.PUBLIC_URL}mascot/nong-term-face.png`, size: 'xxs', flex: 0 },
        { type: 'text', text: t.title, size: 'xs', color: '#999999', gravity: 'center', flex: 1 } ] } ] } } };
}
async function onShare() {
  const url = await shareUrl();
  try { if (state.liffReady && liff.isApiAvailable && liff.isApiAvailable('shareTargetPicker')) { await liff.shareTargetPicker([shareFlex(url)], { isMultiple: true }); return; } } catch (e) { console.warn('shareTargetPicker failed', e); }
  if (navigator.share) { try { await navigator.share({ title: t.shareTitle, text: t.shareText(state.summary), url }); return; } catch { /* cancelled */ } }
  try { await navigator.clipboard.writeText(url); toast(t.actions.copied); } catch { prompt('URL', url); }
}
async function onTalk() {
  const text = t.talkText(state.summary);
  if (state.liffReady && state.inClient) {
    try { const ctx = liff.getContext(); if (ctx && ['utou', 'group', 'room'].includes(ctx.type)) { await liff.sendMessages([{ type: 'text', text }]); liff.closeWindow(); return; } } catch (e) { console.warn('sendMessages failed', e); }
  }
  openUrl(`https://line.me/R/oaMessage/${encodeURIComponent(CONFIG.OA_ID)}/?${encodeURIComponent(text)}`);
}
function openUrl(url) {
  if (state.liffReady && state.inClient) { try { liff.openWindow({ url, external: true }); return; } catch { /* fall through */ } }
  window.open(url, '_blank', 'noopener');
}

// ---------- language / render ----------
function renderShell() {
  $('#hiTag').textContent = state.profileName ? `${t.hiShort(state.profileName)} · ${t.brandTag}` : t.brandTag;
  $('#lang').textContent = state.lang === 'th' ? 'EN' : 'ไทย';
  const vt = $('#videoTop'); vt.hidden = state.step !== 'result'; vt.innerHTML = ic('sparkle'); vt.title = t.video.btn;
}
function setLang(lang) { state.lang = lang; t = STR[lang]; fmt = makeFmt(lang); document.documentElement.lang = lang; store(); render(); }
function renderDock() {
  const dock = $('#dock');
  if (state.step !== 'result') { dock.innerHTML = ''; document.body.classList.remove('has-dock'); return; }
  dock.innerHTML = `<div class="dock-card"><button class="btn big" id="destBtn" type="button"><span>${esc(CONFIG.DESTINATION[state.lang])}</span><span class="go">${ic('route')}</span></button></div>`;
  $('#destBtn').addEventListener('click', () => openUrl(CONFIG.DESTINATION.url));
  document.body.classList.add('has-dock');
}
function render() {
  renderShell();
  if (state.step === 'result') renderResult(); else renderStart();
  renderDock();
  hydrate3d();
  if (state.step === 'result') setTimeout(() => { const a = actor(); if (a.ready) { a.mood(mood()); } }, 400);
}

// ---------- LIFF ----------
// LINE display names often carry emoji / private-use symbols that render as tofu in web fonts; keep letters, digits and plain punctuation only.
function cleanName(name) { return String(name || '').replace(/[\p{Extended_Pictographic}\p{Co}\p{Cn}\uFE0E\uFE0F\u200D\u20E3]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 24); }
function applyProfile() {
  if (!state.profileName) return;
  $('#hiTag').textContent = `${t.hiShort(state.profileName)} · ${t.brandTag}`;
  const say = $('#sayStart'); if (say) say.textContent = t.askHello(state.profileName);
}
function liffIdForThisChannel() { const ch = new URLSearchParams(location.search).get('ch'); const ids = CONFIG.LIFF_IDS || {}; return ids[ch] || ids.published || ''; }
async function initLiff() {
  const liffId = liffIdForThisChannel();
  if (!liffId || !window.liff) return;
  try {
    await liff.init({ liffId });
    state.liffReady = true; state.inClient = liff.isInClient();
    if (liff.isLoggedIn()) { try { const p = await liff.getProfile(); state.profileName = cleanName(p.displayName); applyProfile(); } catch { /* no profile scope */ } }
  } catch (e) { console.warn('liff.init failed', e); }
}

// ---------- boot ----------
function applyBackground(q) {
  let bg = q.get('bg');
  try { if (bg) localStorage.setItem('mep.bg', bg); else bg = localStorage.getItem('mep.bg'); } catch { /* ignore */ }
  document.body.classList.toggle('bg-vector', bg === 'vector');
}
function boot() {
  const q = new URLSearchParams(location.search);
  const ls = q.get('liff.state'); // LIFF secondary-redirect form of the permanent link, e.g. "?src=richmenu"
  if (ls) { try { new URLSearchParams(ls.startsWith('?') ? ls : ls.slice(ls.indexOf('?'))).forEach((v, k) => { if (!q.has(k)) q.set(k, v); }); } catch { /* ignore */ } }
  applyBackground(q);
  const fromUrl = planFromUrl(q), stored = loadStored(), src = q.get('src') || '';
  if (fromUrl) { const { _lang, ...p } = fromUrl; state.plan = { ...DEFAULTS, ...p }; AMOUNT_KEYS.forEach((k) => state.entered.add(k)); state.step = 'result'; if (_lang === 'en' || _lang === 'th') state.lang = _lang; }
  else if (stored?.plan) { state.plan = { ...DEFAULTS, goals: [], loans: [], ...stored.plan }; (stored.entered || []).forEach((k) => state.entered.add(k)); if (stored.lang) state.lang = stored.lang; state.step = complete() && src !== 'richmenu' ? 'result' : 'start'; }
  else if (navigator.language && !navigator.language.startsWith('th')) state.lang = 'en';
  if (!Array.isArray(state.plan.loans)) state.plan.loans = [];
  if (!Array.isArray(state.plan.goals)) state.plan.goals = [];
  t = STR[state.lang]; fmt = makeFmt(state.lang); document.documentElement.lang = state.lang;
  $('#lang').addEventListener('click', () => setLang(state.lang === 'th' ? 'en' : 'th'));
  $('#videoTop').addEventListener('click', openVideo);
  render();
  let seen = false; try { seen = !!localStorage.getItem(VIDEO_KEY); } catch { /* ignore */ }
  if (state.step === 'start' && !seen && !q.has('novideo')) setTimeout(openVideo, 700);
  if (window.liff) initLiff(); else document.querySelector('script[src*="liff"]')?.addEventListener('load', initLiff);
}
boot();

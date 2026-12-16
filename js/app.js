// Money Easy Planner: two steps. 1) น้องเติม asks for six numbers. 2) the chart and what it means.
import { CONFIG } from './config.js';
import { DEFAULTS, summarize, project, BEST_CASE_BONUS, BUFFER_MONTHS } from './engine.js';
import { STR, makeFmt } from './i18n.js';
import { drawChart, COLORS, SERIES } from './chart.js';
import { ic } from './icons.js';

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const BASIC_KEYS = ['age', 'retireAge', 'income', 'expense', 'savings', 'savingsRate', 'invest', 'growth'];
const AMOUNT_KEYS = ['age', 'retireAge', 'income', 'expense', 'savings', 'invest']; // the customer must type these; rates come with a suggested value
const DETAIL_KEYS = ['inflation', 'salaryGrowth', 'retireSpendPct', 'endAge', 'pension', 'extraMonthly'];
const URL_KEYS = { age: 'a', retireAge: 'r', income: 'i', expense: 'e', savings: 's', savingsRate: 'sr', invest: 'v', growth: 'g', inflation: 'inf', salaryGrowth: 'sg', retireSpendPct: 'rp', endAge: 'ea', pension: 'pn', extraMonthly: 'xm' };
const RATE_KEYS = new Set(['savingsRate', 'growth', 'inflation', 'salaryGrowth']);
const PLACEHOLDER = { age: '35', retireAge: '60', income: '40,000', expense: '25,000', savings: '200,000', invest: '100,000' };
const GROUP_ICON = { you: 'user', monthly: 'wallet', savings: 'piggy', invest: 'sprout' };
const STORE_KEY = 'mep.plan.v2';

const state = {
  lang: 'th',
  step: 'start',                 // 'start' | 'result'
  plan: { ...DEFAULTS, goals: [] },
  entered: new Set(),            // which amount fields the person has typed
  summary: null,
  hoverAge: null,
  liffReady: false,
  inClient: false,
  profileName: null,
  foldOpen: false,
};
let t = STR.th, fmt = makeFmt('th'), geom = null;

// ---------- url / storage ----------
function planFromUrl() {
  const q = new URLSearchParams(location.search);
  if (![...q.keys()].some((k) => Object.values(URL_KEYS).includes(k))) return null;
  const p = { goals: [] };
  for (const [k, short] of Object.entries(URL_KEYS)) if (q.has(short)) p[k] = Number(q.get(short));
  for (const g of q.getAll('gl')) { const [age, amount, label] = g.split(':'); p.goals.push({ age: +age, amount: +amount, label: label ? decodeURIComponent(label) : '' }); }
  if (q.get('lang')) p._lang = q.get('lang');
  return p;
}
function planToQuery(plan, lang) {
  const q = new URLSearchParams();
  for (const [k, short] of Object.entries(URL_KEYS)) if (plan[k] !== DEFAULTS[k]) q.set(short, String(plan[k]));
  for (const g of plan.goals || []) q.append('gl', `${g.age}:${g.amount}:${encodeURIComponent(g.label || '')}`);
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
function toast(msg) { const el = $('#toast'); el.textContent = msg; el.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(() => { el.hidden = true; }, 1800); }

function say(text) {
  return `<div class="say"><div class="m"><img src="mascot/nong-term-poster.png" alt=""></div>
    <div class="bubble"><div class="who">${esc(t.mascot)}</div><div class="txt">${text}</div></div></div>`;
}

function fieldHtml(key, { placeholder = '', value = '', hint = '' } = {}) {
  const [label, unit] = t.inputs[key];
  return `<div class="field" data-f="${key}"><label for="f-${key}">${esc(label)}</label>
    <div class="unit"><input id="f-${key}" inputmode="decimal" autocomplete="off" enterkeyhint="next" placeholder="${esc(placeholder)}" value="${esc(value)}"><span>${esc(unit)}</span></div>
    ${hint ? `<div class="hint">${esc(hint)}</div>` : ''}</div>`;
}
function bindField(root, key, onChange) {
  const input = $(`#f-${key}`, root);
  input.addEventListener('input', () => {
    const v = parseNum(input.value);
    if (Number.isNaN(v)) { state.entered.delete(key); } else { state.plan[key] = v; state.entered.add(key); }
    input.closest('.field').classList.toggle('miss', false);
    onChange?.();
  });
  input.addEventListener('blur', () => {
    if (!state.entered.has(key) && AMOUNT_KEYS.includes(key)) return;
    const p = summarize(state.plan).params; state.plan = { ...p, goals: state.plan.goals };
    input.value = showNum(key, state.plan[key]);
  });
  input.addEventListener('focus', () => input.select());
}

// ---------- step 1: ask ----------
function renderStart() {
  const root = $('#app');
  const v = (k) => (state.entered.has(k) ? showNum(k, state.plan[k]) : '');
  root.innerHTML = `<section class="view">
    ${say(state.profileName ? t.askHello(state.profileName) : t.ask)}
    <div class="card">
      <div class="fgroup"><h3><span class="ico-badge">${ic(GROUP_ICON.you)}</span>${esc(t.groups.you)}</h3>
        <div class="grid g2">${fieldHtml('age', { placeholder: PLACEHOLDER.age, value: v('age') })}${fieldHtml('retireAge', { placeholder: PLACEHOLDER.retireAge, value: v('retireAge') })}</div></div>
      <div class="fgroup"><h3><span class="ico-badge">${ic(GROUP_ICON.monthly)}</span>${esc(t.groups.monthly)}</h3>
        <div class="grid g2">${fieldHtml('income', { placeholder: PLACEHOLDER.income, value: v('income') })}${fieldHtml('expense', { placeholder: PLACEHOLDER.expense, value: v('expense') })}</div></div>
      <div class="fgroup"><h3><span class="ico-badge">${ic(GROUP_ICON.savings)}</span>${esc(t.groups.savings)}</h3>
        <div class="grid g2">${fieldHtml('savings', { placeholder: PLACEHOLDER.savings, value: v('savings') })}${fieldHtml('savingsRate', { value: showNum('savingsRate', state.plan.savingsRate), hint: t.rateHint })}</div></div>
      <div class="fgroup"><h3><span class="ico-badge orange">${ic(GROUP_ICON.invest)}</span>${esc(t.groups.invest)}</h3>
        <div class="grid g2">${fieldHtml('invest', { placeholder: PLACEHOLDER.invest, value: v('invest') })}${fieldHtml('growth', { value: showNum('growth', state.plan.growth), hint: t.growthHint })}</div></div>
      <div class="actions"><button class="btn orange big" id="go" type="button">${ic('chartUp')}${esc(t.seeChart)}</button>
        <p class="tiny faint" style="text-align:center">${esc(t.privacy)}</p></div>
    </div>
    ${footerHtml()}
  </section>`;
  for (const k of BASIC_KEYS) bindField(root, k, () => { $('#go').disabled = !complete(); });
  $('#go').disabled = !complete();
  $('#go').addEventListener('click', () => {
    if (!complete()) { for (const k of AMOUNT_KEYS) if (!state.entered.has(k)) $(`[data-f="${k}"]`, root).classList.add('miss'); $(`[data-f="${AMOUNT_KEYS.find((k) => !state.entered.has(k))}"] input`, root)?.focus(); return; }
    const p = summarize(state.plan).params; state.plan = { ...p, goals: state.plan.goals };
    state.step = 'result'; store(); render(); window.scrollTo({ top: 0 });
  });
  const inputs = [...root.querySelectorAll('input')];
  inputs.forEach((el, i) => el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); (inputs[i + 1] || $('#go')).focus(); } }));
}

// ---------- step 2: result ----------
function recompute() { state.summary = summarize(state.plan); state.summary.fmt = fmt.money; }

function notesHtml() {
  const s = state.summary, p = s.params, c = t.cards, out = [];
  const ro = s.lastsTo.base;
  let gap = ro === null ? c.gapOk(p.endAge, fmt.money(s.atEnd.base)) : c.gapShort(Math.floor(ro), p.endAge, Math.ceil(p.endAge - ro));
  if (s.lastsTo.cash !== null && (ro === null || s.lastsTo.cash < ro)) gap += c.gapCashWarn(Math.floor(s.lastsTo.cash));
  out.push(`<div class="note ${ro === null ? 'good' : 'bad'}">${ic(ro === null ? 'sparkle' : 'alert')}<div><b>${esc(c.gapTitle)}</b>${esc(gap)}</div></div>`);
  let move;
  if (ro === null) {
    const bump = Math.max(500, Math.round((p.income * 0.05) / 500) * 500);
    const extraEnd = project({ ...p, extraMonthly: p.extraMonthly + bump }, 'base').atEnd - s.atEnd.base;
    move = c.moveFine(fmt.moneyFull(bump), fmt.money(extraEnd));
  } else {
    const o = [];
    if (s.extraNeeded !== null && s.extraNeeded > 0 && s.extraNeeded <= Math.max(0, p.income - p.expense) + p.income * 0.1) o.push(c.moveExtra(fmt.moneyFull(s.extraNeeded)));
    if (s.expenseCut !== null && s.expenseCut > 0 && s.expenseCut <= p.expense * 0.5) o.push(c.moveCut(fmt.moneyFull(s.expenseCut)));
    if (s.retireLater !== null && s.retireLater > 0 && s.retireLater <= 15) o.push(c.moveLater(s.retireLater, p.retireAge + s.retireLater));
    move = o.length ? o.slice(0, 2).join(' · ') : c.moveNone;
  }
  out.push(`<div class="note warn">${ic('bulb')}<div><b>${esc(c.moveTitle)}</b>${esc(move)}</div></div>`);
  return out.join('');
}

/** Monthly spending in the first year after retirement, in future baht (what the retireSpendPct field controls). */
function retireSpend(p) { return p.expense * (p.retireSpendPct / 100) * Math.pow(1 + p.inflation / 100, p.retireAge - p.age); }

function renderResult() {
  recompute();
  const root = $('#app'), s = state.summary, p = s.params, c = t.cards;
  const last = s.lastsTo.base;
  const cardsHtml = () => notesHtml();
  root.innerHTML = `<section class="view">
    ${say(t.verdict[mood()](last === null ? null : Math.floor(last), p.endAge))}
    <div class="card">
      <div class="hero-k">${esc(t.headline)}</div>
      <div class="hero-n ${last !== null ? 'short' : ''}"><b id="lastAge">${last === null ? esc(t.beyond(p.endAge)) : Math.floor(last)}</b><span>${esc(t.years)}</span></div>
      <div class="hero-sub">${esc(t.headlineSub(p.retireAge, fmt.money(s.atRetire.base)))}<br>${esc(t.spendAfter(fmt.moneyFull(retireSpend(p))))}</div>
      <div class="chart-wrap"><canvas id="chart" role="img" aria-label="${esc(t.chartAria)}"></canvas><div class="tip" id="tip" hidden></div></div>
      <ul class="legend">${SERIES.map((k) => `<li style="--c:${COLORS[k]}"><b>${esc(t.series[k])}</b>${esc(t.lastsTo(s.lastsTo[k]))}</li>`).join('')}</ul>
    </div>
    <div class="tiles">${SERIES.map((k) => `<div class="tile" style="--c:${COLORS[k]}"><div class="k">${esc(t.series[k])}</div><div class="v num">${esc(fmt.money(s.atRetire[k]))}</div><div class="s">${esc(c.atAge(p.retireAge))}</div></div>`).join('')}</div>
    <div class="card"><div class="stack" id="notes">${cardsHtml()}</div></div>
    <div class="card"><details class="fold" id="fold" ${state.foldOpen ? 'open' : ''}><summary><span class="ico-badge">${ic('pencil')}</span>${esc(t.moreBtn)}</summary>
      <div class="stack" style="margin-top:14px">
        <div class="grid g2">${DETAIL_KEYS.map((k) => fieldHtml(k, { value: showNum(k, p[k]) })).join('')}</div>
        <h3 class="h-ic"><span class="ico-badge orange">${ic('flag')}</span>${esc(t.goalsTitle)}</h3>
        <div id="goals" class="stack"></div>
        <button class="btn ghost sm" id="addGoal" type="button">${ic('plus')}${esc(t.addGoal)}</button>
      </div></details></div>
    <div class="actions">
      <button class="btn orange big" id="destBtn" type="button">${ic('route')}${esc(CONFIG.DESTINATION[state.lang])}</button>
      <div class="row3"><button class="btn ghost" id="editBtn" type="button">${ic('pencil')}${esc(t.actions.edit)}</button><button class="btn ghost" id="shareBtn" type="button">${ic('globe')}${esc(t.actions.share)}</button><button class="btn ghost" id="talkBtn" type="button">${ic('chat')}${esc(t.actions.talk)}</button></div>
    </div>
    <footer class="foot"><h3>${esc(t.assumptionsTitle)}</h3><ul>${t.assumptions(p, BEST_CASE_BONUS, BUFFER_MONTHS).map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
      <p>${esc(t.disclaimer)}</p><p class="provider">${esc(t.provider(CONFIG.PROVIDER, CONFIG.SUPPORT_EMAIL))}</p></footer>
  </section>`;

  $('#fold').addEventListener('toggle', () => { state.foldOpen = $('#fold').open; });
  const live = () => { recompute(); refreshResult(); store(); };
  for (const k of DETAIL_KEYS) bindField(root, k, live);
  renderGoals(live);
  $('#addGoal').addEventListener('click', () => { state.plan.goals.push({ age: Math.min(state.plan.age + 5, state.plan.endAge), amount: 500000, label: '' }); renderGoals(live); live(); });
  $('#editBtn').addEventListener('click', () => { state.step = 'start'; store(); render(); window.scrollTo({ top: 0 }); });
  $('#shareBtn').addEventListener('click', onShare);
  $('#talkBtn').addEventListener('click', onTalk);
  $('#destBtn').addEventListener('click', () => openUrl(CONFIG.DESTINATION.url));
  bindChart();
  paint();
  if (document.fonts?.ready) document.fonts.ready.then(() => paint());
  store();
}

/** Light refresh after a detail edit: numbers and chart only, so open inputs keep focus. */
function refreshResult() {
  const s = state.summary, p = s.params, last = s.lastsTo.base;
  $('#lastAge').textContent = last === null ? t.beyond(p.endAge) : String(Math.floor(last));
  $('.hero-n').classList.toggle('short', last !== null);
  $('.hero-sub').innerHTML = `${esc(t.headlineSub(p.retireAge, fmt.money(s.atRetire.base)))}<br>${esc(t.spendAfter(fmt.moneyFull(retireSpend(p))))}`;
  $('#notes').innerHTML = notesHtml();
  $('.say .txt').innerHTML = t.verdict[mood()](last === null ? null : Math.floor(last), p.endAge);
  [...document.querySelectorAll('.legend li')].forEach((li, i) => { li.lastChild.textContent = t.lastsTo(s.lastsTo[SERIES[i]]); });
  [...document.querySelectorAll('.tile .v')].forEach((el, i) => { el.textContent = fmt.money(s.atRetire[SERIES[i]]); });
  paint();
}

function renderGoals(onChange) {
  const box = $('#goals'); if (!box) return; box.innerHTML = '';
  state.plan.goals.forEach((g, i) => {
    const row = document.createElement('div'); row.className = 'goal';
    row.innerHTML = `<div class="field"><label>${esc(t.goalAge)}</label><div class="unit"><input inputmode="numeric" value="${g.age}"></div></div>
      <div class="field"><label>${esc(t.goalAmount)}</label><div class="unit"><input inputmode="decimal" value="${fmt.int(g.amount)}"></div></div>
      <div class="field"><label>&nbsp;</label><div class="unit"><input placeholder="${esc(t.goalLabel)}" value="${esc(g.label || '')}"></div></div>
      <button class="x" type="button" aria-label="${esc(t.remove)}">✕</button>`;
    const [ageIn, amtIn, lblIn] = row.querySelectorAll('input');
    ageIn.addEventListener('input', () => { const v = parseNum(ageIn.value); if (!Number.isNaN(v)) { g.age = v; onChange(); } });
    amtIn.addEventListener('input', () => { const v = parseNum(amtIn.value); if (!Number.isNaN(v)) { g.amount = v; onChange(); } });
    amtIn.addEventListener('blur', () => { amtIn.value = fmt.int(g.amount); });
    lblIn.addEventListener('input', () => { g.label = lblIn.value; store(); });
    row.querySelector('.x').addEventListener('click', () => { state.plan.goals.splice(i, 1); renderGoals(onChange); onChange(); });
    box.appendChild(row);
  });
}

function paint() {
  const canvas = $('#chart'); if (!canvas) return;
  geom = drawChart(canvas, { results: state.summary.results, params: state.summary.params, fmt, labels: { retireMarker: t.retireMarker, series: t.series }, hoverAge: state.hoverAge });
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

function footerHtml() {
  return `<footer class="foot"><p>${esc(t.disclaimer)}</p><p class="provider">${esc(t.provider(CONFIG.PROVIDER, CONFIG.SUPPORT_EMAIL))}</p></footer>`;
}

// ---------- actions ----------
function shareUrl() {
  const q = planToQuery(state.summary.params, state.lang);
  if (state.liffReady && state.inClient && window.liff?.permanentLink?.createUrlBy) {
    return liff.permanentLink.createUrlBy(`${location.origin}${location.pathname}?${q}`).catch(() => `${CONFIG.PUBLIC_URL}?${q}`);
  }
  return Promise.resolve(`${CONFIG.PUBLIC_URL}?${q}`);
}
function shareFlex(url) {
  const s = state.summary, p = s.params;
  const row = (label, value, color) => ({ type: 'box', layout: 'horizontal', contents: [
    { type: 'box', layout: 'vertical', width: '12px', height: '3px', backgroundColor: color, cornerRadius: '2px', offsetTop: '9px' },
    { type: 'text', text: label, size: 'sm', color: '#555555', flex: 20, margin: 'md' },
    { type: 'text', text: value, size: 'sm', color: '#111111', align: 'end', flex: 55 } ] });
  return { type: 'flex', altText: t.shareText(s), contents: { type: 'bubble',
    hero: { type: 'image', url: `${CONFIG.PUBLIC_URL}mascot/nong-term-poster.png`, size: 'full', aspectRatio: '20:13', aspectMode: 'fit', backgroundColor: '#e8f1fb' },
    body: { type: 'box', layout: 'vertical', spacing: 'md', contents: [
      { type: 'text', text: t.shareTitle, weight: 'bold', size: 'lg', color: '#000000', wrap: true, maxLines: 2 },
      { type: 'text', text: t.headlineSub(p.retireAge, fmt.money(s.atRetire.base)), size: 'sm', color: '#999999', wrap: true, maxLines: 2 },
      { type: 'box', layout: 'vertical', spacing: 'sm', contents: SERIES.map((k) => row(t.series[k], t.lastsTo(s.lastsTo[k]), COLORS[k])) } ] },
    footer: { type: 'box', layout: 'vertical', spacing: 'sm', contents: [
      { type: 'button', style: 'primary', height: 'sm', color: '#0b5fb5', action: { type: 'uri', label: t.actions.open, uri: url } },
      { type: 'box', layout: 'horizontal', spacing: 'sm', margin: 'md', contents: [
        { type: 'image', url: `${CONFIG.PUBLIC_URL}mascot/nong-term-face.png`, size: 'xxs', flex: 0 },
        { type: 'text', text: t.title, size: 'xs', color: '#999999', gravity: 'center', flex: 1 } ] } ] } } };
}
async function onShare() {
  const url = await shareUrl();
  try {
    if (state.liffReady && liff.isApiAvailable && liff.isApiAvailable('shareTargetPicker')) { await liff.shareTargetPicker([shareFlex(url)], { isMultiple: true }); return; }
  } catch (e) { console.warn('shareTargetPicker failed', e); }
  if (navigator.share) { try { await navigator.share({ title: t.shareTitle, text: t.shareText(state.summary), url }); return; } catch { /* cancelled */ } }
  try { await navigator.clipboard.writeText(url); toast(t.actions.copied); } catch { prompt('URL', url); }
}
async function onTalk() {
  const text = t.talkText(state.summary);
  if (state.liffReady && state.inClient) {
    try { const ctx = liff.getContext(); if (ctx && ['utou', 'group', 'room'].includes(ctx.type)) { await liff.sendMessages([{ type: 'text', text }]); liff.closeWindow(); return; } }
    catch (e) { console.warn('sendMessages failed', e); }
  }
  openUrl(`https://line.me/R/oaMessage/${encodeURIComponent(CONFIG.OA_ID)}/?${encodeURIComponent(text)}`);
}
function openUrl(url) {
  if (state.liffReady && state.inClient) { try { liff.openWindow({ url, external: true }); return; } catch { /* fall through */ } }
  window.open(url, '_blank', 'noopener');
}

// ---------- language / render ----------
function setLang(lang) { state.lang = lang; t = STR[lang]; fmt = makeFmt(lang); document.documentElement.lang = lang; $('#lang').textContent = lang === 'th' ? 'EN' : 'ไทย'; store(); render(); }
function render() { if (state.step === 'result') renderResult(); else renderStart(); }

// ---------- LIFF ----------
function liffIdForThisChannel() { const ch = new URLSearchParams(location.search).get('ch'); const ids = CONFIG.LIFF_IDS || {}; return ids[ch] || ids.published || ''; }
async function initLiff() {
  const liffId = liffIdForThisChannel();
  if (!liffId || !window.liff) return;
  try {
    await liff.init({ liffId });
    state.liffReady = true; state.inClient = liff.isInClient();
    if (liff.isLoggedIn()) { try { const p = await liff.getProfile(); state.profileName = p.displayName; if (state.step === 'start') render(); } catch { /* no profile scope */ } }
  } catch (e) { console.warn('liff.init failed', e); }
}

// ---------- boot ----------
function boot() {
  const q = new URLSearchParams(location.search);
  const fromUrl = planFromUrl(), stored = loadStored(), src = q.get('src') || '';
  if (fromUrl) { const { _lang, ...p } = fromUrl; state.plan = { ...DEFAULTS, ...p }; AMOUNT_KEYS.forEach((k) => state.entered.add(k)); state.step = 'result'; if (_lang === 'en' || _lang === 'th') state.lang = _lang; }
  else if (stored?.plan) { state.plan = { ...DEFAULTS, ...stored.plan }; (stored.entered || []).forEach((k) => state.entered.add(k)); if (stored.lang) state.lang = stored.lang; state.step = complete() && src !== 'richmenu' ? 'result' : 'start'; }
  else if (navigator.language && !navigator.language.startsWith('th')) state.lang = 'en';
  t = STR[state.lang]; fmt = makeFmt(state.lang); document.documentElement.lang = state.lang;
  $('#lang').textContent = state.lang === 'th' ? 'EN' : 'ไทย';
  $('#lang').addEventListener('click', () => setLang(state.lang === 'th' ? 'en' : 'th'));
  render();
  if (window.liff) initLiff(); else document.querySelector('script[src*="liff"]')?.addEventListener('load', initLiff);
}
boot();

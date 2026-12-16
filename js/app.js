import { CONFIG } from './config.js';
import { DEFAULTS, summarize, project, BEST_CASE_BONUS, BUFFER_MONTHS } from './engine.js';
import { STR, makeFmt } from './i18n.js';
import { drawChart, COLORS, SERIES } from './chart.js';

const $ = (id) => document.getElementById(id);
const BASIC_KEYS = ['age', 'retireAge', 'income', 'expense', 'savings', 'savingsRate', 'invest', 'growth'];
const DETAIL_KEYS = ['inflation', 'salaryGrowth', 'retireSpendPct', 'endAge', 'pension', 'extraMonthly'];
const URL_KEYS = { age: 'a', retireAge: 'r', income: 'i', expense: 'e', savings: 's', savingsRate: 'sr', invest: 'v', growth: 'g', inflation: 'inf', salaryGrowth: 'sg', retireSpendPct: 'rp', endAge: 'ea', pension: 'pn', extraMonthly: 'xm' };
const RATE_KEYS = new Set(['savingsRate', 'growth', 'inflation', 'salaryGrowth']);
const STORE_KEY = 'mep.plan.v1';

const state = {
  lang: 'th',
  plan: { ...DEFAULTS, goals: [] },
  summary: null,
  hoverAge: null,
  liffReady: false,
  inClient: false,
  profileName: null,
};

// ---------- persistence / url ----------
function planFromUrl() {
  const q = new URLSearchParams(location.search);
  if (![...q.keys()].some((k) => Object.values(URL_KEYS).includes(k))) return null;
  const p = {};
  for (const [k, short] of Object.entries(URL_KEYS)) if (q.has(short)) p[k] = Number(q.get(short));
  const goals = [];
  for (const g of q.getAll('gl')) { const [age, amount, label] = g.split(':'); goals.push({ age: +age, amount: +amount, label: label ? decodeURIComponent(label) : '' }); }
  p.goals = goals;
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
function loadStored() { try { return JSON.parse(localStorage.getItem(STORE_KEY)); } catch { return null; } }
function store() { try { localStorage.setItem(STORE_KEY, JSON.stringify({ plan: state.plan, lang: state.lang })); } catch { /* private mode */ } }

// ---------- formatting helpers ----------
let fmt = makeFmt('th');
let t = STR.th;
const parseNum = (s) => { const v = parseFloat(String(s).replace(/[^0-9.\-]/g, '')); return Number.isFinite(v) ? v : 0; };
const showNum = (key, v) => (RATE_KEYS.has(key) ? String(v) : (key === 'age' || key === 'retireAge' || key === 'endAge' ? String(v) : fmt.int(v)));

// ---------- build inputs ----------
function makeField(key, wide = false) {
  const [label, unit] = t.inputs[key];
  const el = document.createElement('div');
  el.className = 'field' + (wide ? ' wide' : '');
  el.innerHTML = `<label for="f-${key}">${label}</label><div class="in"><input id="f-${key}" inputmode="decimal" autocomplete="off" enterkeyhint="done"><span class="unit">${unit}</span></div>`;
  const input = el.querySelector('input');
  input.value = showNum(key, state.plan[key]);
  input.addEventListener('input', () => { state.plan[key] = parseNum(input.value); recompute(); });
  input.addEventListener('blur', () => { state.plan = { ...state.summary.params, goals: state.plan.goals }; input.value = showNum(key, state.plan[key]); });
  input.addEventListener('focus', () => input.select());
  return el;
}
function buildInputs() {
  const basics = $('basics'); basics.innerHTML = '';
  for (const k of BASIC_KEYS) basics.appendChild(makeField(k));
  const detail = $('detail'); detail.innerHTML = '';
  for (const k of DETAIL_KEYS) detail.appendChild(makeField(k));
  renderGoals();
}
function renderGoals() {
  const box = $('goals'); box.innerHTML = '';
  state.plan.goals.forEach((g, i) => {
    const row = document.createElement('div'); row.className = 'goal';
    row.innerHTML = `
      <div class="field"><label>${t.goalAge}</label><div class="in"><input inputmode="numeric" value="${g.age}"></div></div>
      <div class="field"><label>${t.goalAmount}</label><div class="in"><input inputmode="decimal" value="${fmt.int(g.amount)}"></div></div>
      <div class="field"><label>&nbsp;</label><div class="in"><input placeholder="${t.goalLabel}" value="${g.label || ''}"></div></div>
      <button class="x" type="button" aria-label="${t.remove}">✕</button>`;
    const [ageIn, amtIn, lblIn] = row.querySelectorAll('input');
    ageIn.addEventListener('input', () => { g.age = parseNum(ageIn.value); recompute(); });
    amtIn.addEventListener('input', () => { g.amount = parseNum(amtIn.value); recompute(); });
    amtIn.addEventListener('blur', () => { amtIn.value = fmt.int(g.amount); });
    lblIn.addEventListener('input', () => { g.label = lblIn.value; });
    row.querySelector('.x').addEventListener('click', () => { state.plan.goals.splice(i, 1); renderGoals(); recompute(); });
    box.appendChild(row);
  });
}

// ---------- compute + render ----------
function recompute() {
  state.summary = summarize(state.plan);
  state.summary.fmt = fmt.money;
  renderHero();
  renderCards();
  renderAssumptions();
  store();
}

function renderHero() {
  const s = state.summary, p = s.params;
  $('headline').textContent = t.headline;
  const last = s.lastsTo.base;
  const n = $('lastAge');
  n.textContent = last === null ? t.beyond(p.endAge) : String(Math.floor(last));
  $('lastUnit').textContent = t.years;
  $('lastAge').parentElement.classList.toggle('short', last !== null && last < p.endAge);
  $('headlineSub').textContent = t.headlineSub(p.retireAge, fmt.money(s.atRetire.base));
  const legend = $('legend'); legend.innerHTML = '';
  for (const k of SERIES) {
    const li = document.createElement('li');
    li.style.setProperty('--c', COLORS[k]);
    li.innerHTML = `<b>${t.series[k]}</b>${t.lastsTo(s.lastsTo[k])}`;
    legend.appendChild(li);
  }
  paint();
}

let geom = null;
function paint() {
  const canvas = $('chart');
  geom = drawChart(canvas, { results: state.summary.results, params: state.summary.params, fmt, labels: { retireMarker: t.retireMarker, series: t.series }, hoverAge: state.hoverAge });
  const tip = $('tip');
  if (geom.hover) {
    const h = geom.hover;
    tip.innerHTML = `<b>${t.tipAge(h.age)}</b>` + SERIES.map((k) => `<div><i style="background:${COLORS[k]}"></i>${t.series[k]} ${fmt.money(h.values[k])}</div>`).join('');
    tip.hidden = false;
    const w = tip.offsetWidth, cw = canvas.clientWidth;
    const left = Math.min(Math.max(h.x, w / 2 + 4), cw - w / 2 - 4);
    tip.style.left = `${left}px`;
  } else tip.hidden = true;
}

function renderCards() {
  const s = state.summary, p = s.params, c = t.cards;
  const cards = [];
  cards.push({ color: COLORS.base, title: c.retireTitle(p.retireAge), big: fmt.money(s.atRetire.base), body: c.retireBody(fmt.money(s.atRetire.best), fmt.money(s.atRetire.base), fmt.money(s.atRetire.cash)) });
  const ro = s.lastsTo.base;
  let gap = ro === null ? c.gapOk(p.endAge, fmt.money(s.atEnd.base)) : c.gapShort(Math.floor(ro), p.endAge, Math.ceil(p.endAge - ro));
  if (s.lastsTo.cash !== null && (ro === null || s.lastsTo.cash < ro)) gap += c.gapCashWarn(Math.floor(s.lastsTo.cash));
  cards.push({ color: ro === null ? COLORS.base : '#B3261E', title: c.gapTitle, body: gap });
  let move;
  if (ro === null) {
    const bump = Math.max(500, Math.round((p.income * 0.05) / 500) * 500);
    const extraEnd = project({ ...p, extraMonthly: p.extraMonthly + bump }, 'base').atEnd - s.atEnd.base;
    move = c.moveFine(fmt.moneyFull(bump), fmt.money(extraEnd));
  } else {
    const options = [];
    if (s.extraNeeded !== null && s.extraNeeded > 0 && s.extraNeeded <= Math.max(0, p.income - p.expense) + p.income * 0.1) options.push(c.moveExtra(fmt.moneyFull(s.extraNeeded)));
    if (s.expenseCut !== null && s.expenseCut > 0 && s.expenseCut <= p.expense * 0.5) options.push(c.moveCut(fmt.moneyFull(s.expenseCut)));
    if (s.retireLater !== null && s.retireLater > 0 && s.retireLater <= 15) options.push(c.moveLater(s.retireLater, p.retireAge + s.retireLater));
    move = options.length ? options.slice(0, 2).join(' · ') : c.moveNone;
  }
  cards.push({ color: COLORS.best, title: c.moveTitle, body: move });
  const box = $('cards'); box.innerHTML = '';
  for (const k of cards) {
    const el = document.createElement('article'); el.className = 'card'; el.style.setProperty('--c', k.color);
    el.innerHTML = `<h3>${k.title}</h3>${k.big ? `<p class="big">${k.big}</p>` : ''}<p>${k.body}</p>`;
    box.appendChild(el);
  }
}

function renderAssumptions() {
  $('assumptionsTitle').textContent = t.assumptionsTitle;
  const ul = $('assumptions'); ul.innerHTML = '';
  for (const line of t.assumptions(state.summary.params, BEST_CASE_BONUS, BUFFER_MONTHS)) { const li = document.createElement('li'); li.textContent = line; ul.appendChild(li); }
  $('disclaimer').textContent = t.disclaimer;
  $('provider').textContent = t.provider(CONFIG.PROVIDER, CONFIG.SUPPORT_EMAIL);
}

function renderStatic() {
  document.documentElement.lang = state.lang;
  $('lang').textContent = state.lang === 'th' ? 'EN' : 'ไทย';
  $('basicsTitle').textContent = t.basicsTitle;
  const open = $('moreBtn').getAttribute('aria-expanded') === 'true';
  $('moreBtn').textContent = open ? t.lessBtn : t.moreBtn;
  $('goalsTitle').textContent = t.goalsTitle;
  $('addGoal').textContent = `+ ${t.addGoal}`;
  $('destBtn').textContent = CONFIG.DESTINATION[state.lang];
  $('saveBtn').textContent = t.actions.save;
  $('shareBtn').textContent = t.actions.share;
  $('talkBtn').textContent = t.actions.talk;
  if (state.profileName) { $('hello').textContent = t.hello(state.profileName); $('hello').hidden = false; }
}

function setLang(lang) {
  state.lang = lang; t = STR[lang]; fmt = makeFmt(lang);
  renderStatic(); buildInputs(); recompute();
}

// ---------- actions ----------
function toast(msg) { const el = $('toast'); el.textContent = msg; el.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(() => { el.hidden = true; }, 1800); }

function shareUrl() {
  const q = planToQuery(state.summary.params, state.lang);
  if (state.liffReady && window.liff && liff.isInClient() && liff.permanentLink?.createUrlBy) {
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
  return {
    type: 'flex', altText: t.shareText(s),
    contents: {
      type: 'bubble',
      body: { type: 'box', layout: 'vertical', spacing: 'md', contents: [
        { type: 'text', text: t.shareTitle, weight: 'bold', size: 'lg', color: '#000000', wrap: true, maxLines: 2 },
        { type: 'text', text: t.headlineSub(p.retireAge, fmt.money(s.atRetire.base)), size: 'sm', color: '#999999', wrap: true, maxLines: 2 },
        { type: 'box', layout: 'vertical', spacing: 'sm', contents: SERIES.map((k) => row(t.series[k], t.lastsTo(s.lastsTo[k]), COLORS[k])) },
      ] },
      footer: { type: 'box', layout: 'vertical', spacing: 'sm', contents: [
        { type: 'button', style: 'primary', height: 'sm', color: '#0E8A6B', action: { type: 'uri', label: t.actions.share, uri: url } },
        { type: 'box', layout: 'horizontal', spacing: 'sm', margin: 'md', contents: [
          { type: 'image', url: `${CONFIG.PUBLIC_URL}icon-128.png`, size: 'xxs', flex: 0 },
          { type: 'text', text: t.title, size: 'xs', color: '#999999', gravity: 'center', flex: 1 },
        ] },
      ] },
    },
  };
}

async function onShare() {
  const url = await shareUrl();
  try {
    if (state.liffReady && liff.isApiAvailable && liff.isApiAvailable('shareTargetPicker')) {
      const res = await liff.shareTargetPicker([shareFlex(url)], { isMultiple: true });
      if (res) toast(t.actions.saved.replace(/.*/, '✓'));
      return;
    }
  } catch (e) { console.warn('shareTargetPicker failed', e); }
  if (navigator.share) { try { await navigator.share({ title: t.shareTitle, text: t.shareText(state.summary), url }); return; } catch { /* cancelled */ } }
  try { await navigator.clipboard.writeText(url); toast(t.actions.copied); } catch { prompt('URL', url); }
}

async function onTalk() {
  const text = t.talkText(state.summary);
  if (state.liffReady && state.inClient) {
    try {
      const ctx = liff.getContext();
      if (ctx && ['utou', 'group', 'room'].includes(ctx.type)) {
        await liff.sendMessages([{ type: 'text', text }]);
        liff.closeWindow();
        return;
      }
    } catch (e) { console.warn('sendMessages failed', e); }
  }
  const url = `https://line.me/R/oaMessage/${encodeURIComponent(CONFIG.OA_ID)}/?${encodeURIComponent(text)}`;
  openUrl(url);
}

function openUrl(url) {
  if (state.liffReady && state.inClient) { try { liff.openWindow({ url, external: true }); return; } catch { /* fall through */ } }
  window.open(url, '_blank', 'noopener');
}

// ---------- chart interaction ----------
function bindChart() {
  const c = $('chart');
  const toAge = (clientX) => { const r = c.getBoundingClientRect(); const x = clientX - r.left; if (!geom) return null; return geom.aMin + ((x - geom.x0) / (geom.x1 - geom.x0)) * (geom.aMax - geom.aMin); };
  c.addEventListener('pointermove', (e) => { state.hoverAge = toAge(e.clientX); paint(); });
  c.addEventListener('pointerdown', (e) => { state.hoverAge = toAge(e.clientX); paint(); });
  c.addEventListener('pointerleave', () => { state.hoverAge = null; paint(); });
  window.addEventListener('resize', () => paint());
}

// ---------- LIFF ----------
function liffIdForThisChannel() {
  const ch = new URLSearchParams(location.search).get('ch');
  const ids = CONFIG.LIFF_IDS || {};
  return ids[ch] || ids.published || '';
}

async function initLiff() {
  const liffId = liffIdForThisChannel();
  if (!liffId || !window.liff) return;
  try {
    await liff.init({ liffId });
    state.liffReady = true;
    state.inClient = liff.isInClient();
    if (liff.isLoggedIn()) {
      try { const p = await liff.getProfile(); state.profileName = p.displayName; renderStatic(); } catch { /* no profile scope */ }
    }
    try { const l = liff.getAppLanguage ? liff.getAppLanguage() : liff.getLanguage(); if (!planFromUrl()?._lang && !loadStored() && l && !l.startsWith('th')) setLang('en'); } catch { /* ignore */ }
  } catch (e) { console.warn('liff.init failed', e); }
}

// ---------- boot ----------
function boot() {
  const fromUrl = planFromUrl();
  const stored = loadStored();
  if (fromUrl) { const { _lang, ...p } = fromUrl; state.plan = { ...DEFAULTS, ...p }; if (_lang === 'en' || _lang === 'th') state.lang = _lang; }
  else if (stored?.plan) { state.plan = { ...DEFAULTS, ...stored.plan }; if (stored.lang) state.lang = stored.lang; }
  else if (navigator.language && !navigator.language.startsWith('th')) state.lang = 'en';
  t = STR[state.lang]; fmt = makeFmt(state.lang);

  renderStatic(); buildInputs(); recompute(); bindChart();

  $('lang').addEventListener('click', () => setLang(state.lang === 'th' ? 'en' : 'th'));
  $('moreBtn').addEventListener('click', () => { const b = $('moreBtn'); const open = b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', String(open)); $('moreBody').hidden = !open; b.textContent = open ? t.lessBtn : t.moreBtn; });
  $('addGoal').addEventListener('click', () => { state.plan.goals.push({ age: Math.min(state.plan.age + 5, state.plan.endAge), amount: 500000, label: '' }); renderGoals(); recompute(); });
  $('saveBtn').addEventListener('click', () => { store(); toast(t.actions.saved); });
  $('shareBtn').addEventListener('click', onShare);
  $('talkBtn').addEventListener('click', onTalk);
  $('destBtn').addEventListener('click', () => openUrl(CONFIG.DESTINATION.url));

  if (window.liff) initLiff(); else document.querySelector('script[src*="liff"]')?.addEventListener('load', initLiff);
  if (document.fonts?.ready) document.fonts.ready.then(() => paint());
}
boot();

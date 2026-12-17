// Three-line projection chart on a canvas. Follows the dataviz rules:
// 2px lines, one y axis, recessive grid, legend + direct end labels, crosshair tooltip.
export const SERIES = ['best', 'base', 'cash'];
export const COLORS = { best: '#e08a2e', base: '#0552e9', cash: '#17895c' }; // ttb palette, validated 2026-12-17 (dataviz validator; contrast relief = legend labels)

const INK = '#15364f', INK2 = '#5f7e93', MUTED = '#8fa7b8', GRID = 'rgba(21,54,79,0.08)', ZONE = 'rgba(31,167,161,0.07)';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}

function niceStep(range, target = 4) {
  const raw = range / target;
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * pow >= raw) return m * pow;
  return 10 * pow;
}

/**
 * Draws the chart. Returns geometry so the caller can map pointer x -> age.
 */
export function drawChart(canvas, { results, params, fmt, labels, hoverAge = null, font = 'Prompt', events = [], range = null }) {
  if (range) {
    const clip = (res) => ({ ...res, series: res.series.filter((r) => r.age >= range[0] && r.age <= range[1]) });
    results = { best: clip(results.best), base: clip(results.base), cash: clip(results.cash) };
    if (results.base.series.length < 2) range = null;
  }
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const W = canvas.clientWidth, H = canvas.clientHeight;
  if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);

  const pad = { l: 8, r: 64, t: 14, b: 26 };
  const x0 = pad.l, x1 = W - pad.r, y0 = pad.t, y1 = H - pad.b;
  const ages = results.base.series.map((r) => r.age);
  if (ages.length < 2) return { X: () => 0, Y: () => 0, aMin: 0, aMax: 1, x0: 0, x1: 1, hover: null, endPoints: {} };
  const aMin = ages[0], aMax = ages[ages.length - 1];
  // Axis top: keep base and cash readable; the best case may leave the chart (labelled at the top).
  let vMax = 0;
  for (const s of SERIES) for (const r of results[s].series) vMax = Math.max(vMax, r.total);
  const readable = Math.max(results.base.peak.total * 2.2, results.cash.peak.total * 1.15, results.best.atRetire * 1.1, 1);
  const vTop = Math.min(Math.max(vMax, 1), readable);
  const step = niceStep(vTop);
  const top = Math.ceil(vTop / step) * step;
  const X = (a) => x0 + ((a - aMin) / (aMax - aMin)) * (x1 - x0);
  const Y = (v) => y1 - (v / top) * (y1 - y0);

  // retirement zone
  const xr = X(params.retireAge);
  ctx.fillStyle = ZONE;
  ctx.fillRect(xr, y0, x1 - xr, y1 - y0);

  // grid + y labels (right side, inside the padding)
  ctx.font = `11px "${font}", system-ui, sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = GRID; ctx.lineWidth = 1;
  for (let v = 0; v <= top + 1e-6; v += step) {
    const y = Math.round(Y(v)) + 0.5;
    ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
    ctx.fillStyle = MUTED; ctx.textAlign = 'left';
    ctx.fillText(fmt.axis(v), x1 + 6, y);
  }
  // baseline
  ctx.strokeStyle = 'rgba(20,30,50,0.16)'; ctx.beginPath(); ctx.moveTo(x0, Math.round(Y(0)) + 0.5); ctx.lineTo(x1, Math.round(Y(0)) + 0.5); ctx.stroke();

  // x labels: start, retire, end
  ctx.fillStyle = INK2; ctx.textBaseline = 'top'; ctx.font = `11px "${font}", system-ui, sans-serif`;
  ctx.textAlign = 'left'; ctx.fillText(String(aMin), x0, y1 + 8);
  ctx.textAlign = 'right'; ctx.fillText(String(aMax), x1, y1 + 8);
  ctx.textAlign = 'center'; ctx.fillStyle = '#0552e9';
  ctx.fillText(`${labels.retireMarker} ${params.retireAge}`, Math.min(Math.max(xr, x0 + 30), x1 - 30), y1 + 8);
  ctx.setLineDash([3, 3]); ctx.strokeStyle = 'rgba(31,167,161,0.6)';
  ctx.beginPath(); ctx.moveTo(Math.round(xr) + 0.5, y0); ctx.lineTo(Math.round(xr) + 0.5, y1); ctx.stroke();
  ctx.setLineDash([]);

  // soft area under the base line (reference: example 4)
  {
    const ser = results.base.series;
    const grad = ctx.createLinearGradient(0, y0, 0, y1);
    grad.addColorStop(0, 'rgba(31,167,161,0.18)'); grad.addColorStop(1, 'rgba(31,167,161,0)');
    ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip();
    ctx.beginPath(); ctx.moveTo(X(ser[0].age), Y(0));
    for (const r of ser) ctx.lineTo(X(r.age), Y(Math.min(top, Math.max(0, r.total))));
    ctx.lineTo(X(ser[ser.length - 1].age), Y(0)); ctx.closePath(); ctx.fillStyle = grad; ctx.fill(); ctx.restore();
  }

  // lines (draw cash first so base/best sit on top)
  const order = ['cash', 'best', 'base'];
  ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.lineWidth = 2;
  const endPoints = {};
  const offChart = [];
  for (const s of order) {
    const ser = results[s].series;
    ctx.save();
    ctx.beginPath(); ctx.rect(x0 - 2, y0 - 2, x1 - x0 + 4, y1 - y0 + 4); ctx.clip();
    ctx.strokeStyle = COLORS[s];
    ctx.beginPath();
    let started = false, lastNonZero = null, exitAge = null;
    for (const r of ser) {
      const x = X(r.age), y = Y(Math.max(0, r.total));
      if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
      if (r.total > 0) lastNonZero = r;
      if (r.total > top && exitAge === null) exitAge = r.age;
    }
    ctx.stroke();
    ctx.restore();
    if (exitAge !== null) offChart.push({ s, exitAge, end: ser[ser.length - 1].total });
    // end-of-money dot
    const ro = results[s].runsOutAge;
    if (ro !== null) {
      const x = X(Math.min(ro, aMax)), y = Y(0);
      ctx.fillStyle = COLORS[s]; ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 2;
    }
    endPoints[s] = { x: X(ser[ser.length - 1].age), y: Y(Math.max(0, ser[ser.length - 1].total)), lastNonZero };
  }

  // label series that left the chart at the top
  for (const o of offChart) {
    const label = `↑ ${labels.series[o.s]} ${fmt.money(o.end)}`;
    ctx.font = `600 11px "${font}", system-ui, sans-serif`;
    const w = ctx.measureText(label).width + 12;
    const lx = Math.min(Math.max(X(o.exitAge) - 4, x0), x1 - w);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = COLORS[o.s]; ctx.lineWidth = 1;
    roundRect(ctx, lx, y0 - 2, w, 18, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = COLORS[o.s]; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(label, lx + 6, y0 + 7);
  }

  // purchase markers on the base line (cash = solid dot, financed = ring)
  ctx.font = `10.5px "${font}", system-ui, sans-serif`; ctx.textBaseline = 'bottom';
  let lastLx = -999;
  for (const e of [...events].sort((a, b) => a.age - b.age)) {
    if (e.age < aMin || e.age > aMax) continue;
    const r = results.base.series.find((q) => q.age === e.age); if (!r) continue;
    const x = X(e.age), y = Y(Math.max(0, r.total));
    ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = e.financed ? '#fff' : '#e08a2e'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = '#e08a2e'; ctx.stroke();
    const label = String(e.label).slice(0, 10);
    const lw = ctx.measureText(label).width;
    let lx = Math.min(Math.max(x - lw / 2, x0), x1 - lw);
    if (lx < lastLx + 6) continue; // skip a label that would collide
    lastLx = lx + lw;
    ctx.fillStyle = '#b86a14'; ctx.textAlign = 'left';
    ctx.fillText(label, lx, y - 8);
  }

  // hover crosshair
  let hover = null;
  if (hoverAge !== null) {
    const a = Math.round(Math.min(aMax, Math.max(aMin, hoverAge)));
    const x = Math.round(X(a)) + 0.5;
    ctx.strokeStyle = INK2; ctx.lineWidth = 1; ctx.setLineDash([2, 3]);
    ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke(); ctx.setLineDash([]);
    hover = { age: a, x, values: {} };
    for (const s of SERIES) {
      const r = results[s].series.find((p) => p.age === a);
      const v = r ? Math.max(0, r.total) : 0;
      hover.values[s] = v;
      ctx.fillStyle = COLORS[s]; ctx.beginPath(); ctx.arc(x, Y(v), 4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    }
  }

  return { X, Y, aMin, aMax, x0, x1, hover, endPoints };
}

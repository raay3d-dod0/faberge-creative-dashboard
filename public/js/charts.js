// Charts styled after Reddit Ads Manager: smooth monotone line, dots on points, solid baseline with ticks,
// white tooltip card with a coloured bar per series. Comparison period is the same colour, dashed.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function niceMax(v) {
  if (!(v > 0)) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 1.2, 1.5, 1.8, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

/** Monotone cubic (Fritsch–Carlson) path through points, no overshoot. */
function smooth(pts) {
  if (pts.length < 2) return pts.length ? `M${pts[0][0]},${pts[0][1]}` : '';
  const n = pts.length; const dx = []; const m = []; const t = [];
  for (let i = 0; i < n - 1; i++) { dx[i] = pts[i + 1][0] - pts[i][0]; m[i] = (pts[i + 1][1] - pts[i][1]) / dx[i]; }
  t[0] = m[0]; t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (3 * (dx[i - 1] + dx[i])) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i]);
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += `C${(pts[i][0] + h).toFixed(1)},${(pts[i][1] + t[i] * h).toFixed(1)} ${(pts[i + 1][0] - h).toFixed(1)},${(pts[i + 1][1] - t[i + 1] * h).toFixed(1)} ${pts[i + 1][0].toFixed(1)},${pts[i + 1][1].toFixed(1)}`;
  }
  return d;
}

/**
 * pts: [{ label, tipLabel, cur, prev, prevLabel }]
 */
export function lineChart(el, pts, { fmt = String, fmtAxis = fmt, color = '#13acf1', height = 236, name = 'Value', prevName = 'Comparison', dots = false, base = false } = {}) {
  const w = Math.max(320, el.clientWidth || 900);
  const h = height; const padL = 64; const padR = 14; const padT = 8; const padB = 30;
  const vals = pts.flatMap((p) => [p.cur, p.prev]).filter((v) => v != null && Number.isFinite(v));
  const max = niceMax(Math.max(...vals, 0));
  const n = pts.length;
  const x = (i) => padL + (n === 1 ? (w - padL - padR) / 2 : (i / (n - 1)) * (w - padL - padR));
  const y = (v) => padT + (1 - v / max) * (h - padT - padB);
  const series = (key) => pts.map((p, i) => (p[key] == null || !Number.isFinite(p[key]) ? null : [x(i), y(p[key])])).filter(Boolean);
  const cur = series('cur'); const prev = series('prev');
  const ticks = [0, 1, 2, 3, 4].map((k) => (k / 4) * max);
  const every = Math.max(1, Math.ceil(n / 9));
  el.innerHTML = `<svg class="lc" viewBox="0 0 ${w} ${h}" height="${h}" role="img" aria-label="${esc(name)} over time">
    <g class="grid">${ticks.slice(1).map((t) => `<line x1="${padL}" x2="${w - padR}" y1="${y(t)}" y2="${y(t)}"/>`).join('')}</g>
    <g class="yl">${ticks.map((t) => `<text x="${padL - 10}" y="${y(t) + 4}" text-anchor="end">${esc(fmtAxis(t))}</text>`).join('')}</g>
    ${base ? `<line class="base" x1="${padL}" x2="${w - padR}" y1="${y(0)}" y2="${y(0)}"/>` : ''}
    <g class="xl">${pts.map((p, i) => (i % every === 0 || i === n - 1 ? `<text x="${x(i)}" y="${h - 6}" text-anchor="middle">${esc(p.label)}</text>` : '')).join('')}</g>
    ${prev.length ? `<path class="prev" d="${smooth(prev)}" stroke="${color}"/>` : ''}
    ${cur.length ? `<path class="cur" d="${smooth(cur)}" stroke="${color}"/>` : ''}
    ${dots ? cur.map(([cx, cy]) => `<circle class="pt" cx="${cx}" cy="${cy}" r="3.2" fill="${color}"/>`).join('') : ''}
    <line class="hair" x1="0" x2="0" y1="${padT}" y2="${y(0)}" style="display:none"/>
    <rect x="${padL}" y="0" width="${w - padL - padR}" height="${h - padB}" fill="transparent" class="hit"/>
  </svg><div class="ctip"></div>`;
  const svg = el.querySelector('svg'); const tip = el.querySelector('.ctip'); const hair = svg.querySelector('.hair');
  svg.querySelector('.hit').addEventListener('mousemove', (e) => {
    const r = svg.getBoundingClientRect();
    const sx = ((e.clientX - r.left) / r.width) * w;
    const i = Math.max(0, Math.min(n - 1, Math.round(((sx - padL) / (w - padL - padR)) * (n - 1))));
    const p = pts[i];
    hair.setAttribute('x1', x(i)); hair.setAttribute('x2', x(i)); hair.style.display = '';
    tip.innerHTML = `<div class="ct-d">${esc(p.tipLabel || p.label)}</div>
      <div class="ct-r"><i style="background:${color}"></i><div><span>${esc(name)}</span><b>${p.cur == null ? '–' : esc(fmt(p.cur))}</b></div></div>
      ${p.prev !== undefined ? `<div class="ct-r"><i class="dash" style="border-color:${color}"></i><div><span>${esc(p.prevLabel || prevName)}</span><b>${p.prev == null ? '–' : esc(fmt(p.prev))}</b></div></div>` : ''}`;
    tip.style.display = 'block';
    const px = (x(i) / w) * r.width;
    const left = px + 16 + tip.offsetWidth > r.width ? px - tip.offsetWidth - 16 : px + 16;
    tip.style.left = `${left}px`; tip.style.top = `${Math.max(0, ((p.cur != null ? y(p.cur) : h / 2) / h) * r.height - 20)}px`;
  });
  svg.querySelector('.hit').addEventListener('mouseleave', () => { tip.style.display = 'none'; hair.style.display = 'none'; });
}

/** Tiny line for the metric tiles (as in Reddit's metric selector). */
export function tileSpark(values, color) {
  const v = values.map((x) => (x == null || !Number.isFinite(x) ? null : x));
  const pts = v.map((val, i) => ({ val, i })).filter((p) => p.val != null);
  if (pts.length < 2) return '';
  const w = 90; const h = 34;
  const min = Math.min(...pts.map((p) => p.val)); const max = Math.max(...pts.map((p) => p.val)); const span = max - min || 1;
  const xy = pts.map((p) => [2 + (p.i / (v.length - 1)) * (w - 4), h - 3 - ((p.val - min) / span) * (h - 6)]);
  return `<svg class="tspark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><path d="${smooth(xy)}" stroke="${color}"/></svg>`;
}

export function sparkBars(values, { w = 260, h = 46, fmt = String, labels = [], hi = [] } = {}) {
  if (!values.length) return '<span class="muted small">No data</span>';
  const max = Math.max(...values, 0) || 1;
  const bw = w / values.length;
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" height="${h}" preserveAspectRatio="none">${values.map((v, i) => { const bh = Math.max(v ? 2 : 0, (v / max) * (h - 4)); return `<g data-tip="${esc(`${labels[i] || ''}: ${fmt(v)}`)}"><rect x="${i * bw}" y="0" width="${bw}" height="${h}" fill="transparent"/><rect class="${hi[i] ? 'b-hi' : 'b'}" x="${i * bw + 1.5}" y="${h - bh}" width="${Math.max(1, bw - 3)}" height="${bh}" rx="2"/></g>`; }).join('')}</svg>`;
}

export function sparkLine(values, { w = 260, h = 46, fmt = String, labels = [] } = {}) {
  const pts = values.map((v, i) => ({ v, i })).filter((p) => p.v != null && Number.isFinite(p.v));
  if (pts.length < 2) return '<span class="muted small">Not enough weeks</span>';
  const min = Math.min(...pts.map((p) => p.v)); const max = Math.max(...pts.map((p) => p.v)); const span = max - min || max || 1;
  const xy = pts.map((p) => [4 + (p.i / Math.max(1, values.length - 1)) * (w - 8), h - 6 - ((p.v - min) / span) * (h - 12)]);
  const last = xy[xy.length - 1];
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" height="${h}"><path d="${smooth(xy)}" class="ln"/>${pts.map((p, k) => `<g data-tip="${esc(`${labels[p.i] || ''}: ${fmt(p.v)}`)}"><rect x="${xy[k][0] - w / values.length / 2}" y="0" width="${w / values.length}" height="${h}" fill="transparent"/><circle cx="${xy[k][0]}" cy="${xy[k][1]}" r="2.5" class="pt"/></g>`).join('')}<circle cx="${last[0]}" cy="${last[1]}" r="3.5" class="pt-last"/></svg>`;
}

/** Donut (Shopify "sales by channel"): one ring, a total in the middle, legend beside it. */
export function donut(items, { total, fmtV = String, size = 168 } = {}) {
  const sum = items.reduce((s, x) => s + x.v, 0) || 1;
  const r = size / 2 - 14; const cx = size / 2; const cy = size / 2; const C = 2 * Math.PI * r;
  let off = 0;
  const arcs = items.map((x) => { const len = (x.v / sum) * C; const gap = items.length > 1 ? Math.min(3, len / 3) : 0; const a = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${x.color}" stroke-width="22" stroke-dasharray="${Math.max(0, len - gap)} ${C}" stroke-dashoffset="${-off}" transform="rotate(-90 ${cx} ${cy})"><title>${esc(x.k)}: ${esc(fmtV(x.v))}</title></circle>`; off += len; return a; }).join('');
  return `<div class="donut"><svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">${arcs}<text x="${cx}" y="${cy + 6}" text-anchor="middle" class="dn-t">${esc(total)}</text></svg>
    <div class="dn-l">${items.map((x) => `<div><i style="background:${x.color}"></i><span>${esc(x.k)}</span><b>${esc(fmtV(x.v))}</b></div>`).join('')}</div></div>`;
}

/** Horizontal bars with the label above (Shopify "sales by product"). */
export function hbars(items, { fmtV = String, color = '#13acf1', max } = {}) {
  const m = max ?? (Math.max(...items.map((x) => x.v), 0) || 1);
  return `<div class="hb">${items.map((x) => `<div class="hb-r" ${x.key ? `data-open="${esc(x.key)}"` : ''}><div class="hb-l">${x.pre || ''}<span>${esc(x.k)}</span></div><div class="hb-b"><span style="width:${Math.max(0.6, (x.v / m) * 100)}%;background:${x.color || color}"></span><em>${esc(fmtV(x.v))}</em>${x.after || ''}</div></div>`).join('')}</div>`;
}

/** Flowing funnel (Dub): one band per step, height ∝ log(volume), with a % pill per step. */
export function funnelFlow(el, steps, { fmtV = String, fmtR = String } = {}) {
  const w = Math.max(600, el.clientWidth || 1200); const h = 300; const n = steps.length; const colW = w / n; const mid = h / 2;
  const valid = steps.map((s) => (s.v > 0 ? s.v : null));
  const top = Math.log10(Math.max(...valid.filter(Boolean), 10));
  const hh = (v) => (v ? Math.max(6, (Math.log10(v) / top) * (h - 40)) : 4);
  const cols = ['#2563eb', '#4f46e5', '#7c3aed', '#9333ea', '#0d9488', '#14b8a6'];
  let paths = '';
  for (let i = 0; i < n; i++) {
    const x0 = i * colW; const x1 = x0 + colW; const a = hh(valid[i]) / 2; const b = i < n - 1 ? hh(valid[i + 1]) / 2 : a; const xm = x0 + colW * 0.55;
    const d = `M${x0},${mid - a} L${xm - colW * 0.25},${mid - a} C${xm},${mid - a} ${xm},${mid - b} ${x1},${mid - b} L${x1},${mid + b} C${xm},${mid + b} ${xm},${mid + a} ${xm - colW * 0.25},${mid + a} L${x0},${mid + a} Z`;
    paths += `<path d="${d}" fill="${cols[i % cols.length]}" opacity=".16" transform="translate(0,0) scale(1,1.06)" transform-origin="${x0} ${mid}"/><path d="${d}" fill="${cols[i % cols.length]}"/>`;
  }
  const grid = steps.map((_, i) => (i ? `<line x1="${i * colW}" x2="${i * colW}" y1="0" y2="${h}" class="fg"/>` : '')).join('');
  el.innerHTML = `<div class="ff-h">${steps.map((s, i) => `<div class="ff-c ${i === 0 ? 'on' : ''}"><div class="ff-n"><i style="background:${cols[i % cols.length]}"></i>${esc(s.l)}</div><div class="ff-v">${s.v == null ? `<span class="na" data-tip="${esc(s.na || '')}">n/a</span>` : esc(fmtV(s.k, s.v))}</div>${s.sub || ''}</div>`).join('')}</div>
    <div class="ff-b"><svg viewBox="0 0 ${w} ${h}" height="${h}" width="100%" preserveAspectRatio="none">${grid}${paths}</svg>
    ${steps.map((s, i) => `<span class="ff-p ${s.worst ? 'worst' : ''}" style="left:${((i + 0.5) / n) * 100}%">${i === 0 ? '100%' : s.rate == null ? '–' : esc(fmtR(s.rate))}</span>`).join('')}</div>`;
}

// Charts in the style of Pinterest Ads reporting: up to two metrics on one graph (left and right axes),
// straight segments, a hover hairline with a white tooltip card, comparison period dashed in the same colour.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function niceMax(v) {
  if (!(v > 0)) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}
const poly = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('');

/**
 * lines(el, { labels, tipLabels, series: [{ name, color, values, axis: 'l'|'r', dash, fmt }] , fmtL, fmtR, height })
 * Values may contain null. Series on the same axis share a scale.
 */
export function lines(el, { labels, tipLabels = labels, series, fmtL = String, fmtR = String, height = 260 }) {
  const w = Math.max(360, el.clientWidth || 900);
  const h = height; const padT = 12; const padB = 30;
  const hasR = series.some((s) => s.axis === 'r');
  const padL = 64; const padR = hasR ? 64 : 16;
  const n = labels.length;
  const maxOf = (ax) => niceMax(Math.max(0, ...series.filter((s) => (s.axis || 'l') === ax).flatMap((s) => s.values).filter((v) => v != null && Number.isFinite(v))));
  const maxL = maxOf('l'); const maxR = maxOf('r');
  const x = (i) => padL + (n === 1 ? (w - padL - padR) / 2 : (i / (n - 1)) * (w - padL - padR));
  const y = (v, ax) => padT + (1 - v / (ax === 'r' ? maxR : maxL)) * (h - padT - padB);
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const every = Math.max(1, Math.ceil(n / 9));
  const path = (s) => {
    const segs = []; let cur = [];
    s.values.forEach((v, i) => { if (v == null || !Number.isFinite(v)) { if (cur.length) segs.push(cur); cur = []; } else cur.push([x(i), y(v, s.axis || 'l')]); });
    if (cur.length) segs.push(cur);
    return segs.map((seg) => (seg.length === 1 ? `<circle cx="${seg[0][0]}" cy="${seg[0][1]}" r="2.5" fill="${s.color}"/>` : `<path class="ln ${s.dash ? 'prev' : ''}" d="${poly(seg)}" stroke="${s.color}"/>`)).join('');
  };
  el.innerHTML = `<svg class="lc" viewBox="0 0 ${w} ${h}" height="${h}" role="img">
    <g class="grid">${ticks.map((t) => `<line x1="${padL}" x2="${w - padR}" y1="${y(t * maxL, 'l')}" y2="${y(t * maxL, 'l')}"/>`).join('')}</g>
    <g>${ticks.map((t) => `<text class="al" x="${padL - 10}" y="${y(t * maxL, 'l') + 4}" text-anchor="end">${esc(fmtL(t * maxL))}</text>`).join('')}</g>
    ${hasR ? `<g>${ticks.map((t) => `<text class="ar" x="${w - padR + 10}" y="${y(t * maxR, 'r') + 4}" text-anchor="start">${esc(fmtR(t * maxR))}</text>`).join('')}</g>` : ''}
    <g>${labels.map((l, i) => (i % every === 0 || i === n - 1 ? `<text x="${x(i)}" y="${h - 8}" text-anchor="middle">${esc(l)}</text>` : '')).join('')}</g>
    ${series.map(path).join('')}
    <line class="hair" x1="0" x2="0" y1="${padT}" y2="${h - padB}" style="display:none"/>
    <g class="dots"></g>
    <rect x="${padL}" y="0" width="${w - padL - padR}" height="${h - padB}" fill="transparent" class="hit"/>
  </svg><div class="ctip"></div>`;
  const svg = el.querySelector('svg'); const tip = el.querySelector('.ctip'); const hair = svg.querySelector('.hair'); const dots = svg.querySelector('.dots');
  svg.querySelector('.hit').addEventListener('mousemove', (e) => {
    const r = svg.getBoundingClientRect();
    const sx = ((e.clientX - r.left) / r.width) * w;
    const i = Math.max(0, Math.min(n - 1, Math.round(((sx - padL) / (w - padL - padR)) * (n - 1))));
    hair.setAttribute('x1', x(i)); hair.setAttribute('x2', x(i)); hair.style.display = '';
    dots.innerHTML = series.map((s) => (s.values[i] == null || !Number.isFinite(s.values[i]) ? '' : `<circle cx="${x(i)}" cy="${y(s.values[i], s.axis || 'l')}" r="4" fill="${s.color}" stroke="#fff" stroke-width="2"/>`)).join('');
    tip.innerHTML = `<div class="ct-d">${esc(tipLabels[i])}</div>${series.map((s) => `<div class="ct-r"><i style="background:${s.color};${s.dash ? 'opacity:.5' : ''}"></i><div><span>${esc(s.name)}</span><b>${s.values[i] == null || !Number.isFinite(s.values[i]) ? '–' : esc((s.fmt || String)(s.values[i]))}</b></div></div>`).join('')}`;
    tip.style.display = 'block';
    const px = (x(i) / w) * r.width;
    const left = px + 18 + tip.offsetWidth > r.width ? px - tip.offsetWidth - 18 : px + 18;
    tip.style.left = `${left}px`; tip.style.top = `${Math.max(0, Math.min(r.height - tip.offsetHeight - 10, (e.clientY - r.top) - tip.offsetHeight / 2))}px`;
  });
  svg.querySelector('.hit').addEventListener('mouseleave', () => { tip.style.display = 'none'; hair.style.display = 'none'; dots.innerHTML = ''; });
}

/** Small bars for weekly series inside the panel. */
export function sparkBars(values, { w = 260, h = 46, fmt = String, labels = [], hi = [] } = {}) {
  if (!values.length) return '<span class="muted small">No data</span>';
  const max = Math.max(...values, 0) || 1; const bw = w / values.length;
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" height="${h}" width="100%" preserveAspectRatio="none" style="display:block;margin-top:6px">${values.map((v, i) => { const bh = Math.max(v ? 2 : 0, (v / max) * (h - 4)); return `<g data-tip="${esc(`${labels[i] || ''}: ${fmt(v)}`)}"><rect x="${i * bw}" y="0" width="${bw}" height="${h}" fill="transparent"/><rect x="${i * bw + 1.5}" y="${h - bh}" width="${Math.max(1, bw - 3)}" height="${bh}" rx="2" fill="${hi[i] ? '#7b1626' : '#e3cfd3'}"/></g>`; }).join('')}</svg>`;
}

/** Horizontal bars with the label above. */
export function hbars(items, { fmtV = String, color = '#7b1626', max } = {}) {
  const m = max ?? (Math.max(...items.map((x) => x.v), 0) || 1);
  return `<div class="hb">${items.map((x) => `<div class="hb-r" ${x.key ? `data-open="${esc(x.key)}"` : ''}><div class="hb-l">${x.pre || ''}<span>${esc(x.k)}</span></div><div class="hb-b"><span style="width:${Math.max(0.6, (x.v / m) * 100)}%;background:${x.color || color}"></span><em>${esc(fmtV(x.v))}</em>${x.after || ''}</div></div>`).join('')}</div>`;
}

/**
 * Bars in the Monetra "Cash flow" style: light bars, highlighted ones in lime, black pill tooltip.
 * items: [{ label, tipLabel, v, hi }]
 */
export function barChart(el, items, { fmt = String, fmtAxis = fmt, height = 220, sub } = {}) {
  const w = Math.max(320, el.clientWidth || 700); const h = height; const padL = 44; const padR = 6; const padT = 18; const padB = 26;
  const vals = items.map((x) => (x.v == null || !Number.isFinite(x.v) ? 0 : x.v));
  const max = niceMax(Math.max(...vals, 0)); const n = items.length;
  const slot = (w - padL - padR) / n; const bw = Math.min(42, slot * 0.58);
  const x = (i) => padL + slot * i + (slot - bw) / 2; const y = (v) => padT + (1 - v / max) * (h - padT - padB);
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  el.innerHTML = `<svg class="bc" viewBox="0 0 ${w} ${h}" height="${h}">
    <g class="grid">${ticks.slice(1).map((t) => `<line x1="${padL}" x2="${w - padR}" y1="${y(t * max)}" y2="${y(t * max)}"/>`).join('')}</g>
    <g>${ticks.map((t) => `<text x="${padL - 8}" y="${y(t * max) + 4}" text-anchor="end">${esc(fmtAxis(t * max))}</text>`).join('')}</g>
    ${items.map((it, i) => `<g data-i="${i}"><rect class="b ${it.hi ? 'hi' : ''}" x="${x(i)}" y="${y(vals[i])}" width="${bw}" height="${Math.max(0, h - padB - y(vals[i]))}" rx="${Math.min(8, bw / 2)}"/><text x="${x(i) + bw / 2}" y="${h - 8}" text-anchor="middle">${esc(it.label)}</text><rect class="hit" x="${padL + slot * i}" y="0" width="${slot}" height="${h - padB}"/></g>`).join('')}
  </svg><div class="btip"></div>`;
  const tip = el.querySelector('.btip'); const svg = el.querySelector('svg');
  svg.querySelectorAll('g[data-i]').forEach((g) => {
    g.addEventListener('mouseenter', () => { const i = +g.dataset.i; const r = svg.getBoundingClientRect(); const sx = r.width / w; const it = items[i];
      tip.innerHTML = `${esc(fmt(vals[i]))}<small>${esc(it.tipLabel || it.label)}${sub ? ` · ${esc(sub(it))}` : ''}</small>`; tip.style.display = 'block';
      tip.style.left = `${(x(i) + bw / 2) * sx}px`; tip.style.top = `${y(vals[i]) * (r.height / h) - 8}px`; });
    g.addEventListener('mouseleave', () => { tip.style.display = 'none'; });
  });
}

/**
 * Combo chart: grouped bars (totals) plus lines (rates) on up to two axes.
 * series: [{ name, color, values, kind: 'bar'|'line', axis: 'l'|'r', fmt }], hi: [bool] marks highlighted x positions.
 */
export function combo(el, { labels, tipLabels = labels, hi = [], series, fmtL = String, fmtR = String, height = 220 }) {
  const w = Math.max(320, el.clientWidth || 700); const h = height; const padT = 18; const padB = 26;
  const hasR = series.some((s) => s.axis === 'r'); const padL = 50; const padR = hasR ? 50 : 8;
  const n = labels.length; const slot = (w - padL - padR) / n;
  const maxOf = (ax) => niceMax(Math.max(0, ...series.filter((s) => (s.axis || 'l') === ax).flatMap((s) => s.values).filter((v) => v != null && Number.isFinite(v))));
  const maxL = maxOf('l'); const maxR = maxOf('r');
  const y = (v, ax) => padT + (1 - v / (ax === 'r' ? maxR : maxL)) * (h - padT - padB);
  const xc = (i) => padL + slot * i + slot / 2;
  const bars = series.filter((s) => s.kind === 'bar'); const lns = series.filter((s) => s.kind !== 'bar');
  const gw = Math.min(46, slot * 0.62); const bw = gw / Math.max(1, bars.length);
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const barsSvg = bars.map((s, bi) => s.values.map((v, i) => { const val = v == null || !Number.isFinite(v) ? 0 : v; const x = xc(i) - gw / 2 + bi * bw; return `<rect x="${x + 1}" y="${y(val, s.axis || 'l')}" width="${Math.max(1, bw - 2)}" height="${Math.max(0, h - padB - y(val, s.axis || 'l'))}" rx="${Math.min(6, bw / 2)}" fill="${s.color}" opacity="${hi.length && !hi[i] ? 0.28 : 1}"/>`; }).join('')).join('');
  const lineSvg = lns.map((s) => { const pts = s.values.map((v, i) => (v == null || !Number.isFinite(v) ? null : [xc(i), y(v, s.axis || 'l')])); const segs = []; let cur = []; pts.forEach((p) => { if (!p) { if (cur.length) segs.push(cur); cur = []; } else cur.push(p); }); if (cur.length) segs.push(cur); return segs.map((seg) => `<path d="${poly(seg)}" fill="none" stroke="${s.color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`).join('') + pts.map((p) => (p ? `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="#fff" stroke="${s.color}" stroke-width="2"/>` : '')).join(''); }).join('');
  el.innerHTML = `<svg class="bc" viewBox="0 0 ${w} ${h}" height="${h}">
    <g class="grid">${ticks.slice(1).map((t) => `<line x1="${padL}" x2="${w - padR}" y1="${y(t * maxL, 'l')}" y2="${y(t * maxL, 'l')}"/>`).join('')}</g>
    <g>${ticks.map((t) => `<text x="${padL - 8}" y="${y(t * maxL, 'l') + 4}" text-anchor="end">${esc(fmtL(t * maxL))}</text>`).join('')}</g>
    ${hasR ? `<g>${ticks.map((t) => `<text x="${w - padR + 8}" y="${y(t * maxR, 'r') + 4}" text-anchor="start">${esc(fmtR(t * maxR))}</text>`).join('')}</g>` : ''}
    ${barsSvg}${lineSvg}
    <g>${labels.map((l, i) => (i % Math.max(1, Math.ceil(n / 12)) === 0 || i === n - 1 ? `<text x="${xc(i)}" y="${h - 8}" text-anchor="middle">${esc(l)}</text>` : '')).join('')}</g>
    ${labels.map((_, i) => `<rect class="hit" data-i="${i}" x="${padL + slot * i}" y="0" width="${slot}" height="${h - padB}" fill="transparent"/>`).join('')}
  </svg><div class="ctip"></div>`;
  const tip = el.querySelector('.ctip'); const svg = el.querySelector('svg');
  svg.querySelectorAll('rect.hit').forEach((g) => {
    g.addEventListener('mouseenter', () => { const i = +g.dataset.i; const r = svg.getBoundingClientRect(); const sx = r.width / w;
      tip.innerHTML = `<div class="ct-d">${esc(tipLabels[i])}</div>${series.map((s) => `<div class="ct-r"><i style="background:${s.color}"></i><div><span>${esc(s.name)}</span><b>${s.values[i] == null || !Number.isFinite(s.values[i]) ? '–' : esc((s.fmt || String)(s.values[i]))}</b></div></div>`).join('')}`;
      tip.style.display = 'block'; const px = xc(i) * sx; tip.style.left = `${px + 14 + tip.offsetWidth > r.width ? px - tip.offsetWidth - 14 : px + 14}px`; tip.style.top = '8px'; });
    g.addEventListener('mouseleave', () => { tip.style.display = 'none'; });
  });
}

/**
 * Slope chart: one line per series across ordered columns. columns: ['First Click', ...]; series: [{ name, color, values: [0..1 per column], labelL, labelR }]
 * An optional `divider` index draws a dashed separator before that column (used for Total Impact, a different basis).
 */
export function slope(el, { columns, series, divider = -1, height = 300, fmt = (v) => `${Math.round(v * 100)}%` }) {
  const w = Math.max(520, el.clientWidth || 900); const h = height; const padL = 150; const padR = 150; const padT = 30; const padB = 28;
  const n = columns.length; const x = (i) => padL + (i / (n - 1)) * (w - padL - padR); const y = (v) => padT + (1 - v) * (h - padT - padB);
  // spread end labels so they don't overlap
  const place = (vals) => { const idx = vals.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]); const out = []; let last = -Infinity; for (const [v, i] of idx) { let yy = Math.max(y(v), last + 15); out[i] = yy; last = yy; } return out; };
  const lY = place(series.map((s) => s.values[0])); const rY = place(series.map((s) => s.values[n - 1]));
  el.innerHTML = `<svg class="bc slope" viewBox="0 0 ${w} ${h}" height="${h}">
    ${columns.map((c, i) => `<line x1="${x(i)}" x2="${x(i)}" y1="${padT - 6}" y2="${h - padB}" stroke="#e2e8f0" ${i === divider ? 'stroke-dasharray="4 4"' : ''}/><text x="${x(i)}" y="${h - 8}" text-anchor="middle" font-weight="600" fill="#334155">${esc(c)}</text>`).join('')}
    ${divider > 0 ? `<line x1="${(x(divider - 1) + x(divider)) / 2}" x2="${(x(divider - 1) + x(divider)) / 2}" y1="${padT - 10}" y2="${h - padB + 4}" stroke="#94a3b8" stroke-dasharray="3 5"/>` : ''}
    ${series.map((s, k) => { const pts = s.values.map((v, i) => [x(i), y(v)]); const clickPts = divider > 0 ? pts.slice(0, divider) : pts; return `<g class="sl" data-n="${esc(s.name)}"><path d="${poly(clickPts)}" fill="none" stroke="${s.color}" stroke-width="2.5" stroke-linejoin="round"/>${divider > 0 ? `<path d="${poly(pts.slice(divider - 1))}" fill="none" stroke="${s.color}" stroke-width="2" stroke-dasharray="3 4" opacity=".6"/>` : ''}${pts.map(([px, py], i) => `<circle cx="${px}" cy="${py}" r="4" fill="#fff" stroke="${s.color}" stroke-width="2.5"><title>${esc(s.name)} · ${esc(columns[i])}: ${esc(s.tips?.[i] || fmt(s.values[i]))}</title></circle>`).join('')}
      <text x="${padL - 12}" y="${lY[k] + 4}" text-anchor="end" fill="#0f172a" font-weight="600">${esc(s.name)} <tspan fill="#64748b" font-weight="500">${esc(fmt(s.values[0]))}</tspan></text>
      <text x="${x(n - 1) + 12}" y="${rY[k] + 4}" text-anchor="start" fill="#0f172a" font-weight="600"><tspan fill="#64748b" font-weight="500">${esc(fmt(s.values[n - 1]))}</tspan> ${esc(s.name)}</text></g>`; }).join('')}
  </svg>`;
}

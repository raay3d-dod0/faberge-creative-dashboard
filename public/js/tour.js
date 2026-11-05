// Guided tour for first-time visitors (judges). Only reads the page and clicks the app's own menu links;
// if anything is missing it skips that highlight, so the dashboard never depends on it.
const STEPS = [
  { title: 'A 60-second tour', text: 'Every Meta and Google Ads creative for Fabergé, with numbers from Meta, Google Ads, Triple Whale and GA4. All figures are <b>Sandbox data</b>. Six stops, use the arrow keys or the buttons.' },
  { view: 'overview', sel: '.ctl', title: 'Pick any period', text: 'Choose the dates, what to compare with (previous 4 weeks, previous period or any dates), filters, and the Triple Whale attribution model. Every screen follows these.' },
  { view: 'overview', sel: '.minis', title: 'Spend by channel', text: 'Meta, Performance Max, Demand Gen, YouTube and Shopping. Click a card to filter the whole dashboard to that channel, click again to clear.' },
  { view: 'creatives', sel: '.tw table tbody tr', title: 'Every creative on its own', text: 'One row per Meta ad, Google ad or Performance Max asset group, with its ID. Never merged. Click any row for its preview, weekly trend and the same ad as seen by the platform, Triple Whale and GA4.' },
  { view: 'report', sel: '.rhead', title: 'The weekly report', text: 'Their weekly report, built by fixed rules (no AI): summary, funnel, stages, channels, every creative, fatigue watch and next steps. Print to PDF or download CSV.' },
  { view: 'attribution', sel: '#app .card', title: 'Platform vs Triple Whale', text: 'What Meta and Google report next to Triple Whale and GA4, and the same orders under five Triple Whale models, so nobody has to pick one truth blind.' },
  { view: 'connect', sel: '.codebox', title: 'Ask ChatGPT or Claude', text: 'Copy this link into ChatGPT or Claude as a custom connector and ask questions in plain English. Answers use the same numbers as these screens.' },
];
const KEY = 'faberge-tour-seen';
const ASKED = /(^#|[&#])tour\b/.test(location.hash); // read now: the app rewrites the address once it loads
const store = { get: () => { try { return localStorage.getItem(KEY); } catch { return '1'; } }, set: () => { try { localStorage.setItem(KEY, '1'); } catch { /* private mode */ } } };
const $ = (s, r = document) => r.querySelector(s);
let i = -1, spot, card, target;

function el(html) { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; }
async function waitFor(sel, ms = 5000, visible = true) { const t = Date.now(); while (Date.now() - t < ms) { const e = $(sel); if (e && (!visible || e.getBoundingClientRect().height)) return e; await new Promise((r) => setTimeout(r, 100)); } return null; }

function place() {
  if (!card) return;
  const mobile = innerWidth < 760;
  if (!target) { spot.style.display = 'none'; card.className = 'tour-card center'; card.style.left = card.style.top = ''; return; }
  const r = target.getBoundingClientRect(); const pad = 8;
  const h = Math.min(r.height + pad * 2, innerHeight - 24);
  Object.assign(spot.style, { display: 'block', left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${h}px` });
  card.className = `tour-card${mobile ? ' bottom' : ''}`;
  if (mobile) { card.style.left = card.style.top = ''; return; }
  const cw = card.offsetWidth, ch = card.offsetHeight;
  let top = r.top + h - pad + 14; if (top + ch > innerHeight - 12) top = Math.max(12, r.top - pad - ch - 14);
  if (top + ch > innerHeight - 12) top = innerHeight - ch - 12; // tall target: sit over its lower part
  const left = Math.min(Math.max(12, r.left), innerWidth - cw - 12);
  card.style.left = `${left}px`; card.style.top = `${top}px`;
}

async function show(n) {
  if (n < 0 || n >= STEPS.length) return end();
  i = n; const s = STEPS[n];
  card.innerHTML = `<div class="tour-h"><span class="tour-n">${n + 1} / ${STEPS.length}</span><button class="tour-x" data-tour="end" aria-label="Close the tour">✕</button></div>
    <h4>${s.title}</h4><p>${s.text}</p>
    <div class="tour-f"><div class="tour-dots">${STEPS.map((_, k) => `<i class="${k === n ? 'on' : ''}"></i>`).join('')}</div><span style="flex:1"></span>${n ? '<button class="btn sm" data-tour="back">Back</button>' : '<button class="btn sm" data-tour="end">Skip</button>'}<button class="btn sm dark" data-tour="next">${n === STEPS.length - 1 ? 'Finish' : n ? 'Next' : 'Start'}</button></div>`;
  target = null; place();
  if (s.view) {
    const link = $(`#nav a[data-view="${s.view}"]`);
    if (link && !link.classList.contains('on')) link.click();
    const e = await waitFor(s.sel);
    if (i !== n || !card) return; // moved on while waiting
    if (e) { target = e; const r = e.getBoundingClientRect(); window.scrollTo({ top: Math.max(0, scrollY + r.top - Math.max(90, (innerHeight - Math.min(r.height, innerHeight * 0.5)) / 2 - 120)) }); }
  }
  place(); card.querySelector('[data-tour="next"]').focus({ preventScroll: true });
}

function start() {
  end(); store.set(); $('.tour-invite')?.remove();
  spot = el('<div class="tour-spot"></div>'); card = el('<div class="tour-card" role="dialog" aria-live="polite"></div>');
  document.body.append(spot, card); show(0);
}
function end() { spot?.remove(); card?.remove(); spot = card = target = null; i = -1; }

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-tour]'); if (!b) return;
  const a = b.dataset.tour; e.preventDefault(); e.stopPropagation();
  if (a === 'start') start(); else if (a === 'next') show(i + 1); else if (a === 'back') show(i - 1); else if (a === 'end') end();
  else if (a === 'dismiss') { store.set(); $('.tour-invite')?.remove(); }
}, true);
document.addEventListener('keydown', (e) => {
  if (!card) return;
  if (e.key === 'Escape') end(); else if (e.key === 'ArrowRight') show(i + 1); else if (e.key === 'ArrowLeft' && i > 0) show(i - 1);
});
addEventListener('resize', place); addEventListener('scroll', place, { passive: true });

(async () => {
  const ready = await waitFor('#nav a', 20000, false); if (!ready) return;
  if (ASKED) { await waitFor('.ctl', 20000); start(); return; }
  if (!store.get()) {
    await waitFor('.ctl', 20000);
    document.body.append(el(`<div class="tour-invite" role="dialog"><b>New here?</b><span>Take the 60-second tour of the dashboard.</span><div><button class="btn sm" data-tour="dismiss">No thanks</button><button class="btn sm dark" data-tour="start">Start tour</button></div></div>`));
  }
})();

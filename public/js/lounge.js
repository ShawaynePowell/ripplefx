// The lounge (home): the live Ripple pool, its read-outs and the bots on the floor.
// Everything drawn here is a real Deriv tick; nothing is simulated.
import { ns } from './ns.js';
import { h, reducedMotion } from './fx.js';
import { lastDigit } from './odds.js';
import { MARKETS, marketName } from './markets.js';
import { useLooks } from './games/looks.js';
import { HORSE } from './games/furlong.js';

const WATCH = ['1HZ100V', '1HZ75V', '1HZ50V', '1HZ25V', '1HZ10V'];
const WINDOW = 200; // ticks behind the frequency read-outs

/** The Ripple pool: each new tick drops in the centre, a ring spreads, and its last digit lights on the dial. */
class Pool {
  constructor(canvas) {
    this.c = canvas; this.g = canvas.getContext('2d');
    this.rings = []; this.drops = []; this.flash = new Array(10).fill(0);
    this.freq = new Array(10).fill(0); this.digit = null; this.pop = 0; this.raf = 0; this.alive = true;
    this.ro = new ResizeObserver(() => this.size()); this.ro.observe(canvas);
    this.size();
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }
  size() {
    const r = this.c.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = r.width; this.hgt = r.height;
    this.c.width = Math.round(r.width * dpr); this.c.height = Math.round(r.height * dpr);
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.draw(performance.now());
  }
  setFreq(f) { this.freq = f; }
  tick(d, now = performance.now()) {
    this.digit = d; this.pop = now;
    const col = d % 2 ? 'brass' : 'glow';
    this.rings.push({ t0: now, col });
    this.drops.push({ t0: now, d, col });
    if (this.rings.length > 6) this.rings.shift();
    if (reducedMotion() || document.hidden) { this.flash[d] = now; this.draw(now); }
  }
  loop(now) {
    if (!this.alive) return;
    if (!document.hidden && !reducedMotion()) this.draw(now);
    this.raf = requestAnimationFrame(this.loop);
  }
  draw(now) {
    const { g, w, hgt: H } = this;
    if (!w || !H) return;
    const cx = w / 2, cy = H / 2, R = Math.min(w, H) / 2 - 6;
    const rim = R * 0.80, still = reducedMotion();
    g.clearRect(0, 0, w, H);
    // water
    const water = g.createRadialGradient(cx, cy - R * 0.2, R * 0.05, cx, cy, R);
    water.addColorStop(0, '#103D40'); water.addColorStop(0.55, '#0A2629'); water.addColorStop(1, '#051214');
    g.fillStyle = water; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
    // bezel: 100 fine marks, every tenth longer (one per digit sector)
    g.lineCap = 'round';
    for (let i = 0; i < 100; i++) {
      const a = (i / 100) * Math.PI * 2 - Math.PI / 2, long = i % 10 === 5;
      const r0 = R - (long ? 10 : 5), r1 = R - 1.5;
      g.strokeStyle = long ? 'rgba(233,245,241,.28)' : 'rgba(233,245,241,.10)';
      g.lineWidth = long ? 1.6 : 1;
      g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.stroke();
    }
    // still contour rings
    g.lineWidth = 1;
    [0.28, 0.5, 0.68].forEach((k) => { g.strokeStyle = 'rgba(79,240,200,.07)'; g.beginPath(); g.arc(cx, cy, R * k, 0, Math.PI * 2); g.stroke(); });
    // spreading rings from the latest ticks
    const LIFE = 1700;
    this.rings = this.rings.filter((r) => now - r.t0 < LIFE);
    for (const r of this.rings) {
      const t = still ? 1 : (now - r.t0) / LIFE, e = 1 - (1 - t) ** 3;
      const rad = R * 0.12 + e * (rim - R * 0.12);
      g.strokeStyle = r.col === 'glow' ? `rgba(79,240,200,${0.55 * (1 - t)})` : `rgba(242,184,75,${0.55 * (1 - t)})`;
      g.lineWidth = 2.5 * (1 - t) + 0.5;
      g.beginPath(); g.arc(cx, cy, rad, 0, Math.PI * 2); g.stroke();
    }
    // a drop travels from the centre to its digit on the dial
    const TRAVEL = 650;
    this.drops = this.drops.filter((d) => {
      const t = (now - d.t0) / TRAVEL;
      if (t >= 1 || still) { this.flash[d.d] = now; return false; }
      const a = (d.d * 36 - 90) * Math.PI / 180, e = 1 - (1 - t) ** 2, r = e * (rim - 4);
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      const glow = g.createRadialGradient(x, y, 0, x, y, 14);
      const c = d.col === 'glow' ? '79,240,200' : '242,184,75';
      glow.addColorStop(0, `rgba(${c},.95)`); glow.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = glow; g.beginPath(); g.arc(x, y, 14, 0, Math.PI * 2); g.fill();
      return true;
    });
    // the dial: ten digits, each with an arc for how often it came up
    const fmax = 0.2;
    for (let i = 0; i < 10; i++) {
      const a = (i * 36 - 90) * Math.PI / 180, x = cx + Math.cos(a) * rim, y = cy + Math.sin(a) * rim;
      const lit = Math.max(0, 1 - (now - this.flash[i]) / 1400);
      const span = Math.min(1, (this.freq[i] || 0) / fmax) * (Math.PI / 5) * 0.9;
      g.lineWidth = 4; g.lineCap = 'round';
      g.strokeStyle = 'rgba(233,245,241,.08)';
      g.beginPath(); g.arc(cx, cy, R - 16, a - Math.PI / 10 * 0.9, a + Math.PI / 10 * 0.9); g.stroke();
      g.strokeStyle = i % 2 ? 'rgba(242,184,75,.85)' : 'rgba(79,240,200,.85)';
      if (span > 0) { g.beginPath(); g.arc(cx, cy, R - 16, a - span / 2, a + span / 2); g.stroke(); }
      const mr = Math.max(13, R * 0.085);
      if (lit > 0) {
        const halo = g.createRadialGradient(x, y, mr * 0.6, x, y, mr * 2.6);
        const c = i % 2 ? '242,184,75' : '79,240,200';
        halo.addColorStop(0, `rgba(${c},${0.55 * lit})`); halo.addColorStop(1, `rgba(${c},0)`);
        g.fillStyle = halo; g.beginPath(); g.arc(x, y, mr * 2.6, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = lit > 0.05 ? (i % 2 ? '#F2B84B' : '#4FF0C8') : '#0C2427';
      g.strokeStyle = i === this.digit ? '#E9F5F1' : 'rgba(233,245,241,.18)'; g.lineWidth = 1.5;
      g.beginPath(); g.arc(x, y, mr, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = lit > 0.05 ? '#061417' : '#E9F5F1';
      g.font = `700 ${Math.round(mr * 1.05)}px 'Chakra Petch', sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(String(i), x, y + 1);
    }
    // centre: the latest last digit
    if (this.digit !== null) {
      const t = still ? 1 : Math.min(1, (now - this.pop) / 420);
      const s = 0.82 + 0.18 * (1 - (1 - t) ** 3) + (t < 1 ? Math.sin(t * Math.PI) * 0.06 : 0);
      const fs = R * 0.46 * s;
      const c = this.digit % 2 ? '#F2B84B' : '#4FF0C8';
      g.save(); g.shadowColor = c; g.shadowBlur = 28;
      g.fillStyle = c; g.font = `700 ${Math.round(fs)}px 'Chakra Petch', sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(String(this.digit), cx, cy + fs * 0.04);
      g.restore();
      g.fillStyle = 'rgba(233,245,241,.6)'; g.font = `600 ${Math.max(10, Math.round(R * 0.055))}px Manrope, sans-serif`;
      g.fillText('last digit', cx, cy + R * 0.3);
    }
  }
  destroy() { this.alive = false; cancelAnimationFrame(this.raf); this.ro.disconnect(); }
}

/** Sparkline of recent prices. */
function spark(canvas, quotes) {
  const r = canvas.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
  if (!r.width) return;
  canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
  const g = canvas.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const w = r.width, H = r.height, q = quotes.slice(-60);
  if (q.length < 2) return;
  const lo = Math.min(...q), hi = Math.max(...q), pad = 6;
  const X = (i) => (i / (q.length - 1)) * (w - pad * 2) + pad, Y = (v) => hi === lo ? H / 2 : H - pad - ((v - lo) / (hi - lo)) * (H - pad * 2);
  const fill = g.createLinearGradient(0, 0, 0, H); fill.addColorStop(0, 'rgba(79,240,200,.22)'); fill.addColorStop(1, 'rgba(79,240,200,0)');
  g.beginPath(); q.forEach((v, i) => (i ? g.lineTo(X(i), Y(v)) : g.moveTo(X(i), Y(v))));
  g.lineTo(X(q.length - 1), H); g.lineTo(X(0), H); g.closePath(); g.fillStyle = fill; g.fill();
  g.beginPath(); q.forEach((v, i) => (i ? g.lineTo(X(i), Y(v)) : g.moveTo(X(i), Y(v))));
  g.strokeStyle = '#4FF0C8'; g.lineWidth = 1.8; g.lineJoin = 'round'; g.stroke();
  const lx = X(q.length - 1), ly = Y(q.at(-1));
  g.fillStyle = '#F2B84B'; g.beginPath(); g.arc(lx, ly, 3.5, 0, Math.PI * 2); g.fill();
}

/** Small animated emblem per bot (SVG). */
const EMBLEM = {
  wheel: `<svg viewBox="-50 -50 100 100"><g class="em-spin">${Array.from({ length: 10 }, (_, i) => `<path d="M0 0 L${40 * Math.cos((i * 36 - 108) * Math.PI / 180)} ${40 * Math.sin((i * 36 - 108) * Math.PI / 180)} A40 40 0 0 1 ${40 * Math.cos((i * 36 - 72) * Math.PI / 180)} ${40 * Math.sin((i * 36 - 72) * Math.PI / 180)} Z" class="${i % 2 ? 'a' : 'b'}"/>`).join('')}</g><circle r="40" class="rim"/><circle r="13" class="hubc"/><path d="M-6 -50 L6 -50 L0 -38 Z" class="ptr"/></svg>`,
  eggs: `<svg viewBox="0 0 100 100"><path d="M10 78 L90 78" class="pw"/><path d="M84 18 L84 80" class="fin"/><g transform="translate(4 22) scale(1.8)"><g class="em-bob em-horse">${HORSE('#4FF0C8').replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g></g></svg>`,
  coin: `<svg viewBox="0 0 100 100"><path d="M18 30 L82 30 M30 30 L30 66 M42 30 L42 66 M58 30 L58 66 M70 30 L70 66 M18 44 L82 44 M18 56 L82 56" class="netl"/><path d="M14 68 L14 26 L86 26 L86 68" class="pw"/><g class="em-bob"><circle cx="64" cy="48" r="11" class="pg"/><path d="M64 43 L68 46 L66.5 51 L61.5 51 L60 46 Z" class="ballp"/></g><path d="M8 80 L92 80" class="pw"/></svg>`,
  reels: `<svg viewBox="0 0 100 100"><path d="M0 0 Q-6 -2 -5 -9 Q-4 -14 -2.5 -16 Q-4.2 -20 0 -24 Q4.2 -20 2.5 -16 Q4 -14 5 -9 Q6 -2 0 0 Z" transform="translate(50 50) scale(1.7)" class="pg"/><path d="M0 0 Q-6 -2 -5 -9 Q-4 -14 -2.5 -16 Q-4.2 -20 0 -24 Q4.2 -20 2.5 -16 Q4 -14 5 -9 Q6 -2 0 0 Z" transform="translate(34 62) scale(1.7)" class="pg"/><path d="M0 0 Q-6 -2 -5 -9 Q-4 -14 -2.5 -16 Q-4.2 -20 0 -24 Q4.2 -20 2.5 -16 Q4 -14 5 -9 Q6 -2 0 0 Z" transform="translate(66 62) scale(1.7)" class="pg"/><g class="em-bob"><circle cx="50" cy="80" r="11" class="egg"/><circle cx="46" cy="76" r="1.8" class="ballp"/><circle cx="52" cy="74.5" r="1.8" class="ballp"/><circle cx="49" cy="80" r="2" class="ballp"/></g></svg>`,
  peak: `<svg viewBox="0 0 100 100"><g class="em-bob"><path d="M38 62 Q22 44 24 30 Q28 10 50 10 Q72 10 76 30 Q78 44 62 62 Z" class="egg"/><path d="M46 61 Q38 36 50 10 Q62 36 54 61 Z" class="pg"/><path d="M40 62 L44 74 M60 62 L56 74" class="pw"/><rect x="42" y="74" width="16" height="11" rx="2" class="basket-i"/></g></svg>`,
  chests: `<svg viewBox="0 0 100 100"><circle cx="50" cy="52" r="38" class="pg"/><circle cx="50" cy="52" r="29" class="dial-i"/><g class="em-spin-slow"><circle cx="50.0" cy="31.0" r="2.6" class="egg"/><circle cx="62.3" cy="35.0" r="2.6" class="egg"/><circle cx="70.0" cy="45.5" r="2.6" class="egg"/><circle cx="70.0" cy="58.5" r="2.6" class="egg"/><circle cx="62.3" cy="69.0" r="2.6" class="egg"/><circle cx="50.0" cy="73.0" r="2.6" class="egg"/><circle cx="37.7" cy="69.0" r="2.6" class="egg"/><circle cx="30.0" cy="58.5" r="2.6" class="egg"/><circle cx="30.0" cy="45.5" r="2.6" class="egg"/><circle cx="37.7" cy="35.0" r="2.6" class="egg"/></g><circle cx="50" cy="52" r="9" class="egg"/><path d="M44 8 L56 8 L50 17 Z" class="pg"/></svg>`,
};

export function lounge(app, GAMES) {
  useLooks();
  const S = app.settings;
  let sym = WATCH.includes(S.loungeMarket) ? S.loungeMarket : '1HZ100V';
  let off = null, offHist = null;

  const canvas = h('canvas', { class: 'pool-canvas', role: 'img', 'aria-label': 'Live last digit pool' });
  const poolDigit = h('span', { class: 'pool-digit last', 'aria-live': 'off' }, '');
  const pool = new Pool(canvas);
  const mkt = h('span', { class: 'rd-mkt' });
  const priceHead = h('span', {}, '—'), priceLast = h('b', {}, '');
  const price = h('div', { class: 'rd-price', 'aria-label': 'Latest price' }, priceHead, priceLast);
  const sparkC = h('canvas', { class: 'rd-spark', 'aria-hidden': 'true' });
  const split = (label) => {
    const a = h('i'), la = h('span'), lb = h('span');
    return { el: h('div', { class: 'split' }, h('div', { class: 'split-h' }, h('small', {}, label), h('span', { class: 'split-n' }, la, lb)), h('div', { class: 'split-bar' }, a)), a, la, lb };
  };
  const eo = split('Even / odd'), ou = split('Low 0–4 / high 5–9');
  const stat = h('small', { class: 'rd-stat' }, '');
  const chips = h('div', { class: 'rd-chips', role: 'radiogroup', 'aria-label': 'Market to watch' });
  const paintChips = () => chips.replaceChildren(...WATCH.map((s) => h('button', {
    type: 'button', role: 'radio', 'aria-checked': String(s === sym), class: s === sym ? 'on' : '',
    onclick: () => { if (s !== sym) { sym = s; S.loungeMarket = s; app.saveSettings(); paintChips(); watch(); } },
  }, marketName(s).replace('Vol ', 'V').replace(' (1s)', ''))));
  paintChips();

  const readouts = h('div', { class: 'readouts' },
    h('div', { class: 'rd-top' }, mkt, h('span', { class: 'live-dot' }, 'live')),
    price, sparkC, stat, eo.el, ou.el, chips,
    h('p', { class: 'rd-note' }, 'Every bot in the lounge settles on the last digit of a real Deriv price like this one. Each digit comes up about 1 time in 10; the arcs on the dial show it.'));
  const hero = h('section', { class: 'hero', 'aria-label': 'Live prices' },
    h('div', { class: 'pool' }, canvas, poolDigit), readouts);

  function paint(fresh) {
    const buf = app.deriv.ticks[sym] || [], pip = app.deriv.pip(sym), t = buf.at(-1);
    if (!t) return;
    const s = Number(t.quote).toFixed(pip);
    priceHead.textContent = Number(s.slice(0, -1)).toLocaleString('en-US', { minimumFractionDigits: Math.max(0, pip - 1), maximumFractionDigits: Math.max(0, pip - 1) }) + (pip === 1 ? '.' : '');
    priceLast.textContent = s.slice(-1);
    const ds = buf.slice(-WINDOW).map((x) => lastDigit(x.quote, pip)), n = ds.length;
    const f = new Array(10).fill(0); ds.forEach((d) => { f[d]++; });
    pool.setFreq(f.map((x) => x / n));
    const even = ds.filter((d) => d % 2 === 0).length, low = ds.filter((d) => d < 5).length;
    const pc = (x) => `${Math.round((x / n) * 100)}%`;
    eo.a.style.width = pc(even); eo.la.textContent = `${pc(even)} even`; eo.lb.textContent = `${pc(n - even)} odd`; stat.textContent = `Last ${n} ticks`;
    ou.a.style.width = pc(low); ou.la.textContent = `${pc(low)} low`; ou.lb.textContent = `${pc(n - low)} high`;
    const d = lastDigit(t.quote, pip);
    poolDigit.textContent = String(d);
    if (fresh !== false) pool.tick(d);
    spark(sparkC, buf.map((x) => x.quote));
  }
  async function watch() {
    off?.(); off = null;
    mkt.textContent = MARKETS.find((m) => m.symbol === sym)?.name || sym;
    priceHead.textContent = '—'; priceLast.textContent = '';
    try {
      const my = sym;
      const o = await app.deriv.watchTicks(sym, () => paint());
      if (my !== sym) { o(); return; }
      off = o; paint(false);
      offHist?.(); offHist = app.deriv.on(`history:${sym}`, () => paint(false));
    } catch { priceHead.textContent = 'No live prices right now'; }
  }
  watch();

  // ---- bots on the floor ----
  const runFor = (g) => {
    try { return JSON.parse(sessionStorage.getItem(ns(`${app.mock ? 'decima.test.run.' : 'decima.run.'}${app.account?.account_id || 'none'}.${g.id}`)) || 'null'); } catch { return null; }
  };
  const booths = h('div', { class: 'floor' }, GAMES.map((g) => {
    const run = app.account ? runFor(g) : null;
    return h('a', { class: `booth b-${g.id}`, href: `#/t/${g.id}`, 'data-game': g.id },
      h('div', { class: 'emblem', 'aria-hidden': 'true', html: EMBLEM[g.id] }),
      h('div', { class: 'booth-txt' },
        h('h3', {}, g.name),
        h('p', { class: 'kind' }, `${g.kind}, ${g.ticks} tick${g.ticks > 1 ? 's' : ''}`),
        h('p', { class: 'what' }, g.short)),
      h('dl', { class: 'booth-stats' },
        h('div', {}, h('dt', {}, 'Win chance'), h('dd', {}, g.chance)),
        run?.n ? h('div', { class: run.net > 0 ? 'up' : run.net < 0 ? 'down' : '' }, h('dt', {}, 'You here'), h('dd', {}, `${run.net > 0 ? '+' : run.net < 0 ? '−' : ''}$${Math.abs(run.net).toFixed(2)}`)) : null));
  }));

  const root = h('main', { class: 'screen lounge' },
    h('div', { class: 'lounge-head' }, h('h1', {}, 'The lounge'), h('p', {}, 'Six bots, each trading one real Deriv contract. Pick a booth; the odds are printed at every one.')),
    hero,
    h('div', { class: 'sec' }, h('h2', {}, 'On the floor'), h('a', { href: '#/odds' }, 'How the odds work')),
    booths,
    h('p', { class: 'fine' }, 'Each bot is an animation over one real Deriv contract. None has an edge: on average Deriv keeps a small share of every stake.'));
  root.cleanup = () => { off?.(); offHist?.(); pool.destroy(); };
  return root;
}

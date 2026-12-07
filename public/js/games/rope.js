// Tightrope → ONETOUCH / NOTOUCH, 5 ticks. A walker crosses the real price path toward a flag at the barrier.
// Deriv's settled contract says whether the price touched it; the animation only shows that.
import { h, s, tween, dur, easeOutCubic, sleep } from '../fx.js';
import { contractLabel } from '../odds.js';
import { seg, chips } from './controls.js';

const W = 320, H = 230, PAD = 30, TICKS = 5;
const K = { near: 0.7, mid: 1.1, far: 1.6 };

/** Barrier offset from recent volatility: k × typical 5-tick move, rounded to the market's pip. */
export function barrierOffset(ticks, pip, dist, dir) {
  const q = ticks.map((t) => t.quote);
  const d = q.slice(1).map((v, i) => v - q[i]);
  const sd = d.length > 5 ? Math.sqrt(d.reduce((a, x) => a + x * x, 0) / d.length) : 10 ** -pip * 20;
  const off = Math.max(10 ** -pip * 2, sd * Math.sqrt(TICKS) * K[dist]);
  return `${dir === 'up' ? '+' : '-'}${off.toFixed(pip)}`;
}

export default {
  id: 'rope', name: 'Tightrope', short: 'Touch / no touch in 5 ticks', tone: 'porcelain', verb: 'Walk',
  market: '1HZ100V',
  initial: () => ({ type: 'NOTOUCH', dist: 'mid', dir: 'up' }),
  spec: (p, ctx) => ({ contract_type: p.type, barrier: barrierOffset(ctx.recent(), ctx.pip(), p.dist, p.dir), duration: TICKS }),
  other: (p, ctx) => ({ contract_type: p.type === 'ONETOUCH' ? 'NOTOUCH' : 'ONETOUCH', barrier: barrierOffset(ctx.recent(), ctx.pip(), p.dist, p.dir), duration: TICKS }),
  label: (p) => `${contractLabel(p.type, p.dir === 'up' ? 'above' : 'below')} in 5 ticks`,
  controls(p, set) {
    return [
      seg([{ value: 'ONETOUCH', label: 'Touch' }, { value: 'NOTOUCH', label: 'No touch' }], p.type, (type) => set({ ...p, type }), 'Touch or no touch'),
      h('div', { class: 'row2' },
        chips([{ value: 'up', label: 'Above' }, { value: 'down', label: 'Below' }], p.dir, (dir) => set({ ...p, dir }), 'Flag side'),
        chips([{ value: 'near', label: 'Near' }, { value: 'mid', label: 'Mid' }, { value: 'far', label: 'Far' }], p.dist, (dist) => set({ ...p, dist }), 'Flag distance')),
    ];
  },
  mount(stage) {
    const flagLine = s('line', { x1: 0, x2: W, class: 'flag-line' });
    const flag = s('g', { class: 'flag' }, s('line', { x1: 0, y1: 0, x2: 0, y2: 22, class: 'pole' }), s('path', { d: 'M0 0 L18 5 L0 11 Z', class: 'cloth' }));
    const rope = s('path', { class: 'rope', d: '' });
    const posts = s('g');
    const walker = s('g', { class: 'walker' },
      s('line', { x1: -16, y1: -16, x2: 16, y2: -16, class: 'pole-bar' }),
      s('circle', { cx: 0, cy: -30, r: 5, class: 'head' }),
      s('path', { d: 'M0 -25 L0 -10 M0 -10 L-5 0 M0 -10 L5 0 M0 -20 L-10 -16 M0 -20 L10 -16', class: 'body' }));
    const burst = s('circle', { r: 0, class: 'burst' });
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'rope-svg', 'aria-hidden': 'true' }, flagLine, flag, rope, posts, burst, walker);
    const note = h('p', { class: 'rope-note' }, '');
    const wrap = h('div', { class: 'rope-wrap' }, svg, note);
    stage.append(wrap);

    let pts = [], entry = null, side = 'up', wx = PAD, wy = H * 0.6, waiting = false;
    const placeW = (rot = 0) => walker.setAttribute('transform', `translate(${wx} ${wy}) rotate(${rot})`);
    const barrierY = () => (side === 'up' ? 46 : H - 46);
    const setFlag = () => { const y = barrierY(); flagLine.setAttribute('y1', y); flagLine.setAttribute('y2', y); flag.setAttribute('transform', `translate(${W - PAD - 4} ${side === 'up' ? y - 22 : y - 22})`); };
    // Map prices so the entry sits mid-way and the barrier sits on the flag line.
    const map = (list, barrierAbs) => {
      const by = barrierY(), ey = H / 2 + (side === 'up' ? 24 : -24);
      const span = Math.abs((barrierAbs ?? entry + (side === 'up' ? 1 : -1)) - entry) || 1;
      return list.map((q, i) => [PAD + i * ((W - PAD * 2) / TICKS), ey + ((q - entry) / span) * (by - ey) * (side === 'up' ? 1 : -1)]);
    };
    const draw = (P) => {
      rope.setAttribute('d', P.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' '));
      posts.replaceChildren(...P.map(([x, y]) => s('circle', { cx: x, cy: y, r: 3, class: 'post' })));
    };
    setFlag(); placeW();
    let barrierAbs = null;
    return {
      pick(p) { side = p.dir; setFlag(); wrap.dataset.type = p.type; note.textContent = p.type === 'ONETOUCH' ? 'Win if the price reaches the flag within 5 ticks.' : 'Win if the price never reaches the flag in 5 ticks.'; },
      wait(spec) {
        waiting = true; pts = []; entry = null; barrierAbs = null; wrap.classList.remove('won', 'lost', 'touched');
        burst.setAttribute('r', 0); draw([]); wx = PAD; wy = H * 0.6; placeW();
        this.offset = Number(spec?.barrier);
      },
      live(t) {
        if (!waiting) return;
        if (entry === null) { entry = t.quote; barrierAbs = entry + (Number.isFinite(this.offset) ? this.offset : 0); }
        pts.push(t.quote); if (pts.length > TICKS + 1) pts.shift();
        const P = map(pts, barrierAbs); draw(P);
        const [x, y] = P[P.length - 1]; wx = x; wy = y; placeW(Math.sin(Date.now() / 120) * 8);
      },
      async land(r) {
        waiting = false;
        entry = r.entryQuote ?? r.ticks[0]?.quote;
        const b = String(r.barrier ?? '');
        barrierAbs = /^[+-]/.test(b) ? entry + Number(b) : Number(b) || barrierAbs;
        const list = r.ticks.length ? r.ticks.map((t) => t.quote) : [entry, r.exitQuote];
        const P = map(list, barrierAbs); draw(P);
        const touched = (r.contract_type === 'ONETOUCH') === (r.status === 'won');
        // where it touched: the first tick at or beyond the barrier (Deriv may also count moves between ticks)
        let hit = list.findIndex((q) => (side === 'up' ? q >= barrierAbs : q <= barrierAbs));
        if (touched && hit < 0) hit = P.length - 1;
        const stopAt = touched ? hit : P.length - 1;
        for (let i = 0; i <= stopAt; i++) {
          const [x, y] = P[i], fx = wx, fy = wy;
          await tween(dur(240), (t) => { wx = fx + (x - fx) * t; wy = fy + (y - fy) * t; placeW(Math.sin(t * Math.PI) * 10); }, easeOutCubic);
        }
        if (touched) {
          wrap.classList.add('touched');
          await tween(dur(420), (t) => burst.setAttribute('r', 6 + t * 30));
        }
        await sleep(dur(120));
        wrap.classList.add(r.status);
        note.textContent = touched ? 'The price touched the flag.' : 'The price never reached the flag.';
      },
      stop() { waiting = false; },
    };
  },
};

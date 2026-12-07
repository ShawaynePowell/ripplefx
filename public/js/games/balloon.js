// Balloon Ride → CALL / PUT (Rise / Fall), 5 ticks. The balloon follows the real price; Deriv's settled
// contract decides whether it finished above (Rise) or below (Fall) the entry price.
import { h, s, tween, dur, easeOutCubic } from '../fx.js';
import { contractLabel } from '../odds.js';
import { seg } from './controls.js';

const W = 320, H = 230, PAD = 34;

export default {
  id: 'balloon', name: 'Balloon Ride', short: 'Rise / fall over 5 ticks', tone: 'sky', verb: 'Launch',
  market: '1HZ100V',
  initial: () => ({ type: 'CALL' }),
  spec: (p) => ({ contract_type: p.type, barrier: null, duration: 5 }),
  other: (p) => ({ contract_type: p.type === 'CALL' ? 'PUT' : 'CALL', barrier: null, duration: 5 }),
  label: (p) => `${contractLabel(p.type)} over 5 ticks`,
  controls(p, set) {
    return [
      seg([{ value: 'CALL', label: 'Rise' }, { value: 'PUT', label: 'Fall' }], p.type, (type) => set({ type }), 'Rise or fall'),
      h('p', { class: 'pick-note' }, 'Rise wins if the 5th tick ends above the entry price; Fall if below. Equal loses both.'),
    ];
  },
  mount(stage) {
    const entryLine = s('line', { x1: 0, x2: W, y1: H / 2, y2: H / 2, class: 'entry-line' });
    const entryText = s('text', { x: 6, y: H / 2 - 6, class: 'entry-text' }, 'entry');
    const path = s('path', { class: 'trail', d: '' });
    const dots = s('g');
    const balloon = s('g', { class: 'balloon' },
      s('path', { class: 'string', d: 'M0 22 C-4 30 4 36 0 46' }),
      s('path', { class: 'envelope', d: 'M0 -24 C16 -24 22 -10 22 0 C22 12 10 20 3 22 L-3 22 C-10 20 -22 12 -22 0 C-22 -10 -16 -24 0 -24 Z' }),
      s('path', { class: 'stripe', d: 'M0 -24 C7 -16 8 8 3 22 L-3 22 C-8 8 -7 -16 0 -24 Z' }),
      s('rect', { class: 'basket', x: -6, y: 44, width: 12, height: 9, rx: 2 }));
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'sky', 'aria-hidden': 'true' },
      s('g', { class: 'clouds' }, s('ellipse', { cx: 60, cy: 40, rx: 34, ry: 10 }), s('ellipse', { cx: 250, cy: 190, rx: 40, ry: 11 }), s('ellipse', { cx: 210, cy: 30, rx: 22, ry: 7 })),
      entryLine, entryText, path, dots, balloon);
    const wrap = h('div', { class: 'balloon-wrap' }, svg);
    stage.append(wrap);

    let pts = [], entry = null, bx = PAD, by = H / 2, bob = 0, raf = 0, waiting = false;
    const place = () => balloon.setAttribute('transform', `translate(${bx} ${by - 30 + Math.sin(bob) * 3})`);
    const xy = (i, q, range) => [PAD + i * ((W - PAD * 2) / 5), H / 2 - ((q - entry) / range) * (H / 2 - 30)];
    const draw = (list) => {
      if (entry === null || !list.length) { path.setAttribute('d', ''); dots.replaceChildren(); return null; }
      const range = Math.max(...list.map((q) => Math.abs(q - entry)), 1e-9) * 1.15;
      const P = list.map((q, i) => xy(i, q, range));
      path.setAttribute('d', P.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' '));
      dots.replaceChildren(...P.map(([x, y], i) => s('circle', { cx: x, cy: y, r: i === 0 ? 4 : 3, class: i === 0 ? 'dot entry' : 'dot' })));
      return P[P.length - 1];
    };
    const idleLoop = () => { bob += 0.05; place(); raf = requestAnimationFrame(idleLoop); };
    raf = requestAnimationFrame(idleLoop);
    const moveTo = async ([x, y]) => { const fx = bx, fy = by; await tween(dur(380), (t) => { bx = fx + (x - fx) * t; by = fy + (y - fy) * t; }, easeOutCubic); };
    return {
      pick(p) { wrap.dataset.side = p.type === 'CALL' ? 'rise' : 'fall'; },
      wait() { waiting = true; pts = []; entry = null; wrap.classList.remove('won', 'lost'); draw([]); bx = PAD; by = H / 2; },
      live(t) {
        if (!waiting) return;
        if (entry === null) entry = t.quote;
        pts.push(t.quote);
        if (pts.length > 6) pts.shift();
        const last = draw(pts);
        if (last) moveTo(last);
      },
      async land(r) {
        waiting = false;
        entry = r.entryQuote ?? r.ticks[0]?.quote ?? null;
        const list = r.ticks.length ? r.ticks.map((t) => t.quote) : [entry, r.exitQuote];
        if (list[list.length - 1] !== r.exitQuote && Number.isFinite(r.exitQuote)) list.push(r.exitQuote);
        const last = draw(list);
        if (last) await moveTo(last);
        wrap.classList.add(r.status);
      },
      stop() { waiting = false; },
      destroy() { cancelAnimationFrame(raf); },
    };
  },
};

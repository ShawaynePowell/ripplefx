// Peak Race → TICKHIGH / TICKLOW (High/Low Ticks), 5 ticks. Five runners, one per tick of the contract;
// each climbs to its tick's price. You pick the runner whose tick ends highest (or lowest).
// Deriv's settled contract decides; the race only shows its ticks. Deriv stops a lost race early.
import { h, s, tween, dur, easeOutBack, sleep } from '../fx.js';
import { contractLabel, tickPeakWins } from '../odds.js';
import { seg } from './controls.js';
import { sfx } from '../sound.js';
import { useLooks } from './looks.js';

const W = 320, H = 228, BASE = 200, LANE = 52, X0 = 30;

export default {
  id: 'peak', name: 'Crest', kind: 'High / Low Ticks', ticks: 5, chance: 'about 20%', short: 'Five runners race to the highest (or lowest) tick', tone: 'sky', verb: 'Race',
  market: '1HZ100V',
  initial: () => ({ type: 'TICKHIGH', tick: 1 }),
  spec: (p) => ({ contract_type: p.type, selected_tick: p.tick, barrier: null, duration: 5 }),
  options: (p) => [1, 2, 3, 4, 5].map((k) => ({ contract_type: p.type, selected_tick: k, barrier: null, duration: 5 })),
  label: (p) => contractLabel(p.type, p.tick),
  controls(p, set) {
    return [
      seg([{ value: 'TICKHIGH', label: 'Highest' }, { value: 'TICKLOW', label: 'Lowest' }], p.type, (type) => set({ ...p, type }), 'Highest or lowest'),
      h('div', { class: 'runners', role: 'radiogroup', 'aria-label': 'Your runner' }, [1, 2, 3, 4, 5].map((k) => h('button', {
        type: 'button', role: 'radio', 'aria-checked': String(k === p.tick), 'aria-label': `Runner ${k}`, class: k === p.tick ? 'on' : '',
        onclick: () => set({ ...p, tick: k }),
      }, h('b', {}, String(k)), h('small', {}, `tick ${k}`)))),
    ];
  },
  mount(stage, ctx) {
    useLooks();
    const lanes = [];
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'peak-svg', 'aria-hidden': 'true' },
      s('line', { x1: 10, x2: W - 10, y1: BASE, y2: BASE, class: 'ground' }));
    for (let k = 1; k <= 5; k++) {
      const x = X0 + (k - 1) * LANE + LANE / 2 - 6;
      const col = s('rect', { x: x - 16, width: 32, y: BASE, height: 0, rx: 8, class: 'col' });
      const price = s('text', { x, y: BASE + 18, class: 'price-tag' }, ''); // under the ground line, clear of the crown
      const crown = s('path', { d: 'M-12 0 L-12 -12 L-6 -5 L0 -15 L6 -5 L12 -12 L12 0 Z', class: 'crown', transform: `translate(${x} ${BASE})`, opacity: 0 });
      const runner = s('g', { class: 'runner', transform: `translate(${x} ${BASE})`, style: 'cursor:pointer' },
        s('circle', { cy: -16, r: 15, class: 'body' }), s('text', { y: -10, class: 'num' }, String(k)));
      runner.addEventListener('click', () => ctx.setPick?.({ tick: k }));
      svg.append(col, price, crown, runner);
      lanes.push({ x, col, price, crown, runner, y: BASE });
    }
    const note = h('p', { class: 'peak-note' }, '');
    const wrap = h('div', { class: 'peak-wrap' }, svg, note);
    stage.append(wrap);

    let pick = { type: 'TICKHIGH', tick: 1 }, live = [], waiting = false, raf = 0;
    const place = (L, y, hop = 0) => {
      L.y = y;
      L.runner.setAttribute('transform', `translate(${L.x} ${y - hop})`);
      L.col.setAttribute('y', y); L.col.setAttribute('height', Math.max(0, BASE - y));
      L.crown.setAttribute('transform', `translate(${L.x} ${y - 36})`);
    };
    const heights = (qs) => {
      const lo = Math.min(...qs), hi = Math.max(...qs);
      return qs.map((q) => (hi === lo ? BASE - 90 : BASE - 30 - ((q - lo) / (hi - lo)) * 115));
    };
    const reset = () => lanes.forEach((L) => { place(L, BASE); L.price.textContent = ''; L.crown.setAttribute('opacity', 0); L.runner.classList.remove('won', 'lost', 'top', 'out'); });
    const bounce = () => {
      const t = performance.now() / 160;
      lanes.forEach((L, i) => { if (L.y === BASE) place(L, BASE, Math.abs(Math.sin(t + i * 0.9)) * 8); });
      if (waiting) raf = requestAnimationFrame(bounce);
    };
    return {
      pick(p) {
        pick = p;
        lanes.forEach((L, i) => L.runner.classList.toggle('mine', i + 1 === p.tick));
        wrap.dataset.type = p.type;
        note.textContent = p.type === 'TICKHIGH' ? `Win if runner ${p.tick}'s tick is the highest of the five (a tie for highest counts).` : `Win if runner ${p.tick}'s tick is the lowest of the five (a tie for lowest counts).`;
      },
      wait() {
        reset(); live = []; waiting = true; wrap.classList.remove('won', 'lost');
        raf = requestAnimationFrame(bounce);
      },
      live(t) {
        if (!waiting || live.length >= 5) return;
        live.push(t.quote);
        sfx('blip', live.length / 5);
        const hs = heights(live);
        live.forEach((q, i) => place(lanes[i], hs[i]));
      },
      async land(r) {
        waiting = false; cancelAnimationFrame(raf);
        const all = r.ticks.map((t) => t.quote);
        // The contract's five ticks. Deriv's tick_stream may or may not include an extra entry tick:
        // take the window that agrees with Deriv's settled result.
        // Deriv settles early once your pick can no longer win, so a lost race may have fewer than five ticks.
        const first = all.slice(0, 5), last = all.slice(-5);
        const fits = (qs) => tickPeakWins(r.contract_type, pick.tick, qs) === (r.status === 'won');
        const qs = all.length < 5 ? all : fits(first) ? first : fits(last) ? last : first;
        const pip = ctx.pip();
        reset();
        const hs = heights(qs);
        for (let i = 0; i < qs.length; i++) {
          const L = lanes[i];
          L.price.textContent = Number(qs[i]).toFixed(pip);
          sfx('blip', (BASE - hs[i]) / 145);
          await tween(dur(380), (t) => place(L, BASE + (hs[i] - BASE) * t), easeOutBack);
          await sleep(dur(60));
        }
        const ext = r.contract_type === 'TICKLOW' ? Math.min(...qs) : Math.max(...qs);
        lanes.forEach((L, i) => {
          if (qs[i] === ext) { L.crown.setAttribute('opacity', 1); L.runner.classList.add('top'); }
        });
        lanes[pick.tick - 1].runner.classList.add(r.status);
        wrap.classList.add(r.status);
        for (let i = qs.length; i < 5; i++) lanes[i].runner.classList.add('out');
        const leaders = qs.map((q, i) => (q === ext ? i + 1 : 0)).filter(Boolean);
        const word = r.contract_type === 'TICKLOW' ? 'lowest' : 'highest';
        note.textContent = qs.length < 5
          ? `Runner ${leaders.join(' and ')} went ${r.contract_type === 'TICKLOW' ? 'lower' : 'higher'} than yours, so Deriv ended the race after ${qs.length} tick${qs.length === 1 ? '' : 's'}: runner ${pick.tick} can't win.`
          : `Runner ${leaders.join(' and ')} finished ${word}. You picked ${pick.tick}.`;
      },
      stop() { waiting = false; cancelAnimationFrame(raf); },
    };
  },
};

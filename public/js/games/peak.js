// Trade Winds, a balloon race → TICKHIGH / TICKLOW (High/Low Ticks), 5 ticks. Five hot-air balloons, one per tick of
// the contract; each rises to its tick's price. You pick the runner whose tick ends highest (or lowest).
// Deriv's settled contract decides; the race only shows its ticks. Deriv stops a lost race early.
import { h, s, tween, dur, easeOutBack, sleep } from '../fx.js';
import { contractLabel, tickPeakWins } from '../odds.js';
import { seg } from './controls.js';
import { sfx } from '../sound.js';
import { useLooks } from './looks.js';

const W = 320, H = 228, BASE = 200, LANE = 52, X0 = 30;
const HUES = ['#E8524A', '#F2B84B', '#4FF0C8', '#6EA8FF', '#C77DFF'];
// A balloon whose basket sits at (0, 0): envelope with two stripes, ropes, wicker basket, number on the envelope.
const balloon = (k) => `
  <path d="M-9 -18 Q-18 -31 -17 -43 Q-15 -60 0 -60 Q15 -60 17 -43 Q18 -31 9 -18 Z" class="env" fill="${HUES[k - 1]}"/>
  <path d="M-4 -19 Q-8 -40 0 -60 Q8 -40 4 -19 Z" class="env-stripe"/>
  <path d="M-9 -18 Q-18 -31 -17 -43 Q-15 -60 0 -60 Q15 -60 17 -43 Q18 -31 9 -18 Z" class="env-shade"/>
  <path d="M-8.4 -18 L-4.6 -8 M8.4 -18 L4.6 -8" class="ropes"/>
  <rect x="-5.4" y="-8" width="10.8" height="8" rx="1.6" class="basket"/>
  <circle cy="-42" r="8.2" class="env-badge"/>`;

export default {
  id: 'peak', name: 'Trade Winds', kind: 'High / Low Ticks', ticks: 5, chance: 'about 20%', short: 'Five balloons rise, one per real tick; pick the highest (or lowest)', tone: 'sky', verb: 'Launch',
  market: '1HZ100V',
  initial: () => ({ type: 'TICKHIGH', tick: 1 }),
  spec: (p) => ({ contract_type: p.type, selected_tick: p.tick, barrier: null, duration: 5 }),
  options: (p) => [1, 2, 3, 4, 5].map((k) => ({ contract_type: p.type, selected_tick: k, barrier: null, duration: 5 })),
  label: (p) => contractLabel(p.type, p.tick),
  controls(p, set) {
    return [
      seg([{ value: 'TICKHIGH', label: 'Highest' }, { value: 'TICKLOW', label: 'Lowest' }], p.type, (type) => set({ ...p, type }), 'Highest or lowest'),
      h('div', { class: 'runners', role: 'radiogroup', 'aria-label': 'Your balloon' }, [1, 2, 3, 4, 5].map((k) => h('button', {
        type: 'button', role: 'radio', 'aria-checked': String(k === p.tick), 'aria-label': `Balloon ${k}`, class: k === p.tick ? 'on' : '',
        onclick: () => set({ ...p, tick: k }),
      }, h('b', {}, String(k)), h('small', {}, `tick ${k}`)))),
    ];
  },
  mount(stage, ctx) {
    useLooks();
    const lanes = [];
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'peak-svg sky', 'aria-hidden': 'true' },
      s('path', { d: 'M30 52 q8 -12 20 -6 q10 -10 22 0 q12 0 10 8 z M220 34 q8 -12 20 -6 q10 -10 22 0 q12 0 10 8 z M150 110 q6 -9 15 -4 q8 -8 17 0 q9 0 8 6 z', class: 'cloud-bg' }),
      s('path', { d: `M0 ${BASE} L${W} ${BASE} L${W} ${H} L0 ${H} Z`, class: 'field-bg' }),
      s('line', { x1: 10, x2: W - 10, y1: BASE, y2: BASE, class: 'ground' }));
    for (let k = 1; k <= 5; k++) {
      const x = X0 + (k - 1) * LANE + LANE / 2 - 6;
      const col = s('line', { x1: x, x2: x, y1: BASE, y2: BASE, class: 'col tether' });
      const price = s('text', { x, y: BASE + 18, class: 'price-tag' }, ''); // under the ground line, clear of the crown
      const crown = s('path', { d: 'M-10 0 L-10 -10 L-5 -4 L0 -13 L5 -4 L10 -10 L10 0 Z', class: 'crown', transform: `translate(${x} ${BASE})`, opacity: 0 });
      const runner = s('g', { class: 'runner balloon', transform: `translate(${x} ${BASE})`, style: 'cursor:pointer', html: balloon(k) });
      runner.append(s('text', { y: -38.4, class: 'num' }, String(k)));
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
      L.col.setAttribute('y2', y);
      L.crown.setAttribute('transform', `translate(${L.x} ${y - 64})`);
    };
    const heights = (qs) => {
      const lo = Math.min(...qs), hi = Math.max(...qs);
      return qs.map((q) => (hi === lo ? BASE - 70 : BASE - 22 - ((q - lo) / (hi - lo)) * 96));
    };
    const noteFor = (p) => p.type === 'TICKHIGH' ? `Win if balloon ${p.tick}'s tick is the highest of the five (a tie for highest counts).` : `Win if balloon ${p.tick}'s tick is the lowest of the five (a tie for lowest counts).`;
    const reset = () => lanes.forEach((L) => { place(L, BASE); L.price.textContent = ''; L.crown.setAttribute('opacity', 0); L.runner.classList.remove('won', 'lost', 'top', 'out'); });
    // After each result the balloons float back down to the field, ready for the next launch.
    let back = 0, landing = false;
    const goBack = () => {
      const from = lanes.map((L) => L.y);
      landing = true;
      lanes.forEach((L) => L.crown.setAttribute('opacity', 0));
      tween(dur(700), (t) => { if (landing) lanes.forEach((L, i) => place(L, from[i] + (BASE - from[i]) * t)); }).then(() => {
        if (!landing) return;
        landing = false; reset(); wrap.classList.remove('won', 'lost'); note.textContent = noteFor(pick);
      });
    };
    const bounce = () => {
      const t = performance.now() / 260;
      lanes.forEach((L, i) => { if (L.y === BASE) place(L, BASE, Math.abs(Math.sin(t + i * 0.9)) * 5); }); // tugging at the ground, burners lit
      if (waiting) raf = requestAnimationFrame(bounce);
    };
    return {
      pick(p) {
        pick = p;
        lanes.forEach((L, i) => L.runner.classList.toggle('mine', i + 1 === p.tick));
        wrap.dataset.type = p.type;
        note.textContent = noteFor(p);
      },
      wait() {
        clearTimeout(back); landing = false;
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
        clearTimeout(back); back = setTimeout(goBack, dur(2600));
        for (let i = qs.length; i < 5; i++) lanes[i].runner.classList.add('out');
        const leaders = qs.map((q, i) => (q === ext ? i + 1 : 0)).filter(Boolean);
        const word = r.contract_type === 'TICKLOW' ? 'lowest' : 'highest';
        note.textContent = qs.length < 5
          ? `Balloon ${leaders.join(' and ')} went ${r.contract_type === 'TICKLOW' ? 'lower' : 'higher'} than yours, so Deriv ended the race after ${qs.length} tick${qs.length === 1 ? '' : 's'}: balloon ${pick.tick} can't win.`
          : `Balloon ${leaders.join(' and ')} finished ${word}. You picked ${pick.tick}.`;
      },
      stop() { waiting = false; cancelAnimationFrame(raf); clearTimeout(back); landing = false; },
    };
  },
};

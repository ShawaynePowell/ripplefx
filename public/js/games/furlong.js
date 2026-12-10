// Ripple Furlong → DIGITMATCH / DIGITDIFF, 1 tick. Ten horses, numbered 0–9, race while Deriv settles the trade;
// then the horse of Deriv's exit digit surges and crosses the line first. The finish is planned only after the
// contract settles: the winner is always that digit and every other horse stops short of the line.
// (The id stays 'eggs' so saved picks, links and settings keep working.)
import { h, sleep, dur, tween } from '../fx.js';
import { contractLabel } from '../odds.js';
import { seg, digitRow } from './controls.js';
import { sfx } from '../sound.js';
import { useLooks } from './looks.js';

const SILKS = ['#E8524A', '#F2B84B', '#4FF0C8', '#6EA8FF', '#C77DFF', '#FF8FB1', '#9BE15D', '#FF9F43', '#E9F5F1', '#2BC4D9'];
export const HORSE = (silk) => `<svg viewBox="0 0 44 26" aria-hidden="true">
  <path d="M9 11 Q3 11 1.5 17 Q5 14 9.5 14 Z" class="h-tail"/>
  <g class="lg lg-b1"><rect x="10.5" y="14" width="2.2" height="10" rx="1.1" class="h-leg"/></g>
  <g class="lg lg-f1"><rect x="25" y="14" width="2.2" height="10" rx="1.1" class="h-leg"/></g>
  <ellipse cx="18.5" cy="12.5" rx="10.5" ry="5.2" class="h-body"/>
  <path d="M25 10.5 L31 3.5 L34.5 5 L29.5 13.5 Z" class="h-body"/>
  <path d="M30.5 2.6 Q37 1.4 39.6 5.6 Q39.4 7.4 37.4 7 Q34 6 31.6 6.8 Z" class="h-body"/>
  <path d="M30.6 3 L31.8 0.4 L33 2.8 Z" class="h-body"/>
  <path d="M27 6.4 L31 2.4" class="h-mane"/>
  <g class="lg lg-b2"><rect x="13.5" y="14" width="2.2" height="10" rx="1.1" class="h-leg h-far"/></g>
  <g class="lg lg-f2"><rect x="22" y="14" width="2.2" height="10" rx="1.1" class="h-leg h-far"/></g>
  <path d="M15 8.6 L23 8.6 L22 13 L16 13 Z" fill="${silk}" opacity=".9"/>
  <path d="M17 7.8 Q18 2.6 21.6 2.2 L23.4 4.8 Q21 5.6 21.6 8.6 Z" fill="${silk}"/>
  <circle cx="22.4" cy="1.8" r="1.9" fill="${silk}"/><path d="M21 1.4 L25.2 1.2" stroke="#071416" stroke-width=".8"/>
</svg>`;

// Where each horse ends: the digit's horse on the line (1), the rest strung out behind it, never on it.
export function finishLine(digit, rand = Math.random) {
  return Array.from({ length: 10 }, (_, d) => (d === digit ? 1 : 0.7 + rand() * 0.24));
}

export default {
  id: 'eggs', name: 'Ripple Furlong', kind: 'Digit Matches / Differs', ticks: 1, chance: '10% or 90%', short: 'Ten horses race; the last digit wins it', tone: 'mint', verb: 'Race',
  market: '1HZ25V',
  initial: () => ({ type: 'DIGITDIFF', barrier: 3 }),
  spec: (p) => ({ contract_type: p.type, barrier: p.barrier, duration: 1 }),
  label: (p) => contractLabel(p.type, p.barrier),
  controls(p, set) {
    return [
      seg([{ value: 'DIGITMATCH', label: 'Matches' }, { value: 'DIGITDIFF', label: 'Differs' }], p.type, (type) => set({ ...p, type }), 'Matches or differs'),
      digitRow(p.type, p.barrier, (barrier) => set({ ...p, barrier }), { label: 'Your horse' }),
    ];
  },
  mount(stage, ctx) {
    useLooks();
    const lanes = [], horses = [];
    const field = h('div', { class: 'fl-lanes' });
    for (let d = 0; d < 10; d++) {
      const horse = h('span', { class: 'horse', html: HORSE(SILKS[d]) });
      horse.style.setProperty('--gait', `${-d * 37}ms`);
      const lane = h('button', { type: 'button', class: 'lane', 'data-digit': d, 'aria-label': `Horse ${d}`, onclick: () => ctx.setPick?.({ barrier: d }) },
        h('b', { class: 'gate', style: `--silk:${SILKS[d]}` }, String(d)), h('span', { class: 'track' }, horse));
      lanes.push(lane); horses.push(horse); field.append(lane);
    }
    const flash = h('i', { class: 'photo' });
    const course = h('div', { class: 'course' }, field, h('i', { class: 'finish' }), flash);
    stage.append(course);
    const pos = Array(10).fill(0);
    const put = () => horses.forEach((el, d) => el.style.setProperty('--p', pos[d].toFixed(4)));
    put();
    let raf = 0, hooves = 0;
    const quiet = () => { cancelAnimationFrame(raf); raf = 0; clearInterval(hooves); hooves = 0; };
    return {
      pick(p) {
        lanes.forEach((l, d) => {
          const mine = d === p.barrier;
          l.classList.toggle('picked', mine);
          l.classList.toggle('winning', p.type === 'DIGITMATCH' ? mine : !mine);
        });
      },
      wait() {
        quiet();
        course.classList.remove('done');
        lanes.forEach((l) => l.classList.remove('landed', 'won', 'lost'));
        pos.fill(0); put();
        course.classList.add('running');
        sfx('whoosh'); hooves = setInterval(() => sfx('knock'), 140);
        // The field breaks and jostles for the lead while Deriv settles; nobody gets near the line yet.
        const pace = Array.from({ length: 10 }, () => 0.8 + Math.random() * 0.2), phase = Array.from({ length: 10 }, () => Math.random() * 6);
        const t0 = performance.now();
        const step = (now) => {
          const t = (now - t0) / 1000;
          for (let d = 0; d < 10; d++) pos[d] = Math.max(0, 0.6 * (1 - Math.exp(-t / 1.6)) * pace[d] + 0.025 * Math.sin(t * 2.2 + phase[d]));
          put(); raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
      },
      async land(r) {
        cancelAnimationFrame(raf); raf = 0;
        const from = pos.slice(), to = finishLine(r.exitDigit);
        const surge = (t) => t * t * (3 - 2 * t), fade = (t) => 1 - (1 - t) ** 2;
        await tween(dur(1300), (t) => {
          for (let d = 0; d < 10; d++) pos[d] = from[d] + (to[d] - from[d]) * (d === r.exitDigit ? surge(t) : fade(t));
          put();
        }, (t) => t);
        quiet();
        course.classList.remove('running');
        flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go');
        sfx('thump');
        lanes[r.exitDigit].classList.add('landed', r.status);
        course.classList.add('done');
        await sleep(dur(650));
      },
      stop() { quiet(); course.classList.remove('running'); },
    };
  },
};

// Golden Eggs → DIGITMATCH / DIGITDIFF, 1 tick. The egg of Deriv's exit digit cracks open.
import { h, sleep, dur } from '../fx.js';
import { contractLabel } from '../odds.js';
import { seg, digitRow } from './controls.js';
import { sfx } from '../sound.js';
import { useLooks } from './looks.js';

const EGG = 'M30 4 C44 4 54 26 54 46 C54 62 43 72 30 72 C17 72 6 62 6 46 C6 26 16 4 30 4 Z';
const eggSvg = (d) => `<svg viewBox="0 0 60 76" aria-hidden="true">
  <g class="whole"><path d="${EGG}" class="shell"/><path d="M18 22 C20 14 24 10 28 9" class="shine"/><text x="30" y="52" class="enum">${d}</text></g>
  <g class="open">
    <path class="cup" d="M6 44 C6 62 17 72 30 72 C43 72 54 62 54 44 l-6 5 l-6 -7 l-6 6 l-6 -7 l-6 7 l-6 -6 l-6 7 Z"/>
    <circle class="yolk" cx="30" cy="52" r="13"/><text x="30" y="58" class="ynum">${d}</text>
    <path class="cap" d="M6 44 C6 24 16 4 30 4 C44 4 54 24 54 44 l-6 5 l-6 -7 l-6 6 l-6 -7 l-6 7 l-6 -6 l-6 7 Z"/>
  </g></svg>`;

export default {
  id: 'eggs', name: 'Aurelia', kind: 'Digit Matches / Differs', ticks: 1, chance: '10% or 90%', short: 'Ten golden eggs, the last digit cracks one', tone: 'mint', verb: 'Crack',
  market: '1HZ25V',
  initial: () => ({ type: 'DIGITDIFF', barrier: 3 }),
  spec: (p) => ({ contract_type: p.type, barrier: p.barrier, duration: 1 }),
  label: (p) => contractLabel(p.type, p.barrier),
  controls(p, set) {
    return [
      seg([{ value: 'DIGITMATCH', label: 'Matches' }, { value: 'DIGITDIFF', label: 'Differs' }], p.type, (type) => set({ ...p, type }), 'Matches or differs'),
      digitRow(p.type, p.barrier, (barrier) => set({ ...p, barrier }), { label: 'Your egg' }),
    ];
  },
  mount(stage, ctx) {
    useLooks();
    const eggs = [];
    const nest = h('div', { class: 'nest' });
    for (let d = 0; d < 10; d++) {
      const egg = h('button', { type: 'button', class: 'egg', 'data-digit': d, 'aria-label': `Egg ${d}`, html: eggSvg(d), onclick: () => ctx.setPick?.({ barrier: d }) });
      egg.style.setProperty('--i', d);
      eggs.push(egg); nest.append(egg);
    }
    stage.append(nest);
    let knocks = 0;
    const quiet = () => { clearInterval(knocks); knocks = 0; };
    return {
      pick(p) { eggs.forEach((e, d) => { e.classList.toggle('picked', d === p.barrier); e.classList.toggle('match', p.type === 'DIGITMATCH'); }); },
      wait() {
        nest.classList.remove('done');
        eggs.forEach((e) => e.classList.remove('cracked', 'dim', 'won', 'lost'));
        nest.classList.add('wobble');
        quiet(); sfx('knock'); knocks = setInterval(() => sfx('knock'), 250);
      },
      async land(r) {
        nest.classList.remove('wobble'); quiet();
        sfx('crack');
        const egg = eggs[r.exitDigit];
        egg.classList.add('cracked', r.status);
        await sleep(dur(150));
        eggs.forEach((e, d) => { if (d !== r.exitDigit) e.classList.add('dim'); });
        nest.classList.add('done');
        await sleep(dur(650));
      },
      stop() { nest.classList.remove('wobble'); quiet(); },
    };
  },
};

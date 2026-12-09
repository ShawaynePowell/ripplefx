// Treasure Chests → DIGITMATCH / DIGITDIFF, 1 tick. Ten chests numbered 0–9; the chest of Deriv's exit digit opens.
import { h, sleep, dur } from '../fx.js';
import { contractLabel } from '../odds.js';
import { seg, digitRow } from './controls.js';
import { sfx } from '../sound.js';
import { useLooks } from './looks.js';

const chestSvg = (d) => `<svg viewBox="0 0 64 60" aria-hidden="true">
  <g class="lid"><path d="M6 24 C6 10 18 6 32 6 C46 6 58 10 58 24 Z" class="wood"/><path d="M6 24 C6 10 18 6 32 6 C46 6 58 10 58 24" class="band"/><rect x="29" y="6" width="6" height="18" class="strap"/></g>
  <g class="glow"><circle cx="32" cy="24" r="18" class="shine"/><circle cx="32" cy="22" r="11" class="coin"/><text x="32" y="27" class="cnum">${d}</text></g>
  <rect x="6" y="24" width="52" height="30" rx="4" class="wood"/><rect x="29" y="24" width="6" height="30" class="strap"/>
  <rect x="25" y="28" width="14" height="12" rx="3" class="lock"/><text x="32" y="52" class="dnum">${d}</text></svg>`;

export default {
  id: 'chests', name: 'Bounty', kind: 'Digit Matches / Differs', ticks: 1, chance: '10% or 90%', short: 'Ten chests, the last digit opens one', tone: 'porcelain', verb: 'Open',
  market: '1HZ10V',
  initial: () => ({ type: 'DIGITMATCH', barrier: 7 }),
  spec: (p) => ({ contract_type: p.type, barrier: p.barrier, duration: 1 }),
  label: (p) => contractLabel(p.type, p.barrier),
  controls(p, set) {
    return [
      seg([{ value: 'DIGITMATCH', label: 'Matches' }, { value: 'DIGITDIFF', label: 'Differs' }], p.type, (type) => set({ ...p, type }), 'Matches or differs'),
      digitRow(p.type, p.barrier, (barrier) => set({ ...p, barrier }), { label: 'Your chest' }),
    ];
  },
  mount(stage, ctx) {
    useLooks();
    const chests = [];
    const vault = h('div', { class: 'vault' });
    for (let d = 0; d < 10; d++) {
      const c = h('button', { type: 'button', class: 'chest', 'data-digit': d, 'aria-label': `Chest ${d}`, html: chestSvg(d), onclick: () => ctx.setPick?.({ barrier: d }) });
      c.style.setProperty('--i', d);
      chests.push(c); vault.append(c);
    }
    stage.append(vault);
    let shakes = 0;
    const quiet = () => { clearInterval(shakes); shakes = 0; };
    return {
      pick(p) { chests.forEach((c, d) => c.classList.toggle('picked', d === p.barrier)); vault.dataset.type = p.type; },
      wait() {
        chests.forEach((c) => c.classList.remove('open', 'dim', 'won', 'lost'));
        vault.classList.remove('done');
        vault.classList.add('rattle');
        quiet(); sfx('rattle'); shakes = setInterval(() => sfx('rattle'), 350);
      },
      async land(r) {
        vault.classList.remove('rattle'); quiet();
        sfx('creak');
        const c = chests[r.exitDigit];
        c.classList.add('open', r.status);
        await sleep(dur(200));
        chests.forEach((x, d) => { if (d !== r.exitDigit) x.classList.add('dim'); });
        vault.classList.add('done');
        await sleep(dur(600));
      },
      stop() { vault.classList.remove('rattle'); quiet(); },
    };
  },
};

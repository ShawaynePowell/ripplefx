// Pirate’s Vault, a safe → DIGITMATCH / DIGITDIFF, 1 tick. A vault dial numbered 0–9 spins while Deriv settles, clicks to
// a stop on Deriv's exit digit, and the door swings open: gold inside on a win, an empty vault on a loss.
// (The id stays 'chests' so saved picks and links keep working.)
import { h, s, sleep, dur, tween } from '../fx.js';
import { contractLabel } from '../odds.js';
import { seg, digitRow } from './controls.js';
import { sfx } from '../sound.js';
import { useLooks } from './looks.js';

const CX = 150, CY = 120;
// The dial's turn that puts digit d under the pointer at the top, after at least `turns` full turns from `from`.
export function dialTurn(from, d, turns = 1) {
  const target = -d * 36;
  return from + turns * 360 + ((target - from) % 360 + 360) % 360;
}

export default {
  id: 'chests', name: 'Pirate’s Vault', kind: 'Digit Matches / Differs', ticks: 1, chance: '10% or 90%', short: 'A vault dial clicks to the last digit, then the door swings open', tone: 'porcelain', verb: 'Crack',
  market: '1HZ10V',
  initial: () => ({ type: 'DIGITMATCH', barrier: 7 }),
  spec: (p) => ({ contract_type: p.type, barrier: p.barrier, duration: 1 }),
  label: (p) => contractLabel(p.type, p.barrier),
  controls(p, set) {
    return [
      seg([{ value: 'DIGITMATCH', label: 'Matches' }, { value: 'DIGITDIFF', label: 'Differs' }], p.type, (type) => set({ ...p, type }), 'Matches or differs'),
      digitRow(p.type, p.barrier, (barrier) => set({ ...p, barrier }), { label: 'Your number' }),
    ];
  },
  mount(stage, ctx) {
    useLooks();
    const nums = [];
    const dial = s('g', { class: 'dial' });
    dial.append(s('circle', { cx: CX, cy: CY, r: 56, class: 'dial-face' }));
    for (let k = 0; k < 60; k++) {
      const a = (k * 6 - 90) * Math.PI / 180, r1 = k % 6 ? 51 : 47;
      dial.append(s('line', { x1: CX + 54 * Math.cos(a), y1: CY + 54 * Math.sin(a), x2: CX + r1 * Math.cos(a), y2: CY + r1 * Math.sin(a), class: 'dial-tick' }));
    }
    for (let d = 0; d < 10; d++) {
      const a = (d * 36 - 90) * Math.PI / 180;
      const g = s('g', { class: 'dial-n', 'data-digit': d, transform: `translate(${CX + 37 * Math.cos(a)} ${CY + 37 * Math.sin(a)})` },
        s('circle', { r: 9.5 }), s('text', { y: 4.4 }, String(d)));
      g.addEventListener('click', () => ctx.setPick?.({ barrier: d }));
      nums.push(g); dial.append(g);
    }
    dial.append(s('circle', { cx: CX, cy: CY, r: 17, class: 'dial-knob' }), s('path', { d: `M${CX - 3} ${CY - 15} L${CX + 3} ${CY - 15} L${CX + 2} ${CY - 4} L${CX - 2} ${CY - 4} Z`, class: 'dial-grip' }));
    const bolts = [];
    for (let k = 0; k < 12; k++) { const a = k * 30 * Math.PI / 180; bolts.push(s('circle', { cx: CX + 84 * Math.cos(a), cy: CY + 84 * Math.sin(a), r: 4, class: 'bolt' })); }
    const door = s('g', { class: 'door' },
      s('circle', { cx: CX, cy: CY, r: 94, class: 'door-ring' }), s('circle', { cx: CX, cy: CY, r: 76, class: 'door-face' }), ...bolts, dial,
      s('path', { d: `M${CX + 94} ${CY - 22} L${CX + 108} ${CY - 22} L${CX + 108} ${CY + 22} L${CX + 94} ${CY + 22} Z`, class: 'hinge' }));
    const loot = s('g', { class: 'loot', html: `
      <path d="M112 156 L188 156 L182 142 L118 142 Z M120 142 L180 142 L174 128 L126 128 Z M130 128 L170 128 L164 114 L136 114 Z" class="bar"/>
      <path d="M118 142 L182 142 M126 128 L174 128 M136 114 L164 114" class="bar-line"/>
      <circle cx="104" cy="152" r="7" class="gold-coin"/><circle cx="196" cy="150" r="8" class="gold-coin"/><circle cx="186" cy="158" r="6" class="gold-coin"/>
      <path d="M196 70 l3 8 l8 3 l-8 3 l-3 8 l-3 -8 l-8 -3 l8 -3 z" class="sparkle"/>` });
    const empty = s('g', { class: 'empty-vault', html: '<path d="M88 160 Q150 150 212 160" class="dust"/><text x="150" y="140" class="empty-txt">empty</text>' });
    const vaultDigit = s('text', { x: CX, y: 100, class: 'vault-digit' }, '');
    const svg = s('svg', { viewBox: '0 0 300 240', class: 'safe-svg', 'aria-hidden': 'true' },
      s('rect', { x: 46, y: 16, width: 208, height: 208, rx: 18, class: 'wall' }),
      s('circle', { cx: CX, cy: CY, r: 90, class: 'inside' }), s('path', { d: 'M70 160 L230 160', class: 'shelf' }), loot, empty, vaultDigit,
      door,
      s('path', { d: `M${CX - 8} 14 L${CX + 8} 14 L${CX} 28 Z`, class: 'safe-pointer' }));
    const wrap = h('div', { class: 'safe' }, svg);
    stage.append(wrap);
    let rot = 0, raf = 0, clicks = 0, lastNotch = 0;
    const apply = () => {
      dial.setAttribute('transform', `rotate(${rot} ${CX} ${CY})`);
      nums.forEach((n) => n.querySelector('text').setAttribute('transform', `rotate(${-rot})`));
      const notch = Math.floor(rot / 36);
      if (notch !== lastNotch) { lastNotch = notch; sfx('tick'); }
    };
    apply();
    const quiet = () => { cancelAnimationFrame(raf); raf = 0; clearInterval(clicks); clicks = 0; };
    // After each result the door swings shut and the dial turns back to 0, ready for the next round.
    let back = 0, round = 0;
    const goBack = () => {
      wrap.classList.remove('open');
      sfx('creak');
      back = setTimeout(async () => {
        nums.forEach((n) => n.classList.remove('landed'));
        wrap.classList.remove('won', 'lost'); vaultDigit.textContent = '';
        const from = rot, to = rot - (((rot % 360) + 360) % 360), mine = round;
        await tween(dur(600), (t) => { if (mine === round) { rot = from + (to - from) * t; apply(); } }); // a new round takes over the dial
      }, dur(450));
    };
    return {
      pick(p) {
        nums.forEach((n, d) => {
          const mine = d === p.barrier;
          n.classList.toggle('picked', mine);
          n.classList.toggle('winning', p.type === 'DIGITMATCH' ? mine : !mine);
        });
      },
      wait() {
        clearTimeout(back); round++;
        quiet();
        wrap.classList.remove('open', 'won', 'lost');
        vaultDigit.textContent = '';
        nums.forEach((n) => n.classList.remove('landed'));
        wrap.classList.add('ready');
        // Safe-cracker's turn: the dial sweeps one way, then the other, listening for the click, while Deriv settles.
        const t0 = performance.now(), base = rot;
        const step = (now) => { const t = (now - t0) / 1000; rot = base + Math.sin(t * 1.6) * 150 + t * 40; apply(); raf = requestAnimationFrame(step); };
        raf = requestAnimationFrame(step);
      },
      async land(r) {
        quiet(); wrap.classList.remove('ready');
        const from = rot, to = dialTurn(from, r.exitDigit, 1);
        await tween(dur(1100), (t) => { rot = from + (to - from) * t; apply(); }, (t) => 1 - (1 - t) ** 3);
        rot = to; apply();
        sfx('clunk');
        nums[r.exitDigit].classList.add('landed');
        vaultDigit.textContent = String(r.exitDigit);
        await sleep(dur(450));
        sfx('creak');
        wrap.classList.add('open', r.status);
        await sleep(dur(650));
        clearTimeout(back); back = setTimeout(goBack, dur(2600));
      },
      stop() { quiet(); clearTimeout(back); wrap.classList.remove('ready'); },
    };
  },
};

// Reggae Rollers, a bowling lane → DIGITOVER / DIGITUNDER, 5 ticks. Five balls, one per real tick of the contract: each
// knocks down as many of the ten pins as that tick's last digit. Only the fifth (Deriv's exit tick) decides.
// (The id stays 'reels' so saved picks and links keep working.)
import { h, s, sleep, dur, tween } from '../fx.js';
import { clampBarrier, winDigits, contractLabel } from '../odds.js';
import { seg, digitRow } from './controls.js';
import { sfx } from '../sound.js';
import { useLooks } from './looks.js';

// Ten pins, back row first (4-3-2-1), on a lane drawn in perspective.
const PINS = [[124, 44], [142, 44], [160, 44], [178, 44], [133, 56], [151, 56], [169, 56], [142, 68], [160, 68], [151, 80]];
const PIN = 'M0 0 Q-5.4 -1.6 -4.6 -8 Q-3.6 -12.6 -2.2 -14.6 Q-3.8 -18.6 0 -22 Q3.8 -18.6 2.2 -14.6 Q3.6 -12.6 4.6 -8 Q5.4 -1.6 0 0 Z';

// Which pins a roll of n knocks down: front pins first, with a little scatter, exactly n of them.
export function knock(n, rand = Math.random) {
  return PINS.map((p, i) => ({ i, k: p[1] + rand() * 26 })).sort((a, b) => b.k - a.k).slice(0, n).map((x) => x.i);
}

export default {
  id: 'reels', name: 'Reggae Rollers', kind: 'Digit Over / Under', ticks: 5, chance: '10–90%', short: 'Five bowls, one per real tick; pins down = the digit, the fifth decides', tone: 'rose', verb: 'Bowl',
  market: '1HZ75V',
  initial: () => ({ type: 'DIGITUNDER', barrier: 5 }),
  spec: (p) => ({ contract_type: p.type, barrier: p.barrier, duration: 5 }),
  label: (p) => `${contractLabel(p.type, p.barrier)} after 5 ticks`,
  controls(p, set) {
    return [
      seg([{ value: 'DIGITOVER', label: 'Over' }, { value: 'DIGITUNDER', label: 'Under' }], p.type, (type) => set({ type, barrier: clampBarrier(type, p.barrier) }), 'Over or under'),
      digitRow(p.type, p.barrier, (barrier) => set({ ...p, barrier }), { label: 'Barrier' }),
    ];
  },
  mount(stage) {
    useLooks();
    const pins = PINS.map(([x, y], i) => s('g', { class: 'pin', 'data-i': i, transform: `translate(${x} ${y}) scale(1.2)`, html: `<path d="${PIN}" class="pin-body"/><path d="M-2.9 -13 L2.9 -13 L3.2 -11.2 L-3.2 -11.2 Z M-3.1 -16.2 L3.1 -16.2 L2.7 -14.6 L-2.7 -14.6 Z" class="pin-stripe"/>` }));
    const ball = s('g', { class: 'bball', html: '<circle r="13" class="bball-skin"/><circle cx="-4" cy="-4" r="1.6" class="bball-hole"/><circle cx="1" cy="-5.5" r="1.6" class="bball-hole"/><circle cx="-1.5" cy="-1" r="1.8" class="bball-hole"/><ellipse cx="-4" cy="-6" rx="4" ry="2.4" class="bball-shine"/>' });
    const boards = [];
    for (let k = 1; k < 8; k++) { const t = k / 8; boards.push(`M${112 + 76 * t} 30 L${40 + 220 * t} 238`); }
    const svg = s('svg', { viewBox: '0 0 300 240', class: 'lane-svg', 'aria-hidden': 'true' },
      s('path', { d: 'M108 26 L192 26 L262 240 L38 240 Z', class: 'lane-wood' }),
      s('path', { d: boards.join(' '), class: 'lane-boards' }),
      s('path', { d: 'M108 26 L38 240 M192 26 L262 240', class: 'gutter' }),
      s('path', { d: 'M126 150 L131 140 L136 150 M146 150 L151 140 L156 150 M166 150 L171 140 L176 150', class: 'arrows' }),
      s('path', { d: 'M108 96 L192 96', class: 'pin-deck' }),
      ...pins, ball);
    const frames = [];
    const card = h('div', { class: 'frames' });
    for (let i = 0; i < 5; i++) {
      const f = h('div', { class: `frame${i === 4 ? ' decider' : ''}`, 'data-frame': i }, h('small', {}, i === 4 ? 'exit' : `tick ${i + 1}`), h('b', {}, '–'));
      frames.push(f); card.append(f);
    }
    const wrap = h('div', { class: 'alley' }, svg, card);
    stage.append(wrap);
    const ballAt = (x, y, r) => ball.setAttribute('transform', `translate(${x} ${y}) scale(${r / 13}) rotate(${y * 4})`);
    const standAll = () => pins.forEach((p) => { p.classList.remove('down'); p.style.removeProperty('--tip'); });
    const home = () => ballAt(150, 222, 13);
    home();
    let raf = 0, idle = 0;
    const quiet = () => { cancelAnimationFrame(raf); raf = 0; clearInterval(idle); idle = 0; wrap.classList.remove('ready'); };
    const clearCard = () => frames.forEach((f) => { f.classList.remove('hit', 'miss', 'done'); f.querySelector('b').textContent = '–'; });
    // After each result the pins stand back up and the ball returns, ready for the next round.
    let back = 0;
    const goBack = () => { wrap.classList.add('resetting'); back = setTimeout(() => { standAll(); home(); clearCard(); wrap.classList.remove('won', 'lost', 'resetting'); }, dur(280)); };
    return {
      pick(p) { wrap.dataset.wins = winDigits(p.type, p.barrier).join(''); },
      wait() {
        clearTimeout(back); wrap.classList.remove('resetting');
        quiet(); standAll(); home();
        wrap.classList.remove('won', 'lost'); wrap.classList.add('ready');
        clearCard();
        sfx('rattle'); idle = setInterval(() => sfx('tick'), 500);
        const t0 = performance.now();
        const step = (now) => { const t = (now - t0) / 1000; ballAt(150 + Math.sin(t * 2.4) * 26, 222, 13); raf = requestAnimationFrame(step); };
        raf = requestAnimationFrame(step);
      },
      async land(r) {
        quiet();
        // The contract's last five ticks, one per bowl; the last is always Deriv's exit tick.
        const digits = r.ticks.map((t) => t.digit).slice(-5);
        while (digits.length < 5) digits.unshift(null);
        digits[4] = r.exitDigit;
        const wins = new Set(wrap.dataset.wins.split('').map(Number));
        for (let i = 0; i < 5; i++) {
          const d = digits[i], f = frames[i];
          if (d === null) { f.classList.add('done'); continue; }
          standAll();
          const last = i === 4, aim = 150 + (Math.random() - 0.5) * 20, x0 = 150 + (Math.random() - 0.5) * 50;
          sfx('reelspin');
          await tween(dur(last ? 620 : 300), (t) => ballAt(x0 + (aim - x0) * t, 222 - 150 * t, 13 - 7.5 * t), (t) => t * (2 - t * 0.6) / 1.4);
          const down = knock(d);
          down.forEach((k) => { pins[k].style.setProperty('--tip', `${(Math.random() < 0.5 ? -1 : 1) * (60 + Math.random() * 30)}deg`); pins[k].classList.add('down'); });
          sfx(d ? 'crack' : 'clunk');
          home();
          f.querySelector('b').textContent = String(d);
          f.classList.add('done', wins.has(d) ? 'hit' : 'miss');
          await sleep(dur(last ? 380 : 170));
        }
        wrap.classList.add(r.status);
        clearTimeout(back); back = setTimeout(goBack, dur(2600));
      },
      stop() { quiet(); clearTimeout(back); wrap.classList.remove('resetting'); home(); },
    };
  },
};

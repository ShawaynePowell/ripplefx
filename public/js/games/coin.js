// Island Kick, a penalty shootout → DIGITEVEN / DIGITODD, 1 tick. The goal is split: Even on the left, Odd on the right.
// Once Deriv settles, the striker shoots into the half of the exit digit, with that digit on the ball, and the
// keeper dives the other way. (The id stays 'coin' so saved picks and links keep working.)
import { h, s, tween, dur, sleep } from '../fx.js';
import { contractLabel } from '../odds.js';
import { seg } from './controls.js';
import { sfx } from '../sound.js';

const SPOT = [150, 196];
// Where the ball hits the net for a digit: evens spread across the left half, odds across the right.
export function shotTarget(digit, rand = Math.random) {
  const even = digit % 2 === 0;
  const x = even ? 62 + rand() * 66 : 172 + rand() * 66;
  const y = 48 + rand() * 62;
  return { x, y, side: even ? 'even' : 'odd' };
}

const keeper = () => `
  <g class="kp-legs"><rect x="-8" y="-24" width="6" height="24" rx="3"/><rect x="2" y="-24" width="6" height="24" rx="3"/></g>
  <path d="M-10 -24 L10 -24 L11 -50 Q0 -54 -11 -50 Z" class="kp-shirt"/>
  <g class="kp-arms"><path d="M-10 -47 L-25 -60 M10 -47 L25 -60" class="kp-arm"/><circle cx="-26" cy="-62" r="4.5" class="kp-glove"/><circle cx="26" cy="-62" r="4.5" class="kp-glove"/></g>
  <circle cx="0" cy="-59" r="7" class="kp-head"/><path d="M-7 -61 Q0 -70 7 -61 Q0 -64 -7 -61 Z" class="kp-hair"/>`;
const striker = () => `
  <g class="st-leg st-kick"><rect x="1" y="-26" width="7" height="26" rx="3.5" class="st-sock"/></g>
  <rect x="-8" y="-26" width="7" height="26" rx="3.5" class="st-sock"/>
  <path d="M-12 -26 L12 -26 L13 -56 Q0 -60 -13 -56 Z" class="st-shirt"/>
  <text x="0" y="-36" class="st-num">10</text>
  <path d="M-12 -52 L-19 -32 M12 -52 L19 -32" class="st-arm"/>
  <circle cx="0" cy="-65" r="8" class="st-head"/><path d="M-8 -66 Q0 -76 8 -66 L8 -62 Q0 -66 -8 -62 Z" class="st-hair"/>`;

export default {
  id: 'coin', name: 'Island Kick', kind: 'Digit Even / Odd', ticks: 1, chance: '50%', short: 'A penalty into the Even or Odd half of the goal', tone: 'plum', verb: 'Shoot',
  market: '1HZ50V',
  initial: () => ({ type: 'DIGITEVEN' }),
  spec: (p) => ({ contract_type: p.type, barrier: null, duration: 1 }),
  label: (p) => contractLabel(p.type),
  controls(p, set) {
    return [
      seg([{ value: 'DIGITEVEN', label: 'Even' }, { value: 'DIGITODD', label: 'Odd' }], p.type, (type) => set({ type }), 'Even or odd'),
      h('p', { class: 'pick-note' }, 'Even: 0 2 4 6 8 (left of the goal). Odd: 1 3 5 7 9 (right).'),
    ];
  },
  mount(stage) {
    const net = [];
    for (let x = 44; x <= 256; x += 12) net.push(`M${x} 32 L${x + (x - 150) * 0.06} 126`);
    for (let y = 40; y <= 124; y += 12) net.push(`M42 ${y} L258 ${y}`);
    const halfEven = s('rect', { x: 42, y: 32, width: 108, height: 96, class: 'half even' });
    const halfOdd = s('rect', { x: 150, y: 32, width: 108, height: 96, class: 'half odd' });
    const kp = s('g', { class: 'keeper', html: keeper() });
    const st = s('g', { class: 'striker', html: striker() });
    const ballDigit = s('text', { x: 0, y: 3.4, class: 'ball-num' }, '');
    const ball = s('g', { class: 'ball' }, s('circle', { r: 9, class: 'ball-skin' }), s('path', { d: 'M0 -4 L3.8 -1.2 L2.4 3.2 L-2.4 3.2 L-3.8 -1.2 Z', class: 'ball-patch' }), ballDigit);
    const ripple = s('circle', { r: 0, class: 'ripple' });
    const svg = s('svg', { viewBox: '0 0 300 228', class: 'pitch-svg', 'aria-hidden': 'true' },
      s('path', { d: 'M0 128 L300 128 L300 228 L0 228 Z', class: 'turf' }),
      s('path', { d: 'M20 128 L280 128 L300 170 L0 170 Z', class: 'box' }),
      s('ellipse', { cx: SPOT[0], cy: SPOT[1] + 3, rx: 4, ry: 1.6, class: 'spot' }),
      halfEven, halfOdd,
      s('path', { d: net.join(' '), class: 'net' }),
      s('text', { x: 96, y: 26, class: 'half-label even' }, 'EVEN 0 2 4 6 8'),
      s('text', { x: 204, y: 26, class: 'half-label odd' }, 'ODD 1 3 5 7 9'),
      s('path', { d: 'M40 128 L40 30 L260 30 L260 128', class: 'posts' }),
      ripple, kp, st, ball);
    const wrap = h('div', { class: 'pitch' }, svg);
    stage.append(wrap);
    const kpAt = (x, y, rot) => kp.setAttribute('transform', `translate(${x} ${y}) rotate(${rot})`);
    const stAt = (x, y) => st.setAttribute('transform', `translate(${x} ${y})`);
    const ballAt = (x, y, r) => ball.setAttribute('transform', `translate(${x} ${y}) scale(${r / 9})`);
    const reset = () => { kpAt(150, 127, 0); stAt(118, 226); ballAt(SPOT[0], SPOT[1], 9); ripple.setAttribute('r', 0); ballDigit.textContent = ''; [halfEven, halfOdd].forEach((el) => el.classList.remove('scored')); };
    reset();
    let raf = 0, steps = 0;
    const quiet = () => { cancelAnimationFrame(raf); raf = 0; clearInterval(steps); steps = 0; };
    // After each result everyone walks back to their spot (a quick fade), ready for the next kick.
    let back = 0;
    const goBack = () => { wrap.classList.add('resetting'); back = setTimeout(() => { reset(); wrap.classList.remove('won', 'lost', 'resetting'); }, dur(280)); };
    return {
      pick(p) { wrap.dataset.side = p.type === 'DIGITEVEN' ? 'even' : 'odd'; },
      wait() {
        clearTimeout(back); wrap.classList.remove('resetting');
        quiet(); reset();
        wrap.classList.remove('won', 'lost'); wrap.classList.add('ready');
        sfx('whoosh'); steps = setInterval(() => sfx('tick'), 420);
        // Keeper shuffles on the line and the striker rocks on their heels while Deriv settles.
        const t0 = performance.now();
        const step = (now) => {
          const t = (now - t0) / 1000;
          kpAt(150 + Math.sin(t * 3.2) * 16, 127 - Math.abs(Math.sin(t * 6.4)) * 4, Math.sin(t * 3.2) * 4);
          stAt(118 - Math.min(t, 0.6) * 18 + Math.sin(t * 5) * 2, 226);
          raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
      },
      async land(r) {
        quiet(); wrap.classList.remove('ready');
        const tg = shotTarget(r.exitDigit);
        const kx0 = Number(kp.getAttribute('transform').match(/translate\(([-\d.]+)/)[1]);
        const sx0 = Number(st.getAttribute('transform').match(/translate\(([-\d.]+)/)[1]);
        // run-up and strike
        await tween(dur(260), (t) => stAt(sx0 + (136 - sx0) * t, 226 - 6 * t), (t) => t * t);
        st.classList.add('kicked'); sfx('thump');
        ballDigit.textContent = String(r.exitDigit);
        const dive = tg.side === 'even' ? 1 : -1; // keeper goes the wrong way
        const cx = (SPOT[0] + tg.x) / 2, cy = Math.min(tg.y, SPOT[1]) - 50;
        await tween(dur(620), (t) => {
          const u = 1 - t;
          ballAt(u * u * SPOT[0] + 2 * u * t * cx + t * t * tg.x, u * u * SPOT[1] + 2 * u * t * cy + t * t * tg.y, 9 - 2 * t);
          const k = Math.max(0, (t - 0.15) / 0.85);
          kpAt(kx0 + (150 + dive * 62 - kx0) * k, 127 - 22 * Math.sin(Math.PI * Math.min(1, k)) * 0.8, dive * 78 * k);
        }, (t) => t);
        sfx('whoosh');
        ripple.setAttribute('cx', tg.x); ripple.setAttribute('cy', tg.y);
        ripple.classList.remove('go'); void ripple.getBoundingClientRect(); ripple.classList.add('go');
        (tg.side === 'even' ? halfEven : halfOdd).classList.add('scored');
        wrap.classList.add(r.status);
        await sleep(dur(450));
        st.classList.remove('kicked');
        clearTimeout(back); back = setTimeout(goBack, dur(2600));
      },
      stop() { quiet(); clearTimeout(back); wrap.classList.remove('ready', 'resetting'); },
    };
  },
};

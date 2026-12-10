// Aurelia's golden drop → DIGITMATCH / DIGITDIFF, 1 tick. A golden ball bounces down a peg board into the pocket
// of Deriv's exit digit. The bounce path is drawn only after Deriv settles: its last pocket is that digit.
// (The id stays 'eggs' so saved picks and links keep working.)
import { h, s, sleep, dur, tween } from '../fx.js';
import { contractLabel } from '../odds.js';
import { seg, digitRow } from './controls.js';
import { sfx } from '../sound.js';
import { useLooks } from './looks.js';

const W = 220, H = 214, ROWS = 9, GAP = 11, ROW0 = 34, ROWH = 19, BALL_Y0 = 12;
const rowY = (k) => ROW0 + k * ROWH;

// Nine rows of pegs: the ball meets one peg per row and goes half a pocket left or right, so after nine
// bounces from the centre it sits over pocket d when it went right d times (d rights, 9 - d lefts, shuffled).
export function dropPath(digit, rand = Math.random) {
  const moves = [...Array(digit).fill(1), ...Array(ROWS - digit).fill(-1)];
  for (let i = moves.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [moves[i], moves[j]] = [moves[j], moves[i]]; }
  const xs = [W / 2];
  for (const m of moves) xs.push(xs.at(-1) + m * GAP);
  return xs; // xs[k] is the peg hit on row k; xs[9] is the centre of the pocket
}

export default {
  id: 'eggs', name: 'Aurelia', kind: 'Digit Matches / Differs', ticks: 1, chance: '10% or 90%', short: 'A golden ball bounces down the pegs into the last digit', tone: 'mint', verb: 'Drop',
  market: '1HZ25V',
  initial: () => ({ type: 'DIGITDIFF', barrier: 3 }),
  spec: (p) => ({ contract_type: p.type, barrier: p.barrier, duration: 1 }),
  label: (p) => contractLabel(p.type, p.barrier),
  controls(p, set) {
    return [
      seg([{ value: 'DIGITMATCH', label: 'Matches' }, { value: 'DIGITDIFF', label: 'Differs' }], p.type, (type) => set({ ...p, type }), 'Matches or differs'),
      digitRow(p.type, p.barrier, (barrier) => set({ ...p, barrier }), { label: 'Your pocket' }),
    ];
  },
  mount(stage, ctx) {
    useLooks();
    const pegs = s('g', { class: 'pegs' });
    for (let k = 0; k < ROWS; k++) {
      for (let j = k % 2; j <= 20; j += 2) {
        const x = j * GAP;
        if (x < 6 || x > W - 6) continue;
        pegs.append(s('circle', { cx: x, cy: rowY(k), r: 2.6, class: 'peg', 'data-k': k, 'data-x': x }));
      }
    }
    const walls = s('g', { class: 'walls' });
    for (let d = 0; d <= 10; d++) walls.append(s('rect', { x: d * 22 - 1.2, y: H - 19, width: 2.4, height: 19, rx: 1.2 }));
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'board-svg', 'aria-hidden': 'true' },
      s('path', { d: `M${W / 2 - 16} 0 L${W / 2 - 9} 18 L${W / 2 + 9} 18 L${W / 2 + 16} 0 Z`, class: 'chute' }), pegs, walls);
    const ball = h('i', { class: 'drop-ball' });
    const pockets = [];
    const row = h('div', { class: 'pockets' });
    for (let d = 0; d < 10; d++) {
      const b = h('button', { type: 'button', class: 'pocket', 'data-digit': d, 'aria-label': `Pocket ${d}`, onclick: () => ctx.setPick?.({ barrier: d }) }, String(d));
      pockets.push(b); row.append(b);
    }
    const board = h('div', { class: 'board' }, h('div', { class: 'board-in' }, svg, ball), row);
    stage.append(board);
    const put = (x, y) => { ball.style.left = `${(x / W) * 100}%`; ball.style.top = `${(y / H) * 100}%`; };
    put(W / 2, BALL_Y0);
    let shake = 0;
    const calm = () => { clearInterval(shake); shake = 0; ball.classList.remove('ready'); };
    const flash = (k, x) => {
      const p = pegs.querySelector(`[data-k="${k}"][data-x="${x}"]`);
      if (p) { p.classList.remove('hit'); void p.getBoundingClientRect(); p.classList.add('hit'); }
    };
    return {
      pick(p) {
        pockets.forEach((b, d) => {
          const mine = d === p.barrier;
          b.classList.toggle('picked', mine);
          b.classList.toggle('winning', p.type === 'DIGITMATCH' ? mine : !mine);
        });
      },
      wait() {
        board.classList.remove('done');
        pockets.forEach((b) => b.classList.remove('landed', 'won', 'lost'));
        ball.classList.remove('won', 'lost', 'in');
        calm(); put(W / 2, BALL_Y0); ball.classList.add('ready'); sfx('rattle'); shake = setInterval(() => sfx('tick'), 300);
      },
      async land(r) {
        calm();
        const xs = dropPath(r.exitDigit);
        const hop = dur(105);
        // into the chute and onto the first peg
        await tween(dur(170), (t) => put(W / 2, BALL_Y0 + (rowY(0) - 5 - BALL_Y0) * t * t), (t) => t);
        for (let k = 0; k < ROWS; k++) {
          flash(k, xs[k]); sfx('clack');
          const x0 = xs[k], x1 = xs[k + 1], y0 = rowY(k) - 5;
          const y1 = k + 1 < ROWS ? rowY(k + 1) - 5 : H - 9;
          const ms = k + 1 < ROWS ? hop : dur(200);
          await tween(ms, (t) => put(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t * t - 6 * Math.sin(Math.PI * t) * (1 - t)), (t) => t);
        }
        sfx('thump');
        const pocket = pockets[r.exitDigit];
        ball.classList.add('in', r.status);
        pocket.classList.add('landed', r.status);
        board.classList.add('done');
        await sleep(dur(600));
      },
      stop() { calm(); put(W / 2, BALL_Y0); },
    };
  },
};

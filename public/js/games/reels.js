// Five Reels → DIGITOVER / DIGITUNDER, 5 ticks. Reel n stops on the last digit of the contract's real tick n;
// only the fifth (Deriv's exit tick) decides the round.
import { h, sleep, dur, tween, easeOutBack } from '../fx.js';
import { clampBarrier, winDigits, contractLabel } from '../odds.js';
import { seg, digitRow } from './controls.js';
import { sfx } from '../sound.js';

const CELL = 64; // px per symbol on a reel strip

export default {
  id: 'reels', name: 'Cascade', kind: 'Digit Over / Under', ticks: 5, chance: '10–90%', short: 'Five reels, one per real tick; the fifth decides', tone: 'rose', verb: 'Pull',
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
    const reels = [];
    const box = h('div', { class: 'reels' });
    for (let i = 0; i < 5; i++) {
      const strip = h('div', { class: 'strip' });
      for (let k = 0; k < 30; k++) strip.append(h('span', {}, String(k % 10)));
      const reel = h('div', { class: `reel${i === 4 ? ' decider' : ''}`, 'data-reel': i }, strip, h('i', { class: 'tickno' }, i === 4 ? 'exit tick' : `tick ${i + 1}`));
      reels.push({ reel, strip, pos: 0, spinning: false });
      box.append(reel);
    }
    const line = h('div', { class: 'payline' });
    const wrap = h('div', { class: 'reels-wrap' }, box, line);
    stage.append(wrap);
    const setPos = (r) => { r.strip.style.transform = `translateY(${CELL - (r.pos % (CELL * 10)) - CELL * 10}px)`; }; // digit (pos/CELL) sits in the middle (payline) row
    reels.forEach((r) => { r.pos = CELL * 10; setPos(r); });
    let raf = 0, hum = 0;
    const quiet = () => { clearInterval(hum); hum = 0; };
    return {
      pick(p) { wrap.dataset.wins = winDigits(p.type, p.barrier).join(''); },
      wait() {
        wrap.classList.remove('won', 'lost'); wrap.classList.add('spinning');
        quiet(); sfx('reelspin'); hum = setInterval(() => sfx('reelspin'), 420);
        reels.forEach((r) => { r.spinning = true; r.reel.classList.remove('stopped', 'hit', 'miss'); });
        let last = performance.now();
        const step = (now) => {
          const dt = now - last; last = now;
          let any = false;
          reels.forEach((r, i) => { if (r.spinning) { any = true; r.pos += (1.1 + i * 0.08) * dt; setPos(r); } });
          if (any) raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
      },
      async land(r) {
        // The contract's last five ticks, one per reel; the last one is always Deriv's exit tick.
        let digits = r.ticks.map((t) => t.digit).slice(-5);
        while (digits.length < 5) digits.unshift(null);
        digits[4] = r.exitDigit;
        const wins = new Set(wrap.dataset.wins.split('').map(Number));
        for (let i = 0; i < 5; i++) {
          const reel = reels[i];
          reel.spinning = false;
          const d = digits[i];
          const from = reel.pos;
          // land so digit d sits in the payline row
          const base = Math.ceil(from / (CELL * 10)) * CELL * 10 + CELL * 10;
          const to = base + d * CELL; // setPos puts digit d in the payline row
          if (d === null) { reel.reel.classList.add('stopped'); reel.strip.style.opacity = '.35'; continue; }
          reel.strip.style.opacity = '';
          await tween(dur(i === 4 ? 900 : 420), (t) => { reel.pos = from + (to - from) * t; setPos(reel); }, easeOutBack);
          reel.pos = to; setPos(reel);
          sfx('clunk', i);
          if (i === 4) quiet();
          reel.reel.classList.add('stopped', wins.has(d) ? 'hit' : 'miss');
          if (i < 4) await sleep(dur(90));
        }
        cancelAnimationFrame(raf); quiet(); wrap.classList.remove('spinning');
        wrap.classList.add(r.status);
      },
      stop() { cancelAnimationFrame(raf); quiet(); wrap.classList.remove('spinning'); reels.forEach((r) => { r.spinning = false; }); },
    };
  },
};

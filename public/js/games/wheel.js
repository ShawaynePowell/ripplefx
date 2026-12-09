// Over/Under Wheel → DIGITOVER / DIGITUNDER, 1 tick. The wheel stops on Deriv's exit digit.
import { h, s, tween, dur, sleep, easeOutCubic } from '../fx.js';
import { clampBarrier, winDigits, contractLabel } from '../odds.js';
import { seg, digitRow } from './controls.js';
import { dealer } from './dealer.js';
import { sfx } from '../sound.js';
import { useLooks } from './looks.js';

const R = 96;
function seg10(i, r) {
  const a0 = (i * 36 - 108) * Math.PI / 180, a1 = (i * 36 - 72) * Math.PI / 180;
  return `M0 0 L${r * Math.cos(a0)} ${r * Math.sin(a0)} A${r} ${r} 0 0 1 ${r * Math.cos(a1)} ${r * Math.sin(a1)} Z`;
}

export default {
  id: 'wheel', name: 'Riptide', kind: 'Digit Over / Under', ticks: 1, chance: '10–90%', marathon: true, short: 'A croupier spins the wheel to the last digit', tone: 'marigold', verb: 'Spin',
  market: '1HZ100V',
  initial: () => ({ type: 'DIGITOVER', barrier: 5 }),
  spec: (p) => ({ contract_type: p.type, barrier: p.barrier, duration: 1 }),
  label: (p) => contractLabel(p.type, p.barrier),
  // For the 24-hour run's random mode: all 18 picks (Over 0–8, Under 1–9), each equally likely.
  allPicks: () => [...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((b) => ({ type: 'DIGITOVER', barrier: b })), ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((b) => ({ type: 'DIGITUNDER', barrier: b }))],
  randomPick() {
    const all = this.allPicks(), u = new Uint32Array(1);
    crypto.getRandomValues(u);
    return all[u[0] % all.length];
  },
  controls(p, set) {
    return [
      seg([{ value: 'DIGITOVER', label: 'Over' }, { value: 'DIGITUNDER', label: 'Under' }], p.type, (type) => set({ type, barrier: clampBarrier(type, p.barrier) }), 'Over or under'),
      digitRow(p.type, p.barrier, (barrier) => set({ ...p, barrier }), { label: 'Barrier' }),
    ];
  },
  mount(stage) {
    useLooks();
    const g = s('g');
    const segs = [], labels = [];
    for (let i = 0; i < 10; i++) {
      const path = s('path', { d: seg10(i, R), class: `wseg ${i % 2 ? 'a' : 'b'}` });
      const am = (i * 36 - 90) * Math.PI / 180, x = R * 0.74 * Math.cos(am), y = R * 0.74 * Math.sin(am);
      const t = s('text', { x, y: y + 6, class: 'wnum', transform: `rotate(${i * 36} ${x} ${y})` }, String(i));
      segs.push(path); labels.push(t); g.append(path, t);
    }
    g.append(s('circle', { r: R, class: 'wrim' }));
    for (let i = 0; i < 10; i++) {
      const am = (i * 36 - 108) * Math.PI / 180;
      g.append(s('circle', { cx: (R - 1) * Math.cos(am), cy: (R - 1) * Math.sin(am), r: 3, class: 'wpeg' }));
    }
    const bulbs = s('g', { class: 'bulbs' });
    for (let i = 0; i < 24; i++) {
      const a = (i * 15 - 90) * Math.PI / 180;
      const b = s('circle', { cx: 104 * Math.cos(a), cy: 104 * Math.sin(a), r: 2.8, class: 'bulb' });
      b.style.setProperty('--i', i);
      bulbs.append(b);
    }
    const svg = s('svg', { viewBox: '-112 -112 224 224', class: 'wheel', 'aria-hidden': 'true' },
      s('circle', { r: 108, class: 'wframe' }), s('circle', { r: 99, class: 'wframe-in' }), g,
      s('circle', { r: 96, class: 'wgloss' }), bulbs);
    const hubDigit = h('b', {}, '–');
    const hubNote = h('small', {}, 'exit digit');
    const wrap = h('div', { class: 'wheel-wrap' }, h('div', { class: 'pointer' }), svg, h('div', { class: 'hub' }, hubDigit, hubNote));
    const host = dealer();
    stage.append(h('div', { class: 'wheel-row' }, host.el, wrap));

    let rot = 0, spinning = false, raf = 0;
    let peg = 0, crawl = false;
    const apply = () => {
      g.setAttribute('transform', `rotate(${rot})`);
      const p = Math.floor((rot - 18) / 36); // pegs sit on segment edges, 18° either side of a digit
      if (p !== peg) { peg = p; sfx(crawl ? 'clack' : 'tick'); }
    };
    return {
      pick(p) {
        const wins = new Set(winDigits(p.type, p.barrier));
        segs.forEach((el, i) => el.classList.toggle('lit', wins.has(i)));
        labels.forEach((el, i) => el.classList.toggle('lit', wins.has(i)));
      },
      wait() {
        host.spin(); sfx('whoosh'); wrap.classList.add('spinning');
        spinning = true; hubDigit.textContent = '…'; wrap.classList.remove('won', 'lost');
        let last = performance.now(), v = 0;
        const step = (now) => {
          if (!spinning) return;
          v = Math.min(0.75, v + 0.02); // degrees per ms, ramps up
          rot += v * (now - last); last = now; apply();
          raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
      },
      async land(r) {
        spinning = false; cancelAnimationFrame(raf);
        const from = rot;
        const target = -r.exitDigit * 36; // that digit's segment under the pointer
        const extra = ((target - from) % 360 + 360) % 360;
        // Game-show finish on Deriv's settled digit (already known here; nothing changes but the timing):
        // 1) three turns slowing to a stop, centred on the number two before Deriv's digit,
        const to = from + 1080 + extra, stall = to - 72;
        await tween(dur(3400), (t) => { rot = from + (stall - from) * t; apply(); }, easeOutCubic);
        // 2) it hangs there; drumroll, the host leans in,
        crawl = true; wrap.classList.add('suspense'); host.hold(); sfx('drumroll', dur(3000) / 1000);
        await sleep(dur(600));
        // 3) then creeps over two pegs (it nearly stops on each) and comes to rest dead centre: no overshoot.
        // The drag term is zero at both ends (x - stall = 0 and 72), so it starts and stops exactly on a number.
        const drag = 0.85, k = 36 / (2 * Math.PI);
        await tween(dur(2600), (t) => {
          const x = stall + 72 * t;
          rot = x - drag * k * Math.sin((x - stall - 18) / k); apply(); // slowest where x - stall = 18, 54 (the pegs)
        }, (t) => t * t * (3 - 2 * t)); // slow off the mark, slow into the stop
        crawl = false;
        rot = to % 360; peg = Math.floor((rot - 18) / 36); apply();
        sfx('thump'); await sleep(dur(260));
        wrap.classList.remove('spinning', 'suspense');
        hubDigit.textContent = String(r.exitDigit);
        wrap.classList.add(r.status);
        host.react(r.status, dur(2600));
      },
      stop() { spinning = false; crawl = false; cancelAnimationFrame(raf); host.idle(); wrap.classList.remove('spinning', 'suspense'); },
    };
  },
};

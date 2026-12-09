// Over/Under Wheel → DIGITOVER / DIGITUNDER, 1 tick. The wheel stops on Deriv's exit digit.
import { h, s, tween, dur, easeOutQuart } from '../fx.js';
import { clampBarrier, winDigits, contractLabel } from '../odds.js';
import { seg, digitRow } from './controls.js';
import { dealer } from './dealer.js';

const R = 96;
function seg10(i, r) {
  const a0 = (i * 36 - 108) * Math.PI / 180, a1 = (i * 36 - 72) * Math.PI / 180;
  return `M0 0 L${r * Math.cos(a0)} ${r * Math.sin(a0)} A${r} ${r} 0 0 1 ${r * Math.cos(a1)} ${r * Math.sin(a1)} Z`;
}

export default {
  id: 'wheel', name: 'Over/Under Wheel', short: 'Digit over / under, 1 tick', tone: 'marigold', verb: 'Spin',
  market: '1HZ100V',
  initial: () => ({ type: 'DIGITOVER', barrier: 5 }),
  spec: (p) => ({ contract_type: p.type, barrier: p.barrier, duration: 1 }),
  label: (p) => contractLabel(p.type, p.barrier),
  controls(p, set) {
    return [
      seg([{ value: 'DIGITOVER', label: 'Over' }, { value: 'DIGITUNDER', label: 'Under' }], p.type, (type) => set({ type, barrier: clampBarrier(type, p.barrier) }), 'Over or under'),
      digitRow(p.type, p.barrier, (barrier) => set({ ...p, barrier }), { label: 'Barrier' }),
    ];
  },
  mount(stage) {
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
    const svg = s('svg', { viewBox: '-104 -104 208 208', class: 'wheel', 'aria-hidden': 'true' }, g);
    const hubDigit = h('b', {}, '–');
    const hubNote = h('small', {}, 'exit digit');
    const wrap = h('div', { class: 'wheel-wrap' }, h('div', { class: 'pointer' }), svg, h('div', { class: 'hub' }, hubDigit, hubNote));
    const host = dealer();
    stage.append(h('div', { class: 'wheel-row' }, host.el, wrap));

    let rot = 0, spinning = false, raf = 0;
    const apply = () => g.setAttribute('transform', `rotate(${rot})`);
    return {
      pick(p) {
        const wins = new Set(winDigits(p.type, p.barrier));
        segs.forEach((el, i) => el.classList.toggle('lit', wins.has(i)));
        labels.forEach((el, i) => el.classList.toggle('lit', wins.has(i)));
      },
      wait() {
        host.spin();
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
        const to = from + 720 + extra;
        await tween(dur(2200), (t) => { rot = from + (to - from) * t; apply(); }, easeOutQuart);
        rot = to % 360; apply();
        hubDigit.textContent = String(r.exitDigit);
        wrap.classList.add(r.status);
        host.react(r.status, dur(2600));
      },
      stop() { spinning = false; cancelAnimationFrame(raf); host.idle(); },
    };
  },
};

// Coin Toss → DIGITEVEN / DIGITODD, 1 tick. The coin lands on the face of Deriv's exit digit, stamped with it.
import { h, tween, dur, easeOutBack } from '../fx.js';
import { contractLabel } from '../odds.js';
import { seg } from './controls.js';
import { sfx } from '../sound.js';

export default {
  id: 'coin', name: 'Parity', kind: 'Digit Even / Odd', ticks: 1, chance: '50%', short: 'One coin, even on one face and odd on the other', tone: 'plum', verb: 'Toss',
  market: '1HZ50V',
  initial: () => ({ type: 'DIGITEVEN' }),
  spec: (p) => ({ contract_type: p.type, barrier: null, duration: 1 }),
  label: (p) => contractLabel(p.type),
  controls(p, set) {
    return [
      seg([{ value: 'DIGITEVEN', label: 'Even' }, { value: 'DIGITODD', label: 'Odd' }], p.type, (type) => set({ type }), 'Even or odd'),
      h('p', { class: 'pick-note' }, 'Even: 0 2 4 6 8. Odd: 1 3 5 7 9.'),
    ];
  },
  mount(stage) {
    const evenNum = h('b', {}, '0'), oddNum = h('b', {}, '1');
    const coin = h('div', { class: 'coin' },
      h('div', { class: 'face even' }, h('span', {}, 'Even'), evenNum),
      h('div', { class: 'face odd' }, h('span', {}, 'Odd'), oddNum),
      h('div', { class: 'edge' }));
    const shadow = h('div', { class: 'coin-shadow' });
    const wrap = h('div', { class: 'coin-wrap' }, coin, shadow);
    stage.append(wrap);
    let rot = 0, lift = 0, spinning = false, raf = 0;
    const apply = () => {
      coin.style.transform = `translateY(${-lift}px) rotateX(12deg) rotateY(${rot}deg)`;
      shadow.style.transform = `scale(${1 - lift / 260})`;
      shadow.style.opacity = String(0.5 - lift / 400);
    };
    apply();
    return {
      pick(p) { wrap.dataset.side = p.type === 'DIGITEVEN' ? 'even' : 'odd'; },
      wait() {
        spinning = true; wrap.classList.remove('won', 'lost');
        evenNum.textContent = '?'; oddNum.textContent = '?';
        sfx('flip');
        let last = performance.now(), t0 = last, turns = 0;
        const step = (now) => {
          if (!spinning) return;
          rot += 1.1 * (now - last); last = now;
          if (Math.floor(rot / 540) !== turns) { turns = Math.floor(rot / 540); sfx('whoosh'); }
          lift = 70 + Math.sin((now - t0) / 260) * 14;
          apply(); raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
      },
      async land(r) {
        spinning = false; cancelAnimationFrame(raf);
        const even = r.exitDigit % 2 === 0;
        (even ? evenNum : oddNum).textContent = String(r.exitDigit);
        const from = rot, fromLift = lift;
        const face = even ? 0 : 180;
        const to = from + 720 + ((face - from) % 360 + 360) % 360;
        await tween(dur(1300), (t) => { rot = from + (to - from) * Math.min(1, t * 1.05); lift = fromLift * (1 - t); apply(); }, easeOutBack);
        rot = to % 360; lift = 0; apply();
        sfx('coinland');
        wrap.classList.add(r.status);
      },
      stop() { spinning = false; cancelAnimationFrame(raf); lift = 0; apply(); },
    };
  },
};

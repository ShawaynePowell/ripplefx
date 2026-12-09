// The dealer who stands beside the Over/Under Wheel. Pure decoration: they flick the wheel when you spin and
// react only after Deriv's contract has settled (won / lost come from the settled result, never guessed).
import { h } from '../fx.js';

const SKIN = '#B9784F';
const svg = `<svg viewBox="0 0 120 210" class="dealer-svg" aria-hidden="true">
  <ellipse cx="60" cy="204" rx="34" ry="5" class="d-shadow"/>
  <g class="d-fig">
    <g class="d-legs">
      <rect x="45" y="148" width="12" height="50" rx="5"/><rect x="63" y="148" width="12" height="50" rx="5"/>
      <ellipse cx="49" cy="199" rx="10" ry="5" class="d-shoe"/><ellipse cx="71" cy="199" rx="10" ry="5" class="d-shoe"/>
    </g>
    <g class="d-arm d-arm-l"><line x1="40" y1="98" x2="31" y2="138" class="d-sleeve"/><circle cx="30" cy="142" r="6" fill="${SKIN}"/></g>
    <g class="d-torso">
      <rect x="37" y="86" width="46" height="70" rx="16" class="d-shirt"/>
      <path d="M37 102 Q37 86 50 86 L60 120 L70 86 Q83 86 83 102 L83 150 Q83 156 77 156 L43 156 Q37 156 37 150 Z" class="d-vest"/>
      <circle cx="60" cy="130" r="2.4" class="d-btn"/><circle cx="60" cy="142" r="2.4" class="d-btn"/>
      <path d="M60 93 L50 87 L50 99 Z M60 93 L70 87 L70 99 Z" class="d-bow"/><circle cx="60" cy="93" r="2.6" class="d-bow"/>
    </g>
    <g class="d-arm d-arm-r"><line x1="80" y1="98" x2="89" y2="138" class="d-sleeve"/><circle cx="90" cy="142" r="6" fill="${SKIN}"/></g>
    <g class="d-head">
      <rect x="54" y="76" width="12" height="12" rx="3" fill="${SKIN}"/>
      <circle cx="60" cy="60" r="22" fill="${SKIN}"/>
      <path d="M38 58 Q38 36 60 36 Q82 36 82 58 Q76 46 60 46 Q44 46 38 58 Z" class="d-hair"/>
      <path d="M34 52 Q60 40 86 52 L80 58 Q60 50 40 58 Z" class="d-visor"/>
      <g class="d-eyes"><ellipse cx="52" cy="63" rx="2.6" ry="3.4"/><ellipse cx="68" cy="63" rx="2.6" ry="3.4"/></g>
      <circle cx="46" cy="71" r="3.5" class="d-cheek"/><circle cx="74" cy="71" r="3.5" class="d-cheek"/>
      <path d="M53 73 Q60 79 67 73" class="d-mouth m-idle"/>
      <ellipse cx="60" cy="75" rx="3" ry="4" class="d-mouth m-spin"/>
      <path d="M51 71 Q60 84 69 71 Z" class="d-mouth m-won"/>
      <path d="M54 76 Q60 72 66 76" class="d-mouth m-lost"/>
    </g>
    <g class="d-sparks"><path d="M18 40 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3 Z"/><path d="M102 30 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2 Z"/><path d="M106 78 l2 4 4 2 -4 2 -2 4 -2 -4 -4 -2 4 -2 Z"/></g>
  </g>
</svg>`;

const LINES = { spin: 'No more bets.', won: 'It pays!', lost: 'Not this time.' };

export function dealer() {
  const say = h('p', { class: 'd-say', 'aria-hidden': 'true' }, '');
  const el = h('div', { class: 'dealer', 'data-mood': 'idle', html: svg });
  el.prepend(say);
  let timer = 0;
  const mood = (m) => {
    clearTimeout(timer);
    el.dataset.mood = 'idle';
    void el.offsetWidth; // restart the CSS animations on every round
    el.dataset.mood = m;
    say.textContent = LINES[m] || '';
  };
  return {
    el,
    spin: () => mood('spin'),
    react(status, holdMs) { mood(status); timer = setTimeout(() => mood('idle'), holdMs); },
    idle: () => mood('idle'),
  };
}

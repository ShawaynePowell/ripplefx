// The croupier who stands beside the Over/Under Wheel. Decoration only: they flick the wheel when you spin and
// react only after Deriv's contract has settled (won / lost come from the settled result, never guessed).
import { h } from '../fx.js';

// Gradients live in this SVG; ids are prefixed so they never clash with other tables.
const svg = `<svg viewBox="0 0 120 240" class="dealer-svg" aria-hidden="true">
  <defs>
    <radialGradient id="dl-skin" cx="42%" cy="35%" r="70%"><stop offset="0" stop-color="#D39A70"/><stop offset=".65" stop-color="#B77A50"/><stop offset="1" stop-color="#8E5634"/></radialGradient>
    <linearGradient id="dl-skin-arm" x1="0" x2="1"><stop offset="0" stop-color="#C58B60"/><stop offset="1" stop-color="#94593A"/></linearGradient>
    <linearGradient id="dl-vest" x1="0" x2="1"><stop offset="0" stop-color="#0F3A3B"/><stop offset=".45" stop-color="#14393D"/><stop offset=".55" stop-color="#123F40"/><stop offset="1" stop-color="#04100F"/></linearGradient>
    <linearGradient id="dl-shirt" x1="0" x2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".7" stop-color="#F2E8D8"/><stop offset="1" stop-color="#D8C9B4"/></linearGradient>
    <linearGradient id="dl-trouser" x1="0" x2="1"><stop offset="0" stop-color="#0A1C1E"/><stop offset=".5" stop-color="#163234"/><stop offset="1" stop-color="#061213"/></linearGradient>
    <linearGradient id="dl-hair" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3B2416"/><stop offset="1" stop-color="#140A05"/></linearGradient>
    <linearGradient id="dl-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE29A"/><stop offset=".5" stop-color="#F2B84B"/><stop offset="1" stop-color="#A86E05"/></linearGradient>
    <linearGradient id="dl-bow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF8A7E"/><stop offset="1" stop-color="#B23A30"/></linearGradient>
  </defs>
  <ellipse cx="60" cy="234" rx="36" ry="5" class="d-shadow"/>
  <g class="d-fig">
    <!-- legs and shoes -->
    <path d="M42 146 L58 146 L57 226 L45 226 Z" fill="url(#dl-trouser)"/>
    <path d="M62 146 L78 146 L75 226 L63 226 Z" fill="url(#dl-trouser)"/>
    <path d="M60 150 L60 200" stroke="#020708" stroke-width="1" opacity=".6"/>
    <path d="M41 226 Q41 221 47 221 L57 221 L58 230 L38 230 Q36 230 37 228 Z" class="d-shoe"/>
    <path d="M62 221 L73 221 Q79 221 79 226 L83 228 Q84 230 82 230 L62 230 Z" class="d-shoe"/>
    <path d="M44 223 L52 223" class="d-shoe-hi"/><path d="M68 223 L76 223" class="d-shoe-hi"/>

    <!-- left arm (far side): upper arm then forearm, bends at the elbow -->
    <g class="d-arm d-arm-l">
      <path d="M43 86 Q34 88 33 100 L31 122 L41 123 L45 100 Z" fill="url(#dl-shirt)"/>
      <rect x="31" y="104" width="12" height="4" rx="1.5" class="d-garter"/>
      <g class="d-fore d-fore-l">
        <path d="M31 121 L41 122 L40 146 L31 146 Z" fill="url(#dl-shirt)"/>
        <rect x="30" y="143" width="11.5" height="6" rx="2" class="d-cuff"/>
        <path d="M31 149 Q29 158 33 162 Q37 164 40 160 Q42 154 40 149 Z" fill="url(#dl-skin-arm)"/>
      </g>
    </g>

    <!-- torso: shirt, waistcoat, bow tie -->
    <path d="M41 84 Q60 78 79 84 L82 146 L38 146 Z" fill="url(#dl-shirt)"/>
    <path d="M41 84 Q47 82 52 81 L60 112 L68 81 Q73 82 79 84 L82 140 Q82 150 74 150 L46 150 Q38 150 38 140 Z" fill="url(#dl-vest)"/>
    <path d="M52 81 L60 112 L68 81" fill="none" stroke="#F2B84B" stroke-width="1" opacity=".55"/>
    <path d="M60 112 L60 150" stroke="#030A0B" stroke-width="1.2"/>
    <circle cx="61.8" cy="120" r="1.7" fill="url(#dl-gold)"/><circle cx="61.8" cy="130" r="1.7" fill="url(#dl-gold)"/><circle cx="61.8" cy="140" r="1.7" fill="url(#dl-gold)"/>
    <path d="M44 128 L54 127" stroke="#030A0B" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M67 127 L76 128" stroke="#030A0B" stroke-width="1.6" stroke-linecap="round"/>
    <rect x="66" y="96" width="11" height="5" rx="1" fill="url(#dl-gold)"/>
    <path d="M52 81 L57 88 L60 82 L63 88 L68 81 L64 78 L56 78 Z" fill="#FFFFFF" stroke="#D8C9B4" stroke-width=".6"/>
    <path d="M60 86 L51 81.5 Q49.5 86 51 90.5 Z" fill="url(#dl-bow)"/><path d="M60 86 L69 81.5 Q70.5 86 69 90.5 Z" fill="url(#dl-bow)"/>
    <rect x="57.6" y="83.6" width="4.8" height="4.8" rx="1.4" fill="#C9473C"/>

    <!-- right arm (near the wheel) -->
    <g class="d-arm d-arm-r">
      <path d="M77 86 Q86 88 87 100 L89 122 L79 123 L75 100 Z" fill="url(#dl-shirt)"/>
      <rect x="77" y="104" width="12" height="4" rx="1.5" class="d-garter"/>
      <g class="d-fore d-fore-r">
        <path d="M79 122 L89 121 L89 146 L80 146 Z" fill="url(#dl-shirt)"/>
        <rect x="78.5" y="143" width="11.5" height="6" rx="2" class="d-cuff"/>
        <path d="M80 149 Q78 154 80 160 Q83 164 87 162 Q91 158 89 149 Z" fill="url(#dl-skin-arm)"/>
      </g>
    </g>

    <!-- head -->
    <g class="d-head">
      <path d="M54 62 L66 62 L66 79 Q60 82 54 79 Z" fill="url(#dl-skin-arm)"/>
      <path d="M54 70 Q60 74 66 70 L66 74 Q60 77 54 74 Z" fill="#7A4428" opacity=".5"/>
      <ellipse cx="42.5" cy="48" rx="3.6" ry="5.5" fill="#A86A43"/><ellipse cx="77.5" cy="48" rx="3.6" ry="5.5" fill="#A86A43"/>
      <path d="M43 44 Q43 24 60 23 Q77 24 77 44 L77 52 Q76 66 60 70 Q44 66 43 52 Z" fill="url(#dl-skin)"/>
      <path d="M48 62 Q60 72 72 62 Q66 69 60 70 Q54 69 48 62 Z" fill="#7A4428" opacity=".35"/>
      <path d="M42 46 Q40 22 60 19 Q80 20 78 44 Q76 34 72 30 Q62 33 50 28 Q45 34 44 46 Z" fill="url(#dl-hair)"/>
      <path d="M52 22 Q62 19 72 24" fill="none" stroke="#6B4A30" stroke-width="1.4" stroke-linecap="round" opacity=".7"/>
      <g class="d-brows"><path d="M48 39 Q52 36.5 56 38.5" class="d-brow"/><path d="M64 38.5 Q68 36.5 72 39" class="d-brow"/></g>
      <g class="d-eyes">
        <ellipse cx="52.5" cy="44.5" rx="3.6" ry="2.5" fill="#FFF8EE"/><ellipse cx="67.5" cy="44.5" rx="3.6" ry="2.5" fill="#FFF8EE"/>
        <g class="d-iris"><circle cx="53" cy="44.6" r="1.9" fill="#3A200F"/><circle cx="68" cy="44.6" r="1.9" fill="#3A200F"/>
          <circle cx="53.6" cy="44" r=".6" fill="#FFF"/><circle cx="68.6" cy="44" r=".6" fill="#FFF"/></g>
        <path d="M48.8 43.6 Q52.5 41 56.2 43.6" class="d-lid"/><path d="M63.8 43.6 Q67.5 41 71.2 43.6" class="d-lid"/>
      </g>
      <path d="M60 45 Q58.5 52 57 54.5 Q59 56 62 55 L61.5 53.5" fill="none" stroke="#7A4428" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"/>
      <ellipse cx="49" cy="55" rx="3.5" ry="2" fill="#C9605A" opacity=".18"/><ellipse cx="71" cy="55" rx="3.5" ry="2" fill="#C9605A" opacity=".18"/>
      <path d="M55 60 Q60 63.5 65 60" class="d-mouth m-idle"/>
      <ellipse cx="60" cy="61" rx="2.2" ry="2.8" class="d-mouth m-spin"/>
      <g class="d-mouth m-won"><path d="M53.5 58.5 Q60 67 66.5 58.5 Z" fill="#5A1E24"/><path d="M54.5 59 L65.5 59 L64.6 60.6 L55.4 60.6 Z" fill="#FFF8EE"/></g>
      <path d="M55.5 62 Q60 59.6 64.5 62" class="d-mouth m-lost"/>
    </g>
    <g class="d-sparks"><path d="M14 40 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3 Z"/><path d="M104 24 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2 Z"/><path d="M108 74 l2 4 4 2 -4 2 -2 4 -2 -4 -4 -2 4 -2 Z"/></g>
  </g>
</svg>`;

const LINES = { spin: 'No more bets.', hold: 'Wait for it…', won: 'It pays!', lost: 'Not this time.' };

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
    hold: () => mood('hold'),
    react(status, holdMs) { mood(status); timer = setTimeout(() => mood('idle'), holdMs); },
    idle: () => mood('idle'),
  };
}

// The croupiers who stand beside Riptide's wheel: Marcus and Elena. Decoration only: they flick the wheel when
// you spin and react only after Deriv's contract has settled (won / lost come from the settled result, never guessed).
// One of them is picked at random when the table opens, and they hand over to each other every few spins.
import { h, reducedMotion } from '../fx.js';

const DEALERS = [
  { id: 'marcus', name: 'Marcus', skin: ['#D39A70', '#B77A50', '#8E5634'], arm: ['#C58B60', '#94593A'], ear: '#A86A43', shade: '#7A4428', hair: ['#3B2416', '#140A05'] },
  { id: 'elena', name: 'Elena', skin: ['#F1C8A6', '#DDA67E', '#B47B55'], arm: ['#E4B08A', '#BF8660'], ear: '#D09A74', shade: '#9A5E3C', hair: ['#4A2316', '#1A0906'] },
];

// The parts both share: arms (rigged at shoulder and elbow), bow tie, eyes, sparkles.
const armL = (P) => `
    <g class="d-arm d-arm-l">
      <path d="M43 86 Q34 88 33 100 L31 122 L41 123 L45 100 Z" fill="url(#${P}shirt)"/>
      <rect x="31" y="104" width="12" height="4" rx="1.5" class="d-garter"/>
      <g class="d-fore d-fore-l">
        <path d="M31 121 L41 122 L40 146 L31 146 Z" fill="url(#${P}shirt)"/>
        <rect x="30" y="143" width="11.5" height="6" rx="2" class="d-cuff"/>
        <path d="M31 149 Q29 158 33 162 Q37 164 40 160 Q42 154 40 149 Z" fill="url(#${P}arm)"/>
      </g>
    </g>`;
const armR = (P) => `
    <g class="d-arm d-arm-r">
      <path d="M77 86 Q86 88 87 100 L89 122 L79 123 L75 100 Z" fill="url(#${P}shirt)"/>
      <rect x="77" y="104" width="12" height="4" rx="1.5" class="d-garter"/>
      <g class="d-fore d-fore-r">
        <path d="M79 122 L89 121 L89 146 L80 146 Z" fill="url(#${P}shirt)"/>
        <rect x="78.5" y="143" width="11.5" height="6" rx="2" class="d-cuff"/>
        <path d="M80 149 Q78 154 80 160 Q83 164 87 162 Q91 158 89 149 Z" fill="url(#${P}arm)"/>
      </g>
    </g>`;
const bow = (P) => `
    <path d="M52 81 L57 88 L60 82 L63 88 L68 81 L64 78 L56 78 Z" fill="#FFFFFF" stroke="#D8C9B4" stroke-width=".6"/>
    <path d="M60 86 L51 81.5 Q49.5 86 51 90.5 Z" fill="url(#${P}bow)"/><path d="M60 86 L69 81.5 Q70.5 86 69 90.5 Z" fill="url(#${P}bow)"/>
    <rect x="57.6" y="83.6" width="4.8" height="4.8" rx="1.4" fill="#C9473C"/>`;
const eyes = (lash) => `
      <g class="d-eyes">
        <ellipse cx="52.5" cy="44.5" rx="3.6" ry="${lash ? 2.9 : 2.5}" fill="#FFF8EE"/><ellipse cx="67.5" cy="44.5" rx="3.6" ry="${lash ? 2.9 : 2.5}" fill="#FFF8EE"/>
        <g class="d-iris"><circle cx="53" cy="44.6" r="1.9" fill="#3A200F"/><circle cx="68" cy="44.6" r="1.9" fill="#3A200F"/>
          <circle cx="53.6" cy="44" r=".6" fill="#FFF"/><circle cx="68.6" cy="44" r=".6" fill="#FFF"/></g>
        ${lash
    ? '<path d="M48.7 43.4 Q52.5 40.2 56.3 43 M63.7 43 Q67.5 40.2 71.3 43.4" class="d-lash"/><path d="M56.3 43 l1.5 -1.2 M63.7 43 l-1.5 -1.2" class="d-lash"/>'
    : '<path d="M48.8 43.6 Q52.5 41 56.2 43.6" class="d-lid"/><path d="M63.8 43.6 Q67.5 41 71.2 43.6" class="d-lid"/>'}
      </g>
      <g class="d-joy"><path d="M49 45.6 Q52.5 41.4 56 45.6"/><path d="M64 45.6 Q67.5 41.4 71 45.6"/></g>`;
const sparks = `<g class="d-sparks"><path d="M14 40 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3 Z"/><path d="M104 24 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2 Z"/><path d="M108 74 l2 4 4 2 -4 2 -2 4 -2 -4 -4 -2 4 -2 Z"/><path d="M8 96 l2 4 4 2 -4 2 -2 4 -2 -4 -4 -2 4 -2 Z"/></g>`;

function defs(P, d) {
  return `<defs>
    <radialGradient id="${P}skin" cx="42%" cy="35%" r="70%"><stop offset="0" stop-color="${d.skin[0]}"/><stop offset=".65" stop-color="${d.skin[1]}"/><stop offset="1" stop-color="${d.skin[2]}"/></radialGradient>
    <linearGradient id="${P}arm" x1="0" x2="1"><stop offset="0" stop-color="${d.arm[0]}"/><stop offset="1" stop-color="${d.arm[1]}"/></linearGradient>
    <linearGradient id="${P}vest" x1="0" x2="1"><stop offset="0" stop-color="#0F3A3B"/><stop offset=".45" stop-color="#14393D"/><stop offset=".55" stop-color="#123F40"/><stop offset="1" stop-color="#04100F"/></linearGradient>
    <linearGradient id="${P}shirt" x1="0" x2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".7" stop-color="#F2E8D8"/><stop offset="1" stop-color="#D8C9B4"/></linearGradient>
    <linearGradient id="${P}trouser" x1="0" x2="1"><stop offset="0" stop-color="#0A1C1E"/><stop offset=".5" stop-color="#163234"/><stop offset="1" stop-color="#061213"/></linearGradient>
    <linearGradient id="${P}hair" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${d.hair[0]}"/><stop offset="1" stop-color="${d.hair[1]}"/></linearGradient>
    <linearGradient id="${P}gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE29A"/><stop offset=".5" stop-color="#F2B84B"/><stop offset="1" stop-color="#A86E05"/></linearGradient>
    <linearGradient id="${P}bow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF8A7E"/><stop offset="1" stop-color="#B23A30"/></linearGradient>
  </defs>`;
}

function marcus(P, d) {
  return `
    <path d="M42 146 L58 146 L57 226 L45 226 Z" fill="url(#${P}trouser)"/>
    <path d="M62 146 L78 146 L75 226 L63 226 Z" fill="url(#${P}trouser)"/>
    <path d="M60 150 L60 200" stroke="#020708" stroke-width="1" opacity=".6"/>
    <path d="M41 226 Q41 221 47 221 L57 221 L58 230 L38 230 Q36 230 37 228 Z" class="d-shoe"/>
    <path d="M62 221 L73 221 Q79 221 79 226 L83 228 Q84 230 82 230 L62 230 Z" class="d-shoe"/>
    <path d="M44 223 L52 223" class="d-shoe-hi"/><path d="M68 223 L76 223" class="d-shoe-hi"/>
    ${armL(P)}
    <path d="M41 84 Q60 78 79 84 L82 146 L38 146 Z" fill="url(#${P}shirt)"/>
    <path d="M41 84 Q47 82 52 81 L60 112 L68 81 Q73 82 79 84 L82 140 Q82 150 74 150 L46 150 Q38 150 38 140 Z" fill="url(#${P}vest)"/>
    <path d="M52 81 L60 112 L68 81" fill="none" stroke="#F2B84B" stroke-width="1" opacity=".55"/>
    <path d="M60 112 L60 150" stroke="#030A0B" stroke-width="1.2"/>
    <circle cx="61.8" cy="120" r="1.7" fill="url(#${P}gold)"/><circle cx="61.8" cy="130" r="1.7" fill="url(#${P}gold)"/><circle cx="61.8" cy="140" r="1.7" fill="url(#${P}gold)"/>
    <path d="M44 128 L54 127" stroke="#030A0B" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M67 127 L76 128" stroke="#030A0B" stroke-width="1.6" stroke-linecap="round"/>
    <rect x="66" y="96" width="11" height="5" rx="1" fill="url(#${P}gold)"/>
    ${bow(P)}
    ${armR(P)}
    <g class="d-head">
      <path d="M54 62 L66 62 L66 79 Q60 82 54 79 Z" fill="url(#${P}arm)"/>
      <path d="M54 70 Q60 74 66 70 L66 74 Q60 77 54 74 Z" fill="${d.shade}" opacity=".5"/>
      <ellipse cx="42.5" cy="48" rx="3.6" ry="5.5" fill="${d.ear}"/><ellipse cx="77.5" cy="48" rx="3.6" ry="5.5" fill="${d.ear}"/>
      <path d="M43 44 Q43 24 60 23 Q77 24 77 44 L77 52 Q76 66 60 70 Q44 66 43 52 Z" fill="url(#${P}skin)"/>
      <path d="M48 62 Q60 72 72 62 Q66 69 60 70 Q54 69 48 62 Z" fill="${d.shade}" opacity=".35"/>
      <path d="M42 46 Q40 22 60 19 Q80 20 78 44 Q76 34 72 30 Q62 33 50 28 Q45 34 44 46 Z" fill="url(#${P}hair)"/>
      <path d="M52 22 Q62 19 72 24" fill="none" stroke="#6B4A30" stroke-width="1.4" stroke-linecap="round" opacity=".7"/>
      <g class="d-brows"><path d="M48 39 Q52 36.5 56 38.5" class="d-brow"/><path d="M64 38.5 Q68 36.5 72 39" class="d-brow"/></g>
      ${eyes(false)}
      <path d="M60 45 Q58.5 52 57 54.5 Q59 56 62 55 L61.5 53.5" fill="none" stroke="${d.shade}" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"/>
      <ellipse cx="49" cy="55" rx="3.5" ry="2" fill="#C9605A" opacity=".18"/><ellipse cx="71" cy="55" rx="3.5" ry="2" fill="#C9605A" opacity=".18"/>
      <path d="M55 60 Q60 63.5 65 60" class="d-mouth m-idle"/>
      <ellipse cx="60" cy="61" rx="2.2" ry="2.8" class="d-mouth m-spin"/>
      <g class="d-mouth m-won"><path d="M53.5 58.5 Q60 67 66.5 58.5 Z" fill="#5A1E24"/><path d="M54.5 59 L65.5 59 L64.6 60.6 L55.4 60.6 Z" fill="#FFF8EE"/></g>
      <path d="M55.5 62 Q60 59.6 64.5 62" class="d-mouth m-lost"/>
    </g>`;
}

function elena(P, d) {
  return `
    <path d="M47 184 L56 184 L55 222 L49 222 Z" fill="url(#${P}arm)"/><path d="M64 184 L73 184 L71 222 L65 222 Z" fill="url(#${P}arm)"/>
    <path d="M47 184 L56 184 L55 222 L49 222 Z M64 184 L73 184 L71 222 L65 222 Z" fill="#1B0E0B" opacity=".35"/>
    <path d="M47 221 L56 221 Q58 224 57 228 L42 229 Q40 229 41.5 226.5 Z" class="d-shoe"/><path d="M45 228 L46 234" stroke="#050D0E" stroke-width="2" stroke-linecap="round"/>
    <path d="M65 221 L73 221 Q79 223 81 227 Q81 229 79 229 L64 228 Q63 224 65 221 Z" class="d-shoe"/><path d="M75 228 L76 234" stroke="#050D0E" stroke-width="2" stroke-linecap="round"/>
    <path d="M40 142 L80 142 L83 186 Q60 190 37 186 Z" fill="url(#${P}trouser)"/>
    <path d="M60 150 L60 188" stroke="#020708" stroke-width="1" opacity=".5"/>
    ${armL(P)}
    <path d="M42 84 Q60 79 78 84 L80 114 Q77 128 80 146 L40 146 Q43 128 40 114 Z" fill="url(#${P}shirt)"/>
    <path d="M42 84 Q47 82 52 81 L60 110 L68 81 Q73 82 78 84 L80 114 Q77 128 80 140 Q80 148 73 148 L47 148 Q40 148 40 140 Q43 128 40 114 Z" fill="url(#${P}vest)"/>
    <path d="M52 81 L60 110 L68 81" fill="none" stroke="#F2B84B" stroke-width="1" opacity=".6"/>
    <path d="M60 110 L60 148" stroke="#030A0B" stroke-width="1.2"/>
    <circle cx="61.6" cy="120" r="1.6" fill="url(#${P}gold)"/><circle cx="61.6" cy="130" r="1.6" fill="url(#${P}gold)"/><circle cx="61.6" cy="140" r="1.6" fill="url(#${P}gold)"/>
    <rect x="65" y="96" width="11" height="5" rx="1" fill="url(#${P}gold)"/>
    ${bow(P)}
    ${armR(P)}
    <g class="d-head">
      <path d="M38 44 Q35 18 60 16 Q85 18 82 44 L84 78 Q78 84 71 79 L72 54 L48 54 L49 79 Q42 84 36 78 Z" fill="url(#${P}hair)"/>
      <path d="M55 62 L65 62 L65 79 Q60 81 55 79 Z" fill="url(#${P}arm)"/>
      <path d="M55 70 Q60 73 65 70 L65 74 Q60 76 55 74 Z" fill="${d.shade}" opacity=".4"/>
      <ellipse cx="43.4" cy="48.5" rx="3" ry="4.6" fill="${d.ear}"/><ellipse cx="76.6" cy="48.5" rx="3" ry="4.6" fill="${d.ear}"/>
      <circle cx="43.6" cy="54.6" r="1.7" fill="url(#${P}gold)"/><circle cx="76.4" cy="54.6" r="1.7" fill="url(#${P}gold)"/>
      <path d="M44 44 Q44 25 60 24 Q76 25 76 44 L76 51 Q74 64 60 69 Q46 64 44 51 Z" fill="url(#${P}skin)"/>
      <path d="M49 61 Q60 70 71 61 Q66 67 60 69 Q54 67 49 61 Z" fill="${d.shade}" opacity=".25"/>
      <path d="M43 46 Q41 22 62 20 Q80 21 78 42 Q72 30 60 31 Q51 32 47 40 Q45 43 44.5 47 Z" fill="url(#${P}hair)"/>
      <path d="M50 27 Q60 22 72 27" fill="none" stroke="#8A4A30" stroke-width="1.3" stroke-linecap="round" opacity=".6"/>
      <g class="d-brows"><path d="M48.5 38 Q52 34.6 56 36.6" class="d-brow d-brow-f"/><path d="M64 36.6 Q68 34.6 71.5 38" class="d-brow d-brow-f"/></g>
      ${eyes(true)}
      <path d="M60 46 Q59 51.5 58 53.5 Q59.6 54.6 61.8 54" fill="none" stroke="${d.shade}" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/>
      <ellipse cx="49" cy="55" rx="3.8" ry="2.2" fill="#E0706A" opacity=".3"/><ellipse cx="71" cy="55" rx="3.8" ry="2.2" fill="#E0706A" opacity=".3"/>
      <path d="M55.5 60 Q57.8 58.8 60 59.6 Q62.2 58.8 64.5 60 Q60 63.8 55.5 60 Z" class="d-mouth m-idle f-lips"/>
      <ellipse cx="60" cy="61" rx="2.3" ry="2.9" class="d-mouth m-spin"/>
      <g class="d-mouth m-won"><path d="M53.5 58.5 Q60 67.5 66.5 58.5 Z" fill="#5A1E24" stroke="#B4384A" stroke-width="1.4" stroke-linejoin="round"/><path d="M54.6 59.1 L65.4 59.1 L64.5 60.7 L55.5 60.7 Z" fill="#FFF8EE"/></g>
      <path d="M55.8 62.3 Q60 59.8 64.2 62.3" class="d-mouth m-lost f-lips-line"/>
    </g>`;
}

const ART = { marcus, elena };
const figure = (d) => {
  const P = `dl-${d.id}-`; // gradient ids per dealer, so both can be on the page during a hand-over
  return `<svg viewBox="0 0 120 240" class="dealer-svg" aria-hidden="true">${defs(P, d)}
  <ellipse cx="60" cy="234" rx="36" ry="5" class="d-shadow"/>
  <g class="d-fig">${ART[d.id](P, d)}
    ${sparks}
  </g>
</svg>`;
};

const LINES = {
  spin: ['No more bets.', 'Here we go!', 'Round and round…'],
  hold: ['Wait for it…', 'Here it comes…', 'Almost…'],
  won: ['It pays!', 'Winner!', 'Pay the player!', 'Beautiful!'],
  lost: ['Not this time.', 'Oh, so close!', 'Next one, maybe.', 'Ouch.'],
};
const pickOne = (list) => { const u = new Uint32Array(1); crypto.getRandomValues(u); return list[u[0] % list.length]; };
const CONFETTI = ['#F2B84B', '#4FF0C8', '#FF6B5E', '#7CC8FF', '#E9F5F1', '#FFE29A'];

export function dealer({ start } = {}) {
  let cur = start ?? DEALERS[Math.floor(Math.random() * DEALERS.length)].id;
  const info = () => DEALERS.find((d) => d.id === cur);
  const say = h('p', { class: 'd-say', 'aria-hidden': 'true' }, '');
  const body = h('div', { class: 'd-body', html: figure(info()) });
  const tag = h('span', { class: 'd-name' }, info().name);
  const fx = h('div', { class: 'd-fx', 'aria-hidden': 'true' }); // confetti and the rain cloud
  const el = h('div', { class: 'dealer', 'data-mood': 'idle', 'data-dealer': cur, title: `Your dealer: ${info().name}` }, say, fx, body, tag);
  let timer = 0, fxTimer = 0;
  const clearFx = () => { clearTimeout(fxTimer); fx.replaceChildren(); };
  const mood = (m) => {
    clearTimeout(timer);
    el.dataset.mood = 'idle';
    void el.offsetWidth; // restart the CSS animations on every round
    el.dataset.mood = m;
    say.textContent = LINES[m] ? pickOne(LINES[m]) : '';
    if (m !== 'won' && m !== 'lost') clearFx();
  };
  function celebrate(ms) {
    clearFx();
    if (reducedMotion() || document.hidden) return;
    for (let i = 0; i < 26; i++) {
      const c = h('i', { class: 'd-conf' });
      c.style.setProperty('--x', `${Math.round(Math.random() * 200 - 100)}px`);
      c.style.setProperty('--r', `${Math.round(Math.random() * 720 - 360)}deg`);
      c.style.setProperty('--d', `${Math.round(Math.random() * 350)}ms`);
      c.style.setProperty('--t', `${1100 + Math.round(Math.random() * 700)}ms`);
      c.style.background = CONFETTI[i % CONFETTI.length];
      fx.append(c);
    }
    fxTimer = setTimeout(clearFx, ms);
  }
  function gloom(ms) {
    clearFx();
    fx.append(h('div', { class: 'd-cloud' }, h('i'), h('i'), h('i'), h('i')));
    fxTimer = setTimeout(clearFx, ms);
  }
  return {
    el,
    get name() { return info().name; },
    spin: () => mood('spin'),
    hold: () => mood('hold'),
    react(status, holdMs) {
      mood(status);
      if (status === 'won') celebrate(holdMs); else if (status === 'lost') gloom(holdMs);
      timer = setTimeout(() => mood('idle'), holdMs);
    },
    idle: () => mood('idle'),
    /** Hand the table over to the other dealer: one walks off, the other walks on. */
    shift() {
      const next = DEALERS.find((d) => d.id !== cur);
      const swap = () => {
        cur = next.id; body.innerHTML = figure(next); tag.textContent = next.name;
        el.dataset.dealer = cur; el.title = `Your dealer: ${next.name}`;
      };
      if (reducedMotion() || document.hidden) { swap(); return; }
      el.classList.add('d-leave');
      setTimeout(() => { swap(); el.classList.remove('d-leave'); el.classList.add('d-enter'); setTimeout(() => el.classList.remove('d-enter'), 450); }, 420);
    },
  };
}

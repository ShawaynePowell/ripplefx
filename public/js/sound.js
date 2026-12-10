// Table sounds, synthesised with Web Audio: no audio files to download, nothing recorded from elsewhere.
// Browsers only allow sound after a tap, so the context starts on the first pointer press.
let ctx = null, master = null, on = true, noiseBuf = null;

export function setSound(v) { on = !!v; if (master) master.gain.value = on ? 0.55 : 0; if (!on) keepAlive?.pause(); }
export const soundOn = () => on;

function ac() {
  if (!ctx) {
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return null;
    ctx = new A();
    master = ctx.createGain(); master.gain.value = on ? 0.55 : 0;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp); comp.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {}); // 'suspended', or 'interrupted' on iPhone after a call or app switch
  return ctx;
}

// Phones are stricter than computers:
// - iPhone Safari only unlocks Web Audio from a tap's touchend/click (not pointerdown), and wants a sound started
//   inside that tap; we play one silent sample.
// - The iPhone ring/silent switch mutes Web Audio unless the page counts as media playback: ask for that
//   (navigator.audioSession, Safari 17+) and, for older iPhones, keep a silent <audio> element playing.
let unlocked = false, keepAlive = null;
// 0.1 s of 8-bit mono silence at 8 kHz, built here so there is no file to download.
function silentWav() {
  const n = 800, b = new Uint8Array(44 + n), v = new DataView(b.buffer);
  const str = (o, t) => [...t].forEach((c, i) => { b[o + i] = c.charCodeAt(0); });
  str(0, 'RIFF'); v.setUint32(4, 36 + n, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); str(36, 'data'); v.setUint32(40, n, true);
  b.fill(128, 44);
  return `data:audio/wav;base64,${btoa(String.fromCharCode(...b))}`;
}
function unlock() {
  const c = ac();
  if (!c) return;
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* not supported */ }
  if (!keepAlive && typeof Audio !== 'undefined') {
    keepAlive = new Audio(silentWav()); keepAlive.loop = true; keepAlive.setAttribute('playsinline', ''); keepAlive.volume = 0.01;
  }
  if (on && keepAlive?.paused) keepAlive.play().catch(() => {});
  if (!unlocked) {
    const b = c.createBuffer(1, 1, 22050), src = c.createBufferSource();
    src.buffer = b; src.connect(c.destination); src.start(0);
  }
  if (c.state === 'running') unlocked = true;
}
if (typeof window !== 'undefined') {
  for (const ev of ['pointerdown', 'touchend', 'click', 'keydown']) window.addEventListener(ev, unlock, { capture: true, passive: true });
  // Coming back to the tab (after a call, or another app): wake the sound up again on the next tap.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') unlocked = false; });
}

const ready = () => on && ctx && ctx.state === 'running';

/** One enveloped oscillator. */
function tone(freq, { at = 0, len = 0.15, type = 'sine', vol = 0.3, attack = 0.004, to = null, q = null } = {}) {
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  let node = o;
  if (q) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = q; o.connect(f); node = f; }
  node.connect(g); g.connect(master);
  o.start(t); o.stop(t + len + 0.02);
}

/** Filtered white noise burst. */
function noise({ at = 0, len = 0.1, vol = 0.3, type = 'bandpass', freq = 2000, to = null, Q = 1, attack = 0.002 } = {}) {
  const t = ctx.currentTime + at;
  const src = ctx.createBufferSource(); src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = Q;
  if (to) f.frequency.exponentialRampToValueAtTime(to, t + len);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  src.connect(f); f.connect(g); g.connect(master);
  src.start(t, Math.random() * 0.5); src.stop(t + len + 0.02);
}

// A bright metallic ping: a few inharmonic partials, like a struck coin.
function ping(f, at = 0, vol = 0.18, len = 0.6) {
  [1, 2.76, 5.4, 8.9].forEach((m, i) => tone(f * m, { at, len: len / (1 + i * 0.6), vol: vol / (1 + i * 1.4), type: 'sine' }));
}

let lastTick = 0;
const SOUNDS = {
  tap() { tone(900, { len: 0.05, type: 'triangle', vol: 0.12 }); },
  bet() { noise({ len: 0.06, freq: 3200, Q: 2, vol: 0.25 }); tone(520, { len: 0.12, type: 'triangle', vol: 0.15, to: 780 }); },
  // wheel peg passing the pointer: a short wooden ratchet click (rate-limited so fast spins don't buzz)
  tick() {
    const now = ctx.currentTime; if (now - lastTick < 0.028) return; lastTick = now;
    noise({ len: 0.03, freq: 2600, Q: 4, vol: 0.35 }); tone(1500, { len: 0.025, type: 'square', vol: 0.04, q: 3000 });
  },
  // a softer, heavier click for the slow crawl past each peg
  clack() { noise({ len: 0.05, freq: 1400, Q: 3, vol: 0.45 }); tone(620, { len: 0.06, type: 'square', vol: 0.05, q: 1800, to: 480 }); },
  // snare roll that tightens and swells for `secs`
  drumroll(secs = 2.5) {
    let at = 0, gap = 0.09;
    while (at < secs) { const k = at / secs; noise({ at, len: 0.05, freq: 1800, Q: 0.9, vol: 0.06 + 0.16 * k }); at += gap; gap = Math.max(0.045, gap * 0.985); }
    tone(55, { len: secs, type: 'sine', vol: 0.12, to: 82, attack: secs * 0.8 });
  },
  thump() { tone(90, { len: 0.25, type: 'sine', vol: 0.45, to: 45 }); noise({ len: 0.08, freq: 500, Q: 1, vol: 0.2 }); },
  whoosh() { noise({ len: 0.45, type: 'bandpass', freq: 400, to: 2400, Q: 0.8, vol: 0.28, attack: 0.12 }); },
  flip() { ping(2400, 0, 0.12, 0.35); noise({ len: 0.5, freq: 900, to: 2500, Q: 0.7, vol: 0.18, attack: 0.08 }); },
  coinland() { ping(1850, 0, 0.22, 0.9); ping(1850, 0.12, 0.1, 0.5); ping(1850, 0.2, 0.05, 0.3); },
  knock() { tone(180, { len: 0.08, type: 'sine', vol: 0.25, to: 120 }); noise({ len: 0.04, freq: 900, Q: 2, vol: 0.12 }); },
  crack() {
    noise({ len: 0.09, type: 'highpass', freq: 2500, vol: 0.5 });
    noise({ at: 0.05, len: 0.07, type: 'highpass', freq: 3500, vol: 0.35 });
    tone(320, { at: 0.02, len: 0.12, type: 'triangle', vol: 0.12, to: 160 });
  },
  reelspin() { noise({ len: 0.5, type: 'bandpass', freq: 700, Q: 3, vol: 0.12, attack: 0.1 }); },
  clunk(i = 0) { tone(150 + i * 12, { len: 0.16, type: 'sine', vol: 0.4, to: 70 }); noise({ len: 0.05, freq: 1200, Q: 1.5, vol: 0.25 }); },
  blip(level = 0.5) { tone(330 + level * 660, { len: 0.12, type: 'triangle', vol: 0.18, to: 380 + level * 760 }); },
  rattle() { for (let i = 0; i < 4; i++) noise({ at: i * 0.07, len: 0.04, freq: 1400 + Math.random() * 600, Q: 3, vol: 0.18 }); },
  creak() {
    tone(140, { len: 0.45, type: 'sawtooth', vol: 0.06, to: 260, q: 900 });
    noise({ len: 0.4, freq: 600, to: 1200, Q: 8, vol: 0.1, attack: 0.05 });
  },
  // win: a rising arpeggio; bigger multipliers get more notes and a shimmer on top
  win(ratio = 2) {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568];
    const n = ratio >= 5 ? 6 : ratio >= 1.8 ? 4 : 3;
    notes.slice(0, n).forEach((f, i) => { tone(f, { at: i * 0.075, len: 0.5, type: 'triangle', vol: 0.2 }); tone(f * 2, { at: i * 0.075, len: 0.25, type: 'sine', vol: 0.05 }); });
    if (n >= 4) for (let i = 0; i < 8; i++) ping(2600 + Math.random() * 1800, 0.3 + i * 0.06, 0.05, 0.4);
  },
  lose() { tone(392, { len: 0.22, type: 'triangle', vol: 0.16 }); tone(311.1, { at: 0.16, len: 0.45, type: 'triangle', vol: 0.15, to: 293.7 }); },
};

/** Play a named sound. Silent if sound is off or the page hasn't been tapped yet. */
export function sfx(name, ...args) {
  if (!ready()) return;
  try { SOUNDS[name]?.(...args); } catch { /* never let sound break a round */ }
}

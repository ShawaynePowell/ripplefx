// Small DOM and animation helpers.

export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
}

export const svgNS = 'http://www.w3.org/2000/svg';
export function s(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(svgNS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined) continue;
    if (k === 'html') el.innerHTML = v; // SVG markup, parsed in the SVG namespace
    else el.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
}

export const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const sleep = (ms) => (ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve());
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Global animation speed: 1 = normal, 0.5 = fast, ~0.05 with reduced motion. */
let speed = 1;
export const setSpeed = (v) => { speed = v; };
// In a hidden tab the browser stops animation frames and slows timers, so animations are skipped there:
// rounds keep going at Deriv's pace and the screen shows the latest result when you come back.
export const dur = (ms) => (typeof document !== 'undefined' && document.hidden ? 0 : Math.round(ms * (reducedMotion() ? 0.05 : speed)));

export const easeOutCubic = (t) => 1 - (1 - t) ** 3;
export const easeOutBack = (t) => { const c = 1.4; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };
export const easeOutQuart = (t) => 1 - (1 - t) ** 4;

/** Tween a number with requestAnimationFrame. */
export function tween(ms, fn, ease = easeOutCubic) {
  return new Promise((resolve) => {
    if (ms <= 0) { fn(1); resolve(); return; }
    const t0 = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - t0) / ms);
      fn(ease(t));
      if (t < 1) requestAnimationFrame(step); else resolve();
    };
    requestAnimationFrame(step);
  });
}

export const buzz = (pattern) => { try { navigator.vibrate?.(pattern); } catch { /* not supported */ } };

/** Win burst: gold coins and sparks fly out of the stage. Bigger multipliers throw more. Called only after a settled win. */
export function burst(host, ratio = 2) {
  if (reducedMotion()) return;
  const n = Math.min(46, Math.round(14 + ratio * 4));
  const layer = h('div', { class: 'burst', 'aria-hidden': 'true' });
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, d = 90 + Math.random() * 130;
    const kind = i % 3 === 0 ? 'spark' : 'coin';
    const p = h('i', { class: kind });
    p.style.setProperty('--x', `${Math.cos(a) * d}px`);
    p.style.setProperty('--y', `${Math.sin(a) * d * 0.8 - 40}px`);
    p.style.setProperty('--r', `${Math.round(Math.random() * 720 - 360)}deg`);
    p.style.setProperty('--d', `${Math.round(Math.random() * 120)}ms`);
    p.style.setProperty('--s', (0.6 + Math.random() * 0.7).toFixed(2));
    layer.append(p);
  }
  host.append(layer);
  setTimeout(() => layer.remove(), 1800);
}

/** Shared SVG gradients (one hidden <svg> per page), referenced from CSS as fill: url(#id). */
export function svgDefs(key, markup) {
  if (document.getElementById(`defs-${key}`)) return;
  const el = document.createElementNS(svgNS, 'svg');
  el.id = `defs-${key}`; el.setAttribute('width', '0'); el.setAttribute('height', '0'); el.setAttribute('aria-hidden', 'true');
  el.style.position = 'absolute';
  el.innerHTML = `<defs>${markup}</defs>`;
  document.body.append(el);
}

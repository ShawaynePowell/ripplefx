// Pick controls shared by the tables: a two-way switch and a row of digits.
import { h } from '../fx.js';
import { winDigits, validBarriers } from '../odds.js';

export function seg(options, value, onPick, label) {
  return h('div', { class: 'seg', role: 'radiogroup', 'aria-label': label },
    options.map((o) => h('button', {
      type: 'button', role: 'radio', 'aria-checked': String(o.value === value), class: o.value === value ? 'on' : '',
      'data-value': o.value, onclick: () => onPick(o.value),
    }, o.label)));
}

/** Ten digit keys. The chosen barrier is filled; digits that would win are ringed. */
export function digitRow(type, barrier, onPick, { label = 'Digit' } = {}) {
  const ok = validBarriers(type);
  const wins = new Set(winDigits(type, barrier));
  return h('div', { class: 'digits', role: 'radiogroup', 'aria-label': label },
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => h('button', {
      type: 'button', role: 'radio', 'aria-checked': String(d === barrier),
      class: [d === barrier ? 'on' : '', wins.has(d) ? 'win' : ''].join(' ').trim(),
      disabled: !ok.includes(d), 'data-digit': d, 'aria-label': `${label} ${d}`,
      onclick: () => onPick(d),
    }, String(d))));
}

export function chips(options, value, onPick, label) {
  return h('div', { class: 'chips', role: 'radiogroup', 'aria-label': label },
    options.map((o) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(o.value === value), class: o.value === value ? 'on' : '', onclick: () => onPick(o.value) }, o.label)));
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { shotTarget } from '../../public/js/games/coin.js';
import { knock } from '../../public/js/games/reels.js';
import { dialTurn } from '../../public/js/games/chests.js';

test('Island Kick: the ball always goes into the half of the digit (even left, odd right), inside the goal', () => {
  for (let d = 0; d <= 9; d++) for (let n = 0; n < 100; n++) {
    const t = shotTarget(d);
    assert.equal(t.side, d % 2 === 0 ? 'even' : 'odd');
    assert.ok(d % 2 === 0 ? t.x > 42 && t.x < 150 : t.x > 150 && t.x < 258);
    assert.ok(t.y > 32 && t.y < 128);
  }
});

test('Reggae Rollers: a bowl of n knocks down exactly n different pins', () => {
  for (let d = 0; d <= 9; d++) for (let n = 0; n < 100; n++) {
    const k = knock(d);
    assert.equal(k.length, d);
    assert.equal(new Set(k).size, d);
    assert.ok(k.every((i) => i >= 0 && i < 10));
  }
});

test('Pirate’s Vault: the dial always stops with the digit under the pointer, turning forwards at least one full turn', () => {
  for (let d = 0; d <= 9; d++) for (const from of [0, 17.5, -400, 1234.5]) {
    const to = dialTurn(from, d);
    assert.ok(to - from >= 360);
    assert.ok(Math.abs((((to + d * 36) % 360) + 360) % 360) < 1e-9);
  }
});

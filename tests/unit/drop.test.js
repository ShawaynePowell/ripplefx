import test from 'node:test';
import assert from 'node:assert/strict';
import { dropPath } from '../../public/js/games/eggs.js';

test('the ball always ends in the pocket of the digit, one half-pocket step per peg row, inside the board', () => {
  for (let d = 0; d <= 9; d++) {
    for (let n = 0; n < 200; n++) {
      const xs = dropPath(d);
      assert.equal(xs.length, 10);
      assert.equal(xs[9], 11 + 22 * d);
      for (let k = 1; k < xs.length; k++) assert.equal(Math.abs(xs[k] - xs[k - 1]), 11);
      assert.ok(xs.every((x) => x >= 11 && x <= 209));
    }
  }
});

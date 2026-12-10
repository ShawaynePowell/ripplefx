import test from 'node:test';
import assert from 'node:assert/strict';
import { finishLine } from '../../public/js/games/furlong.js';

test("the exit digit's horse always finishes on the line and every other horse stops short of it", () => {
  for (let d = 0; d <= 9; d++) {
    for (let n = 0; n < 200; n++) {
      const to = finishLine(d);
      assert.equal(to.length, 10);
      assert.equal(to[d], 1);
      to.forEach((p, i) => { if (i !== d) assert.ok(p >= 0.7 && p < 0.95); });
    }
  }
});

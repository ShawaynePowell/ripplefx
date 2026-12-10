import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adminSequence, adminPool } from '../../public/js/odds.js';

const ALL = [...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((b) => ({ type: 'DIGITOVER', barrier: b })), ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((b) => ({ type: 'DIGITUNDER', barrier: b }))];
const key = (p) => `${p.type}${p.barrier}`;

test('admin pool leaves out Over 8, Under 9, Under 1 and Over 0', () => {
  const pool = adminPool(ALL).map(key);
  assert.equal(pool.length, 14);
  for (const k of ['DIGITOVER8', 'DIGITUNDER9', 'DIGITUNDER1', 'DIGITOVER0']) assert.ok(!pool.includes(k), k);
});

test('each pick plays exactly twice, then a different pick not used in the last 3', () => {
  const seq = adminSequence(ALL);
  const rounds = [];
  for (let i = 0; i < 2000; i++) { rounds.push(key(seq.current())); seq.played(); }
  const runs = [];
  for (const k of rounds) { if (runs.length && runs.at(-1).k === k) runs.at(-1).n++; else runs.push({ k, n: 1 }); }
  assert.ok(runs.every((r) => r.n === 2), 'every pick runs twice in a row, never 1 or 3+');
  for (let i = 1; i < runs.length; i++) {
    const last3 = runs.slice(Math.max(0, i - 3), i).map((r) => r.k);
    assert.ok(!last3.includes(runs[i].k), `pick ${runs[i].k} came back within 3 switches`);
  }
  const skip = ['DIGITOVER8', 'DIGITUNDER9', 'DIGITUNDER1', 'DIGITOVER0'];
  assert.ok(rounds.every((k) => !skip.includes(k)));
  assert.equal(new Set(rounds).size, 14, 'over a long run every allowed pick gets used');
});

test('a failed round (no played() call) keeps the same pick', () => {
  const seq = adminSequence(ALL);
  const a = key(seq.current());
  assert.equal(key(seq.current()), a);
  seq.played();
  assert.equal(key(seq.current()), a);
  assert.equal(seq.turn(), 2);
  seq.played();
  assert.notEqual(key(seq.current()), a);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toResult, AutoPlay } from '../../public/js/play.js';
import { contractTicks } from '../../public/js/deriv.js';

const poc = { contract_id: 9, status: 'lost', profit: '-1.00', buy_price: '1.00', payout: '1.95', exit_spot: '372.8', entry_spot: '372.91', contract_type: 'DIGITEVEN', underlying_symbol: 'R_100', is_sold: 1,
  tick_stream: [{ epoch: 10, tick: 372.91 }, { epoch: 12, tick: 372.8 }] };

test('result comes from the settled contract, with pip-aware exit digit', () => {
  const r = toResult(poc, { stake: 1, symbol: 'R_100' }, { pip: 2 });
  assert.equal(r.status, 'lost');
  assert.equal(r.profit, -1);
  assert.equal(r.exitDigit, 0); // 372.80
  assert.deepEqual(r.ticks.map((t) => t.digit), [1, 0]);
});

test('ticks fall back to recorded ticks between entry and exit', () => {
  const p = { entry_spot_time: 11, exit_spot_time: 15 };
  const rec = [{ epoch: 10, quote: 1 }, { epoch: 11, quote: 2 }, { epoch: 13, quote: 3 }, { epoch: 15, quote: 4 }, { epoch: 16, quote: 5 }];
  assert.deepEqual(contractTicks(p, rec).map((t) => t.quote), [2, 3, 4]);
});

test('auto-play stops on take-profit', async () => {
  const results = [0.9, 0.9, 0.9, 0.9];
  const ap = new AutoPlay({ rounds: 10, stake: 1, takeProfit: 2.5 }, { runOne: async () => ({ status: 'won', profit: results.shift(), stake: 1 }) });
  const s = await ap.run();
  assert.equal(s.round, 3);
  assert.match(s.reason, /take-profit/);
});

test('auto-play stops on stop-loss and on errors', async () => {
  const ap = new AutoPlay({ rounds: 10, stake: 1, stopLoss: 2 }, { runOne: async () => ({ status: 'lost', profit: -1, stake: 1 }) });
  assert.equal((await ap.run()).round, 2);
  const bad = new AutoPlay({ rounds: 3, stake: 1 }, { runOne: async () => { throw new Error('Insufficient balance.'); } });
  assert.match((await bad.run()).reason, /Insufficient/);
});

test('auto-play can be stopped by the player', async () => {
  let ap;
  ap = new AutoPlay({ rounds: 10, stake: 1 }, { runOne: async () => { ap.stop(); return { status: 'won', profit: 0.5, stake: 1 }; } });
  const s = await ap.run();
  assert.equal(s.round, 1);
  assert.equal(s.reason, 'Stopped by you.');
});

test('real Deriv tick_stream: display value keeps trailing zeros', () => {
  const r = toResult({ contract_id: 1, status: 'lost', profit: '-1', exit_spot: '2310.00', entry_spot: '2309.64', contract_type: 'PUT',
    tick_stream: [{ epoch: 1, tick: 2309.64, tick_display_value: '2309.64' }, { epoch: 2, tick: 2310, tick_display_value: '2310.00' }] }, { stake: 1 }, { pip: 2 });
  assert.deepEqual(r.ticks.map((t) => t.digit), [4, 0]);
  assert.equal(r.exitDigit, 0);
});

test('AutoPlay stops when its time is up, even with unlimited rounds', async () => {
  let now = 1000;
  const realNow = Date.now; Date.now = () => now;
  try {
    const a = new AutoPlay({ rounds: Infinity, stake: 1, until: 1000 + 3 * 60_000 }, {
      runOne: async () => { now += 60_000; return { status: 'lost', profit: -1, stake: 1 }; },
    });
    const end = await a.run();
    assert.equal(end.round, 3);
    assert.match(end.reason, /time you set is up/);
  } finally { Date.now = realNow; }
});

test('AutoPlay rides out a few failed rounds but stops on a refusal', async () => {
  let calls = 0;
  const flaky = new AutoPlay({ rounds: 3, stake: 1, retries: 2, retryMs: 0 }, {
    runOne: async () => { calls++; if (calls === 2) throw new Error('Failed to fetch'); return { status: 'won', profit: 1, stake: 1 }; },
    wait: async () => {},
  });
  const a = await flaky.run();
  assert.equal(a.round, 3); assert.match(a.reason, /Finished all 3/);

  const err = Object.assign(new Error('Your account balance is insufficient for this purchase.'), { code: 'InsufficientBalance' });
  const broke = new AutoPlay({ rounds: 5, stake: 1, retries: 5, retryMs: 0 }, { runOne: async () => { throw err; }, wait: async () => {} });
  const b = await broke.run();
  assert.equal(b.round, 0); assert.match(b.reason, /insufficient/);

  let tries = 0;
  const down = new AutoPlay({ rounds: 5, stake: 1, retries: 2, retryMs: 0 }, { runOne: async () => { tries++; throw new Error('Failed to fetch'); }, wait: async () => {} });
  const c = await down.run();
  assert.equal(tries, 3); assert.match(c.reason, /Failed to fetch/);
});

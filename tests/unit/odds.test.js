import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as O from '../../public/js/odds.js';

test('win digits per contract', () => {
  assert.deepEqual(O.winDigits('DIGITOVER', 5), [6, 7, 8, 9]);
  assert.deepEqual(O.winDigits('DIGITUNDER', 3), [0, 1, 2]);
  assert.deepEqual(O.winDigits('DIGITMATCH', 7), [7]);
  assert.equal(O.winDigits('DIGITDIFF', 7).length, 9);
  assert.deepEqual(O.winDigits('DIGITEVEN'), [0, 2, 4, 6, 8]);
  assert.deepEqual(O.winDigits('DIGITODD'), [1, 3, 5, 7, 9]);
  assert.equal(O.digitChance('DIGITOVER', 5), 0.4);
  assert.ok(O.digitWins('DIGITUNDER', 3, 2));
  assert.ok(!O.digitWins('DIGITUNDER', 3, 3));
});

test('barriers are clamped to what Deriv accepts', () => {
  assert.equal(O.clampBarrier('DIGITOVER', 9), 8);
  assert.equal(O.clampBarrier('DIGITUNDER', 0), 1);
  assert.equal(O.clampBarrier('DIGITMATCH', 4), 4);
  assert.equal(O.clampBarrier('DIGITEVEN', 4), null);
});

test('last digit respects pip size', () => {
  assert.equal(O.lastDigit(1284.5, 2), 0);
  assert.equal(O.lastDigit('1284.57', 2), 7);
  assert.equal(O.lastDigit(6123.1234, 4), 4);
  assert.equal(O.lastDigit('x'), null);
});

test('odds: break-even, expected and cut', () => {
  const o = O.odds({ stake: 10, payout: 24.3, chance: 0.4 });
  assert.equal(o.ratio, 2.43);
  assert.equal(o.breakEven, 0.4115);
  assert.equal(o.expected, -0.28);
  assert.equal(o.cutPer100, 2.8);
  assert.equal(O.odds({ stake: 0, payout: 2, chance: 0.5 }), null);
});

test('pair odds split implied chances and show the margin', () => {
  const o = O.pairOdds({ stake: 10, payout: 19.5, otherPayout: 19.5 });
  assert.equal(o.chance, 0.5);
  assert.ok(o.margin > 0.02 && o.margin < 0.03);
  assert.ok(o.expected < 0);
  assert.equal(o.exact, false);
});

test('auto-play stop rules', () => {
  const base = { rounds: 10, stake: 1, stopLoss: 5, takeProfit: 3 };
  assert.equal(O.autoStopReason({ ...base, round: 2, net: -1 }), null);
  assert.match(O.autoStopReason({ ...base, round: 2, net: -5 }), /stop-loss/);
  assert.match(O.autoStopReason({ ...base, round: 2, net: 3.01 }), /take-profit/);
  assert.match(O.autoStopReason({ ...base, round: 10, net: 0 }), /Finished all 10/);
  assert.match(O.autoStopReason({ ...base, round: 1, net: 0, balance: 0.5 }), /balance/);
  assert.equal(O.autoStopReason({ ...base, stopLoss: 0, takeProfit: 0, round: 1, net: -100 }), null);
});

test('labels and money', () => {
  assert.equal(O.contractLabel('DIGITDIFF', 3), 'Differs from 3');
  assert.equal(O.fmtMoney(-1234.5), '−$1,234.50');
  assert.equal(O.fmtSigned(2), '+$2.00');
  assert.equal(O.fmtPct(0.412), '41.2%');
  const s = O.summarise([{ status: 'won', stake: 1, profit: 0.9, expected: -0.03 }, { status: 'lost', stake: 1, profit: -1, expected: -0.03 }]);
  assert.deepEqual(s, { n: 2, won: 1, lost: 1, winRate: 0.5, staked: 2, net: -0.1, expected: -0.06 });
});

test('group odds over five picks and the tick-peak rule', () => {
  const o = O.groupOdds({ stake: 10, payout: 35, allPayouts: [35, 59, 67, 59, 35] });
  assert.ok(o.margin > 0.05 && o.margin < 0.07);
  assert.ok(o.chance > 0.25 && o.chance < 0.3);
  assert.ok(o.expected < 0);
  assert.equal(O.tickPeakWins('TICKHIGH', 2, [1, 3, 2, 3, 0]), true); // a tie for highest wins
  assert.equal(O.tickPeakWins('TICKLOW', 5, [1, 3, 2, 3, 0]), true);
  assert.equal(O.tickPeakWins('TICKHIGH', 1, [1, 3, 2, 3, 0]), false);
  assert.equal(O.tickPeakWins('TICKHIGH', 1, [1, 2]), null);
});

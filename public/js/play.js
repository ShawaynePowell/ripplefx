// Runs rounds: buy a real Deriv contract, wait for Deriv to settle it, turn the settled contract into a result.
// The result (won/lost, profit, exit digit, ticks) comes only from Deriv's settled contract.

import { lastDigit, autoStopReason } from './odds.js';
import { contractTicks } from './deriv.js';

/** Turn Deriv's settled contract into what the animations need. */
export function toResult(poc, spec, { pip = 2, recorded = [] } = {}) {
  const ticks = contractTicks(poc, recorded).map((t) => ({ ...t, digit: lastDigit(t.quote, pip) }));
  const exitQuote = poc.exit_spot !== null && poc.exit_spot !== undefined && poc.exit_spot !== '' ? Number(poc.exit_spot) : ticks.at(-1)?.quote;
  const entryQuote = poc.entry_spot !== undefined && poc.entry_spot !== null ? Number(poc.entry_spot) : ticks[0]?.quote;
  const status = poc.status === 'won' || Number(poc.profit) > 0 ? 'won' : 'lost';
  return {
    id: poc.contract_id,
    status,
    profit: Number(poc.profit),
    stake: Number(poc.buy_price ?? spec.stake),
    payout: Number(poc.payout ?? 0),
    sellPrice: Number(poc.sell_price ?? 0),
    exitQuote, entryQuote,
    exitDigit: lastDigit(exitQuote, pip),
    barrier: poc.barrier ?? spec.barrier ?? null,
    ticks,
    contract_type: poc.contract_type || spec.contract_type,
    symbol: poc.underlying_symbol || spec.symbol,
    at: Number(poc.sell_time || poc.exit_spot_time || poc.date_expiry) * 1000 || Date.now(),
  };
}

/** One round. hooks.onBought(buy), hooks.onUpdate(openContract). */
export async function playRound(deriv, spec, hooks = {}) {
  const bought = await deriv.buy(spec);
  hooks.onBought?.(bought);
  const poc = await deriv.settle(bought.contract_id, (p) => hooks.onUpdate?.(p));
  return toResult(poc, spec, { pip: deriv.pip(spec.symbol), recorded: deriv.ticks[spec.symbol] || [] });
}

/**
 * Auto-play: repeat rounds until rounds are done, the stop-loss or take-profit is hit,
 * the balance runs short, an error happens, or the player stops it.
 * runOne() plays and animates one round and resolves with its result.
 */
export class AutoPlay {
  constructor({ rounds, stake, stopLoss = 0, takeProfit = 0 }, { runOne, balance = () => null, onProgress = () => {} }) {
    this.cfg = { rounds: Math.max(1, Math.floor(rounds)), stake: Number(stake), stopLoss: Number(stopLoss) || 0, takeProfit: Number(takeProfit) || 0 };
    this.runOne = runOne; this.balance = balance; this.onProgress = onProgress;
    this.state = { round: 0, net: 0, won: 0, lost: 0, staked: 0, running: false, reason: '' };
    this.stopped = false;
  }
  stop() { this.stopped = true; }
  async run() {
    const s = this.state;
    s.running = true;
    this.onProgress({ ...s });
    try {
      for (;;) {
        const why = this.stopped ? 'Stopped by you.' : autoStopReason({ ...this.cfg, round: s.round, net: s.net, balance: this.balance() });
        if (why) { s.reason = why; break; }
        const r = await this.runOne();
        s.round++; s.net = Math.round((s.net + r.profit) * 100) / 100; s.staked = Math.round((s.staked + r.stake) * 100) / 100;
        if (r.status === 'won') s.won++; else s.lost++;
        this.onProgress({ ...s, last: r });
      }
    } catch (e) {
      s.reason = `Stopped: ${e.message}`;
    }
    s.running = false;
    this.onProgress({ ...s });
    return { ...s };
  }
}

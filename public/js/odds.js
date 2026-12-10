// Pure maths for RippleFX: which digits win, honest odds from a live Deriv quote, money formatting.
// No DOM, no network: unit tested in tests/unit/odds.test.js.

export const DIGIT_TYPES = ['DIGITOVER', 'DIGITUNDER', 'DIGITMATCH', 'DIGITDIFF', 'DIGITEVEN', 'DIGITODD'];
export const isDigit = (type) => DIGIT_TYPES.includes(type);

/** Digits 0–9 that win a digit contract with this barrier. */
export function winDigits(type, barrier) {
  const b = Number(barrier);
  const all = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  switch (type) {
    case 'DIGITOVER': return all.filter((d) => d > b);
    case 'DIGITUNDER': return all.filter((d) => d < b);
    case 'DIGITMATCH': return all.filter((d) => d === b);
    case 'DIGITDIFF': return all.filter((d) => d !== b);
    case 'DIGITEVEN': return all.filter((d) => d % 2 === 0);
    case 'DIGITODD': return all.filter((d) => d % 2 === 1);
    default: return [];
  }
}

/** Exact win chance of a digit contract (each last digit is equally likely on synthetic indices). */
export const digitChance = (type, barrier) => winDigits(type, barrier).length / 10;
export const digitWins = (type, barrier, digit) => winDigits(type, barrier).includes(Number(digit));

/** Barriers Deriv accepts: Over 0–8, Under 1–9, Match/Differ 0–9, none for Even/Odd. */
export function validBarriers(type) {
  if (type === 'DIGITOVER') return [0, 1, 2, 3, 4, 5, 6, 7, 8];
  if (type === 'DIGITUNDER') return [1, 2, 3, 4, 5, 6, 7, 8, 9];
  if (type === 'DIGITMATCH' || type === 'DIGITDIFF') return [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  return [];
}
export function clampBarrier(type, barrier) {
  const ok = validBarriers(type);
  if (!ok.length) return null;
  const b = Number(barrier);
  return ok.includes(b) ? b : b < ok[0] ? ok[0] : ok[ok.length - 1];
}

/** Last digit of a price, written with the market's pip size (1284.5 at 2 pips → "1284.50" → 0). */
export function lastDigit(quote, pip = 2) {
  const n = Number(quote);
  if (!Number.isFinite(n)) return null;
  const s = n.toFixed(pip);
  return Number(s[s.length - 1]);
}

const r2 = (x) => Math.round(x * 100) / 100;
const r4 = (x) => Math.round(x * 10000) / 10000;

/**
 * Honest odds for a quote where the true win chance is known (digit contracts).
 * stake: what you pay; payout: what Deriv pays back on a win (stake included).
 */
export function odds({ stake, payout, chance }) {
  stake = Number(stake); payout = Number(payout);
  if (!(stake > 0) || !(payout > 0)) return null;
  const ratio = payout / stake;
  const breakEven = stake / payout; // win rate needed just to get your money back
  const expected = chance * payout - stake; // average result per round (negative = Deriv's cut)
  return {
    ratio: r4(ratio), breakEven: r4(breakEven), chance: r4(chance),
    winProfit: r2(payout - stake), expected: r2(expected), cutPer100: r2(-expected / stake * 100),
    exact: true,
  };
}

/**
 * Odds for contracts whose true chance isn't fixed (Rise/Fall, Touch/No Touch).
 * Price both sides at the same stake: their implied chances add up to more than 100%,
 * and the extra is Deriv's margin. Our fair estimate splits the 100% in the same proportion.
 */
export function pairOdds({ stake, payout, otherPayout }) {
  stake = Number(stake); payout = Number(payout); otherPayout = Number(otherPayout);
  if (!(stake > 0) || !(payout > 0) || !(otherPayout > 0)) return null;
  const a = stake / payout, b = stake / otherPayout;
  const chance = a / (a + b);
  const base = odds({ stake, payout, chance });
  return { ...base, exact: false, margin: r4(a + b - 1) };
}

/**
 * Odds when there are several ways to bet on the same event (High/Low Ticks: ticks 1–5).
 * Price every option at the same stake: implied chances add up to more than 100%, the extra is Deriv's
 * margin, and our fair estimate shares 100% out in the same proportion.
 */
export function groupOdds({ stake, payout, allPayouts }) {
  stake = Number(stake); payout = Number(payout);
  const ps = (allPayouts || []).map(Number);
  if (!(stake > 0) || !(payout > 0) || !ps.length || ps.some((x) => !(x > 0))) return null;
  const sum = ps.reduce((a, x) => a + stake / x, 0);
  const chance = (stake / payout) / sum;
  return { ...odds({ stake, payout, chance }), exact: false, margin: r4(sum - 1) };
}

/** Plain-language name for a contract. */
export function contractLabel(type, barrier) {
  switch (type) {
    case 'DIGITOVER': return `Over ${barrier}`;
    case 'DIGITUNDER': return `Under ${barrier}`;
    case 'DIGITMATCH': return `Matches ${barrier}`;
    case 'DIGITDIFF': return `Differs from ${barrier}`;
    case 'DIGITEVEN': return 'Even';
    case 'DIGITODD': return 'Odd';
    case 'CALL': return 'Rise';
    case 'PUT': return 'Fall';
    case 'ONETOUCH': return `Touch ${barrier}`;
    case 'NOTOUCH': return `No touch ${barrier}`;
    case 'TICKHIGH': return `Tick ${barrier} is the highest`;
    case 'TICKLOW': return `Tick ${barrier} is the lowest`;
    default: return type;
  }
}

export function fmtMoney(x, currency = 'USD') {
  const n = Number(x) || 0;
  const sign = n < 0 ? '−' : '';
  const sym = currency === 'USD' ? '$' : '';
  const body = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return sym ? `${sign}${sym}${body}` : `${sign}${body} ${currency}`;
}
export const fmtSigned = (x, currency) => (Number(x) > 0 ? '+' : '') + fmtMoney(x, currency);
export const fmtPct = (x, dp = 1) => `${(Number(x) * 100).toFixed(dp).replace(/\.0+$/, '')}%`;
export const fmtRatio = (x) => `${Number(x).toFixed(2)}×`;

/**
 * Auto-play: should we stop before the next round?
 * net: profit so far (negative = down). stopLoss/takeProfit: 0 or empty = off.
 */
export function autoStopReason({ round, rounds, net, stopLoss, takeProfit, balance, stake, until = 0, now = Date.now() }) {
  if (until > 0 && now >= until) return 'Finished: the time you set is up.';
  if (stopLoss > 0 && net <= -stopLoss + 1e-9) return `Stopped: down ${fmtMoney(-net)}, your stop-loss was ${fmtMoney(stopLoss)}.`;
  if (takeProfit > 0 && net >= takeProfit - 1e-9) return `Stopped: up ${fmtMoney(net)}, your take-profit was ${fmtMoney(takeProfit)}.`;
  if (round >= rounds) return `Finished all ${rounds} rounds.`;
  if (balance !== undefined && balance !== null && Number(balance) < Number(stake)) return 'Stopped: your balance is lower than the stake.';
  return null;
}

/**
 * High/Low Ticks: is tick k (1–5) the highest (or lowest) of the five? A tie for the top counts as a win.
 */
export function tickPeakWins(type, k, quotes) {
  const q = quotes.map(Number);
  if (q.length !== 5 || !(k >= 1 && k <= 5)) return null;
  const ext = type === 'TICKLOW' ? Math.min(...q) : Math.max(...q);
  return q[k - 1] === ext;
}

/** Summary of a list of finished rounds for the history screen. */
export function summarise(rounds) {
  const n = rounds.length;
  const won = rounds.filter((r) => r.status === 'won').length;
  const staked = rounds.reduce((s, r) => s + Number(r.stake || 0), 0);
  const net = rounds.reduce((s, r) => s + Number(r.profit || 0), 0);
  const expected = rounds.reduce((s, r) => s + (Number.isFinite(r.expected) ? r.expected : 0), 0);
  return { n, won, lost: n - won, winRate: n ? won / n : 0, staked: r2(staked), net: r2(net), expected: r2(expected) };
}

// ---- Sunset Spin admin run: which Over/Under pick plays next ----
// Left out on request: Over 8, Under 9, Under 1, Over 0.
export const ADMIN_SKIP = [['DIGITOVER', 8], ['DIGITUNDER', 9], ['DIGITUNDER', 1], ['DIGITOVER', 0]];
const samePick = (a, b) => a.type === b.type && Number(a.barrier) === Number(b.barrier);
export const adminPool = (all) => all.filter((p) => !ADMIN_SKIP.some(([type, barrier]) => samePick(p, { type, barrier })));
/**
 * Each pick plays `repeat` rounds in a row (2), then the run switches to another pick that is not one of the
 * last `avoid` picks (3), so no pick comes back too soon. `played()` is called only after a round settles,
 * so a failed, retried round keeps the same pick.
 */
export function adminSequence(all, { repeat = 2, avoid = 3, rand = Math.random } = {}) {
  const pool = adminPool(all);
  const recent = [];
  let cur = null, left = 0;
  const choose = () => {
    const opts = pool.filter((p) => !recent.some((r) => samePick(r, p)));
    const p = opts[Math.min(opts.length - 1, Math.floor(rand() * opts.length))];
    recent.push(p); if (recent.length > avoid) recent.shift();
    return p;
  };
  return {
    pool,
    current() { if (!cur || left <= 0) { cur = choose(); left = repeat; } return cur; },
    /** which of the `repeat` rounds of this pick is up next (1-based) */
    turn() { return repeat - left + 1; },
    repeat,
    played() { left -= 1; },
  };
}

// Local stand-in for Deriv's new API, for tests and the dev preview only (served at /mock/ by tools/serve.mjs,
// loaded by the app only on localhost with ?mock=1). It patches fetch and WebSocket in the page.
// Results are computed from the mock's own tick stream, exactly as Deriv settles: nothing is decided in advance
// unless a test queues digits with window.__mock.cfg.nextDigits.
const cfg = Object.assign({ tickMs: 1000, seed: 7 }, window.__mockConfig || {});
const ACCOUNTS = [
  { account_id: 'DOT90001234', balance: 10000, currency: 'USD', group: 'row', status: 'active', account_type: 'demo' },
  { account_id: 'ROT10005678', balance: 250.5, currency: 'USD', group: 'row', status: 'active', account_type: 'real' },
];
const balances = Object.fromEntries(ACCOUNTS.map((a) => [a.account_id, a.balance]));
const TOKENS = { oauth: 'ory_at_mock_token', pat: 'pat_good', appId: '12345' };
const state = { cfg, sent: [], rest: [], contracts: [], balances };
window.__mock = state;

// ---------- market ----------
let seed = cfg.seed;
const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
const PIPS = { R_75: 4, R_50: 4, R_25: 3, R_10: 3 };
const pipOf = (s) => PIPS[s] ?? 2;
const START = { '1HZ100V': 1284.52, '1HZ75V': 6123.4, '1HZ50V': 312.77, '1HZ25V': 512.31, '1HZ10V': 9021.15, R_100: 1468.2, R_75: 61234.1234, R_50: 182.4511, R_25: 2190.123, R_10: 6510.551 };
const SIGMA = (s) => (START[s] || 1000) * 0.00012;
const markets = {};
function market(sym) {
  if (!markets[sym]) {
    const pip = pipOf(sym), step = sym.startsWith('1HZ') ? 1 : 2;
    let p = START[sym] || 1000, epoch = Math.floor(Date.now() / 1000) - 600 * step;
    const ticks = [];
    for (let i = 0; i < 600; i++) { p = +(p + gauss() * SIGMA(sym)).toFixed(pip); ticks.push({ epoch: epoch += step, quote: p }); }
    markets[sym] = { ticks, listeners: new Set(), timer: 0, pip, step };
  }
  return markets[sym];
}
function nextTick(sym) {
  const m = market(sym);
  const last = m.ticks[m.ticks.length - 1];
  let q = last.quote + gauss() * SIGMA(sym);
  const forced = cfg.nextDigits?.length ? cfg.nextDigits.shift() : null;
  q = +q.toFixed(m.pip);
  if (forced !== null && forced !== undefined) {
    const unit = 10 ** -m.pip;
    const cur = Number(q.toFixed(m.pip).slice(-1));
    q = +(q + (forced - cur) * unit).toFixed(m.pip);
  }
  const t = { epoch: Math.max(last.epoch + m.step, Math.floor(Date.now() / 1000)), quote: q };
  m.ticks.push(t); if (m.ticks.length > 2000) m.ticks.shift();
  for (const fn of m.listeners) fn(t);
  return t;
}
function listen(sym, fn) {
  const m = market(sym);
  m.listeners.add(fn);
  if (!m.timer) m.timer = setInterval(() => nextTick(sym), cfg.tickMs);
  return () => { m.listeners.delete(fn); if (!m.listeners.size) { clearInterval(m.timer); m.timer = 0; } };
}
const digitOf = (q, pip) => Number(Number(q).toFixed(pip).slice(-1));

// ---------- pricing (shaped like Deriv's: every contract pays back a bit less than fair) ----------
const floor2 = (x) => Math.floor(x * 100 + 1e-9) / 100;
const phi = (z) => 0.5 * (1 + Math.tanh(0.7978845608 * (z + 0.044715 * z ** 3)));
function winChance(p) {
  const t = p.contract_type, b = Number(p.barrier);
  const n = { DIGITEVEN: 5, DIGITODD: 5, DIGITOVER: 9 - b, DIGITUNDER: b, DIGITDIFF: 9, DIGITMATCH: 1 }[t];
  if (n !== undefined) return n / 10;
  if (t === 'CALL' || t === 'PUT') return 0.5;
  if (t === 'TICKHIGH' || t === 'TICKLOW') return { 1: 0.27, 2: 0.16, 3: 0.14, 4: 0.16, 5: 0.27 }[p.selected_tick] || 0.2;
  const sd = SIGMA(p.underlying_symbol) * Math.sqrt(p.duration);
  const touch = Math.min(0.97, Math.max(0.03, 2 * (1 - phi(Math.abs(b) / sd))));
  return t === 'ONETOUCH' ? touch : 1 - touch;
}
function validate(p) {
  const t = p.contract_type, b = Number(p.barrier);
  if (!(Number(p.amount) >= 0.35)) return { code: 'ContractBuyValidationError', message: 'Stake must be at least 0.35.' };
  if (t === 'DIGITOVER' && !(b >= 0 && b <= 8)) return { code: 'ContractBuyValidationError', message: 'Barrier must be between 0 and 8.' };
  if (t === 'DIGITUNDER' && !(b >= 1 && b <= 9)) return { code: 'ContractBuyValidationError', message: 'Barrier must be between 1 and 9.' };
  if (!START[p.underlying_symbol]) return { code: 'InvalidSymbol', message: 'Unknown market.' };
  if ((t === 'TICKHIGH' || t === 'TICKLOW') && (Number(p.duration) !== 5 || !(p.selected_tick >= 1 && p.selected_tick <= 5))) return { code: 'ContractBuyValidationError', message: 'High/Low Ticks need 5 ticks and a selected tick from 1 to 5.' };
  return null;
}
function payoutFor(p) {
  const c = winChance(p);
  const keep = p.contract_type.startsWith('DIGIT') ? (p.contract_type === 'DIGITEVEN' || p.contract_type === 'DIGITODD' ? 0.9764 : 0.9864) : p.contract_type.startsWith('TICK') ? 0.94 : 0.95;
  return floor2(Number(p.amount) * keep / c);
}

// ---------- REST ----------
const realFetch = window.fetch.bind(window);
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
window.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url, location.href);
  const method = (init.method || 'GET').toUpperCase();
  if (url.host === 'auth.deriv.com' && url.pathname === '/oauth2/token') {
    const body = new URLSearchParams(init.body);
    state.rest.push({ path: url.pathname, method, grant: body.get('grant_type'), hasVerifier: !!body.get('code_verifier') });
    if (body.get('grant_type') !== 'authorization_code' || !body.get('code')?.startsWith('mockcode') || (body.get('code_verifier') || '').length < 43) return json(400, { error: 'invalid_grant' });
    return json(200, { access_token: TOKENS.oauth, expires_in: 3600, token_type: 'Bearer' });
  }
  if (url.host !== 'api.derivws.com') return realFetch(input, init);
  const hd = new Headers(init.headers || {});
  const auth = hd.get('Authorization') || '';
  state.rest.push({ path: url.pathname, method, auth: auth.startsWith('Bearer ') });
  await new Promise((r) => setTimeout(r, 40));
  const meta = { endpoint: url.pathname, method, timing: 9 };
  const ok = auth === `Bearer ${TOKENS.oauth}` || (auth === `Bearer ${TOKENS.pat}` && hd.get('Deriv-App-ID') === TOKENS.appId);
  if (!ok) return json(401, { errors: [{ status: 401, code: 'InvalidToken', message: 'The token is invalid or has expired.' }], meta });
  if (method === 'GET' && url.pathname === '/trading/v1/options/accounts') return json(200, { data: ACCOUNTS.map((a) => ({ ...a, balance: balances[a.account_id] })), meta });
  const m = url.pathname.match(/^\/trading\/v1\/options\/accounts\/([^/]+)\/otp$/);
  if (method === 'POST' && m && cfg.failOtp > 0) { cfg.failOtp--; throw new TypeError('Failed to fetch'); }
  if (method === 'POST' && m && cfg.hangOtp > 0) { // never answers, like Deriv's occasional hang; only an abort ends it
    cfg.hangOtp--;
    return new Promise((_, reject) => init.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError'))));
  }
  if (method === 'POST' && m) {
    const a = ACCOUNTS.find((x) => x.account_id === m[1]);
    if (!a) return json(404, { errors: [{ status: 404, code: 'NotFound', message: 'Account not found' }], meta });
    return json(200, { data: { url: `wss://api.derivws.com/trading/v1/options/ws/${a.account_type}?otp=otp${Math.random().toString(36).slice(2, 10)}&acc=${a.account_id}` }, meta });
  }
  return json(404, { errors: [{ status: 404, code: 'NotFound', message: 'Not found' }], meta });
};

// ---------- WebSocket ----------
const usedOtps = new Set();
let cid = 310000000;
class MockSocket {
  constructor(url) {
    this.url = url; this.readyState = 0; this.offs = new Set(); this.timers = new Set();
    const u = new URL(url);
    if (u.host !== 'api.derivws.com' || !u.pathname.startsWith('/trading/v1/options/ws/')) throw new Error(`Mock refuses unexpected socket ${u.host}${u.pathname}`);
    this.kind = u.pathname.endsWith('/public') ? 'public' : 'trading';
    if (this.kind === 'trading') {
      const otp = u.searchParams.get('otp');
      this.account = u.searchParams.get('acc');
      if (!otp || usedOtps.has(otp)) { setTimeout(() => this._close(4001), 10); return; }
      usedOtps.add(otp);
    }
    setTimeout(() => { this.readyState = 1; this.onopen?.({}); }, 20);
  }
  _emit(o) { if (this.readyState === 1) this.onmessage?.({ data: JSON.stringify(o) }); }
  _later(fn, ms = 10) { const t = setTimeout(() => { this.timers.delete(t); fn(); }, ms); this.timers.add(t); }
  _close(code = 1000) { this.readyState = 3; for (const off of this.offs) off(); for (const t of this.timers) clearTimeout(t); this.onclose?.({ code }); }
  close() { this._close(1000); }
  send(raw) {
    const req = JSON.parse(raw);
    state.sent.push({ kind: this.kind, req });
    const base = { echo_req: req, req_id: req.req_id };
    const fail = (msg_type, error) => this._later(() => this._emit({ ...base, msg_type, error }));
    if (req.ping) return this._later(() => this._emit({ ...base, msg_type: 'ping', ping: 'pong' }));
    if (req.forget) { this.subs?.get(req.forget)?.(); return this._later(() => this._emit({ ...base, msg_type: 'forget', forget: 1 })); }
    if (req.ticks_history) {
      const m = market(req.ticks_history), list = m.ticks.slice(-(req.count || 100));
      return this._later(() => this._emit({ ...base, msg_type: 'history', pip_size: m.pip, history: { prices: list.map((t) => t.quote), times: list.map((t) => t.epoch) } }));
    }
    if (req.ticks) {
      const sym = req.ticks, id = `t-${Math.random().toString(36).slice(2)}`;
      const off = listen(sym, (t) => this._emit({ ...base, msg_type: 'tick', subscription: { id }, tick: { epoch: t.epoch, quote: t.quote, symbol: sym, pip_size: pipOf(sym), id } }));
      this.offs.add(off); (this.subs ||= new Map()).set(id, off);
      const last = market(sym).ticks.at(-1);
      return this._later(() => this._emit({ ...base, msg_type: 'tick', subscription: { id }, tick: { epoch: last.epoch, quote: last.quote, symbol: sym, pip_size: pipOf(sym), id } }));
    }
    if (req.proposal) {
      const v = validate(req);
      if (v) return fail('proposal', v);
      const m = market(req.underlying_symbol);
      return this._later(() => this._emit({ ...base, msg_type: 'proposal', proposal: { ask_price: Number(req.amount), payout: payoutFor(req), spot: m.ticks.at(-1).quote, spot_time: m.ticks.at(-1).epoch, id: `p-${Math.random().toString(36).slice(2)}`, longcode: `Mock ${req.contract_type}` } }), 25);
    }
    if (this.kind !== 'trading') return fail(Object.keys(req)[0], { code: 'AuthorizationRequired', message: 'Please log in.' });
    if (req.balance) {
      const id = `b-${this.account}`;
      this.balanceBase = { ...base, id };
      return this._later(() => this._emit({ ...base, msg_type: 'balance', subscription: { id }, balance: { balance: balances[this.account], currency: 'USD', loginid: this.account, id } }));
    }
    if (req.buy) return this._buy(req, base, fail);
    if (req.proposal_open_contract) return this._poc(req, base, fail);
    return fail(Object.keys(req)[0], { code: 'UnrecognisedRequest', message: 'Not supported by the mock.' });
  }
  _pushBalance() {
    const b = this.balanceBase;
    if (b) this._later(() => this._emit({ echo_req: b.echo_req, req_id: b.req_id, msg_type: 'balance', subscription: { id: b.id }, balance: { balance: balances[this.account], currency: 'USD', loginid: this.account, id: b.id } }));
  }
  _buy(req, base, fail) {
    const p = req.parameters;
    if (cfg.failBuy) return fail('buy', { code: 'ContractBuyValidationError', message: cfg.failBuy });
    const v = validate(p);
    if (v) return fail('buy', v);
    if (balances[this.account] < Number(p.amount)) return fail('buy', { code: 'InsufficientBalance', message: 'Your account balance is insufficient for this purchase.' });
    balances[this.account] = Math.round((balances[this.account] - Number(p.amount)) * 100) / 100;
    const sym = p.underlying_symbol, m = market(sym);
    const c = { id: ++cid, p, payout: payoutFor(p), buy: Number(p.amount), start: m.ticks.at(-1).epoch, ticks: [], done: false, watchers: new Set(), account: this.account, sock: this };
    const isDigit = p.contract_type.startsWith('DIGIT') || p.contract_type.startsWith('TICK');
    const need = isDigit ? Number(p.duration) : Number(p.duration) + 1; // path contracts: entry tick + N ticks; digits and High/Low Ticks: N ticks
    c.off = listen(sym, (t) => {
      if (c.done) return;
      c.ticks.push(t);
      if (c.ticks.length === 1 && !isDigit && /^[+-]/.test(String(p.barrier ?? ''))) c.barrierAbs = +(t.quote + Number(p.barrier)).toFixed(m.pip);
      if (c.ticks.length >= need || this._lostEarly(c)) this._settle(c); else for (const w of c.watchers) w(false);
    });
    this.offs.add(c.off);
    state.contracts.push(c);
    (this.contracts ||= new Map()).set(c.id, c);
    this._pushBalance();
    return this._later(() => this._emit({ ...base, msg_type: 'buy', buy: { balance_after: balances[this.account], buy_price: c.buy, contract_id: c.id, longcode: `Mock ${p.contract_type}`, payout: c.payout, purchase_time: c.start, start_time: c.start, transaction_id: c.id + 7 } }), 30);
  }
  // Like Deriv: High/Low Ticks settles as soon as another tick beats the selected one.
  _lostEarly(c) {
    const t = c.p.contract_type, k = Number(c.p.selected_tick);
    if ((t !== 'TICKHIGH' && t !== 'TICKLOW') || c.ticks.length < k) return false;
    const mine = c.ticks[k - 1].quote;
    return c.ticks.some((x) => (t === 'TICKHIGH' ? x.quote > mine : x.quote < mine));
  }
  _settle(c) {
    c.done = true; c.off();
    const p = c.p, pip = pipOf(p.underlying_symbol), t = p.contract_type;
    const entry = c.ticks[0], exit = c.ticks.at(-1), d = digitOf(exit.quote, pip), b = Number(p.barrier);
    const path = c.ticks.slice(1);
    let won;
    if (t === 'DIGITOVER') won = d > b; else if (t === 'DIGITUNDER') won = d < b;
    else if (t === 'DIGITMATCH') won = d === b; else if (t === 'DIGITDIFF') won = d !== b;
    else if (t === 'DIGITEVEN') won = d % 2 === 0; else if (t === 'DIGITODD') won = d % 2 === 1;
    else if (t === 'TICKHIGH' || t === 'TICKLOW') {
      const q = c.ticks.map((x) => x.quote), mine = q[Number(p.selected_tick) - 1];
      won = mine === (t === 'TICKLOW' ? Math.min(...q) : Math.max(...q)); // a tie for the extreme wins
    } else if (t === 'CALL') won = exit.quote > entry.quote; else if (t === 'PUT') won = exit.quote < entry.quote;
    else {
      const up = c.barrierAbs > entry.quote;
      const touched = path.some((x) => (up ? x.quote >= c.barrierAbs : x.quote <= c.barrierAbs));
      won = t === 'ONETOUCH' ? touched : !touched;
    }
    c.won = won;
    if (won) balances[c.account] = Math.round((balances[c.account] + c.payout) * 100) / 100;
    c.sock._pushBalance();
    for (const w of c.watchers) w(true);
  }
  _pocBody(c) {
    const p = c.p, pip = pipOf(p.underlying_symbol);
    const sold = c.done, entry = c.ticks[0], exit = c.ticks.at(-1);
    const fmt = (q) => Number(q).toFixed(pip);
    return {
      contract_id: c.id, contract_type: p.contract_type, underlying_symbol: p.underlying_symbol, currency: 'USD',
      buy_price: c.buy.toFixed(2), payout: c.payout.toFixed(2), bid_price: sold ? (c.won ? c.payout : 0).toFixed(2) : (c.buy * 0.5).toFixed(2),
      profit: sold ? ((c.won ? c.payout : 0) - c.buy).toFixed(2) : '0.00',
      status: sold ? (c.won ? 'won' : 'lost') : 'open', is_sold: sold ? 1 : 0, is_expired: sold ? 1 : 0, is_valid_to_sell: 0,
      barrier: c.barrierAbs !== undefined ? fmt(c.barrierAbs) : (p.barrier ?? null), ...(p.selected_tick ? { selected_tick: p.selected_tick } : {}),
      date_start: c.start, purchase_time: c.start, tick_count: Number(p.duration),
      entry_spot: entry ? fmt(entry.quote) : null, entry_spot_time: entry?.epoch ?? null,
      exit_spot: sold ? fmt(exit.quote) : null, exit_spot_time: sold ? exit.epoch : null, sell_time: sold ? exit.epoch : null,
      sell_price: sold ? (c.won ? c.payout : 0).toFixed(2) : null,
      current_spot: exit ? fmt(exit.quote) : null,
      tick_stream: c.ticks.map((x) => ({ epoch: x.epoch, tick: x.quote, tick_display_value: fmt(x.quote) })),
      longcode: `Mock ${p.contract_type}`,
    };
  }
  _poc(req, base, fail) {
    const c = this.contracts?.get(req.contract_id);
    if (!c) return fail('proposal_open_contract', { code: 'ContractNotFound', message: 'Contract not found.' });
    const id = `poc-${c.id}`;
    const send = () => this._emit({ ...base, msg_type: 'proposal_open_contract', ...(req.subscribe ? { subscription: { id } } : {}), proposal_open_contract: this._pocBody(c) });
    this._later(send);
    if (!req.subscribe || c.done) return;
    const w = (final) => { this._later(send, 5); if (final) c.watchers.delete(w); };
    c.watchers.add(w);
    (this.subs ||= new Map()).set(id, () => c.watchers.delete(w));
  }
}
MockSocket.CONNECTING = 0; MockSocket.OPEN = 1; MockSocket.CLOSING = 2; MockSocket.CLOSED = 3;
window.WebSocket = MockSocket;

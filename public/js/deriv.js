// Deriv's new API: REST at api.derivws.com, trading over a WebSocket URL that carries a one-time password.
// Never the legacy ws.derivws.com/websockets/v3 endpoint and never an `authorize` message.

export const REST = 'https://api.derivws.com';
export const PUBLIC_WS = 'wss://api.derivws.com/trading/v1/options/ws/public';

export class DerivError extends Error {
  constructor(message, code = '', status = 0) { super(message); this.code = code; this.status = status; }
}

const tidy = (m) => { const s = String(m || '').trim() || 'Deriv returned an error'; return /[.!?]$/.test(s) ? s : `${s}.`; };

async function rest(headers, path, method = 'GET') {
  let res;
  // Deriv sometimes answers an error without CORS headers, which the browser reports as a network failure.
  // Try up to three times before giving up.
  // Deriv can also leave a call hanging (seen: 30 s, then a failure), so give each try 10 s.
  for (let attempt = 0; ; attempt++) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 10000);
    try {
      res = await fetch(REST + path, { method, headers: { ...headers, ...(method !== 'GET' ? { 'Content-Type': 'application/json' } : {}) }, cache: 'no-store', signal: ac.signal });
      clearTimeout(timer);
      break;
    } catch {
      clearTimeout(timer);
      if (attempt >= 2) throw new DerivError('Could not reach Deriv. Check your connection and try again.', 'Network');
      await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
    }
  }
  const text = await res.text().catch(() => '');
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { /* plain text error */ }
  if (!res.ok) {
    const e = body?.errors?.[0];
    throw new DerivError(tidy(e?.message || text.slice(0, 160) || `Deriv answered ${res.status}`), e?.code || '', res.status);
  }
  return body;
}

export const listAccounts = async (headers) => (await rest(headers, '/trading/v1/options/accounts'))?.data || [];
export async function otpUrl(headers, accountId) {
  const body = await rest(headers, `/trading/v1/options/accounts/${encodeURIComponent(accountId)}/otp`, 'POST');
  if (!body?.data?.url) throw new DerivError('Deriv did not return a trading connection. Try again.', 'NoUrl');
  return body.data.url;
}

/** One WebSocket: request/answer by req_id, streams, keep-alive ping, reconnect with backoff. */
export class Socket {
  constructor(getUrl, { onState = () => {} } = {}) {
    this.getUrl = getUrl; this.onState = onState;
    this.ws = null; this.seq = 0; this.waiting = new Map(); this.streams = new Map();
    this.closed = false; this.tries = 0; this.opening = null; this.state = 'idle';
  }
  set(state) { this.state = state; this.onState(state); }
  open() {
    if (this.ws?.readyState === 1) return Promise.resolve();
    if (this.opening) return this.opening;
    this.closed = false;
    this.opening = (async () => {
      this.set('connecting');
      const url = await this.getUrl();
      await new Promise((resolve, reject) => {
        const ws = new WebSocket(url);
        this.ws = ws;
        let ok = false;
        ws.onopen = () => { ok = true; this.tries = 0; this.set('open'); this.ping = setInterval(() => this.send({ ping: 1 }).catch(() => {}), 30000); this.restream(); resolve(); };
        ws.onmessage = (e) => this.receive(e.data);
        ws.onclose = () => {
          clearInterval(this.ping);
          for (const [, w] of this.waiting) { clearTimeout(w.t); w.reject(new DerivError('The connection to Deriv dropped.', 'Disconnected')); }
          this.waiting.clear();
          if (this.ws === ws) this.ws = null;
          if (!ok) reject(new DerivError('Could not connect to Deriv.', 'Socket'));
          if (!this.closed) this.retry(); else this.set('closed');
        };
      });
    })().finally(() => { this.opening = null; });
    return this.opening;
  }
  retry() {
    const ms = [1000, 2000, 4000, 8000, 15000][Math.min(this.tries++, 4)];
    this.set('reconnecting');
    clearTimeout(this.rt);
    // If getting a fresh trading URL fails (no socket ever opens, so no onclose), keep retrying.
    this.rt = setTimeout(() => { if (!this.closed) this.open().catch(() => { if (!this.closed && !this.ws) this.retry(); }); }, ms);
  }
  restream() {
    const old = [...this.streams.values()];
    this.streams.clear();
    for (const s of old) {
      if (s.keep) this.start(s).catch(() => {}); else s.onDrop?.();
    }
  }
  receive(raw) {
    let m; try { m = JSON.parse(raw); } catch { return; }
    const s = this.streams.get(m.req_id);
    const w = this.waiting.get(m.req_id);
    if (w) {
      this.waiting.delete(m.req_id); clearTimeout(w.t);
      if (m.error) { if (s) this.streams.delete(m.req_id); w.reject(new DerivError(tidy(m.error.message), m.error.code)); return; }
      w.resolve(m);
    }
    if (s && !m.error) { if (m.subscription?.id) s.subId = m.subscription.id; s.fn(m); }
  }
  wait(id, ms = 20000) {
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => { this.waiting.delete(id); reject(new DerivError('Deriv took too long to answer.', 'Timeout')); }, ms);
      this.waiting.set(id, { resolve, reject, t });
    });
  }
  async send(req, ms) {
    await this.open();
    const id = ++this.seq;
    const p = this.wait(id, ms);
    this.ws.send(JSON.stringify({ ...req, req_id: id }));
    return p;
  }
  start(s) {
    const id = ++this.seq;
    s.id = id; s.subId = null;
    this.streams.set(id, s);
    const p = this.wait(id);
    this.ws.send(JSON.stringify({ ...s.req, subscribe: 1, req_id: id }));
    return p;
  }
  /** Stream: fn gets every message. keep=true streams resume after a reconnect. */
  async subscribe(req, fn, { keep = true, onDrop } = {}) {
    await this.open();
    const s = { req, fn, keep, onDrop };
    const first = await this.start(s);
    return { first, stop: () => { this.streams.delete(s.id); if (s.subId && this.ws?.readyState === 1) this.send({ forget: s.subId }).catch(() => {}); } };
  }
  close() {
    this.closed = true; clearTimeout(this.rt); clearInterval(this.ping);
    this.streams.clear();
    try { this.ws?.close(); } catch { /* already closed */ }
    this.ws = null; this.set('closed');
  }
}

/**
 * RippleFX's connection to Deriv: a public socket for ticks and prices, plus a trading
 * socket for the signed-in account (opened through a fresh OTP URL on every connect).
 */
export class Deriv {
  constructor() {
    this.pub = new Socket(async () => PUBLIC_WS);
    this.trade = null;
    this.headers = null;
    this.account = null;
    this.pips = {}; // symbol → pip size, learned from tick messages
    this.ticks = {}; // symbol → recent [{epoch, quote}]
    this.listeners = {};
  }
  on(evt, fn) { (this.listeners[evt] ||= new Set()).add(fn); return () => this.listeners[evt].delete(fn); }
  emit(evt, v) { for (const fn of this.listeners[evt] || []) fn(v); }

  /** Live ticks for a symbol. Keeps the last 300 so results can be checked against them. */
  async watchTicks(symbol, fn) {
    const buf = (this.ticks[symbol] ||= []);
    const off = this.on(`tick:${symbol}`, fn);
    if (!this[`sub:${symbol}`]) {
      this[`sub:${symbol}`] = true;
      try {
        const h = await this.pub.send({ ticks_history: symbol, end: 'latest', count: 200, style: 'ticks' });
        if (h.pip_size !== undefined) this.pips[symbol] = Number(h.pip_size);
        const { prices = [], times = [] } = h.history || {};
        prices.forEach((q, i) => buf.push({ epoch: times[i], quote: Number(q) }));
        this.emit(`history:${symbol}`, buf);
      } catch { /* history is optional; the live stream fills the strip */ }
      await this.pub.subscribe({ ticks: symbol }, (m) => {
        if (!m.tick) return;
        if (m.tick.pip_size !== undefined) this.pips[symbol] = Number(m.tick.pip_size);
        const t = { epoch: m.tick.epoch, quote: Number(m.tick.quote) };
        if (buf.length && buf[buf.length - 1].epoch === t.epoch) return;
        buf.push(t); if (buf.length > 300) buf.shift();
        this.emit(`tick:${symbol}`, t);
      });
    }
    return off;
  }
  pip(symbol) { return this.pips[symbol] ?? 2; }

  async useAuth(headers) {
    this.headers = headers;
    return listAccounts(headers);
  }
  async useAccount(account) {
    this.trade?.close();
    this.account = account;
    this.trade = new Socket(() => otpUrl(this.headers, account.account_id), { onState: (s) => this.emit('state', s) });
    await this.trade.open();
    try {
      await this.trade.subscribe({ balance: 1 }, (m) => { if (m.balance) this.emit('balance', { balance: Number(m.balance.balance), currency: m.balance.currency }); });
    } catch { /* balance stream is a nicety; the accounts list already has the balance */ }
  }
  signOut() { this.trade?.close(); this.trade = null; this.headers = null; this.account = null; }

  /** Price a contract. Uses the trading socket when signed in (so prices match your account), else the public one. */
  async quote(p) {
    const sock = this.trade || this.pub;
    const req = { proposal: 1, amount: Number(p.stake), basis: 'stake', contract_type: p.contract_type, currency: p.currency || 'USD', duration: p.duration, duration_unit: p.unit || 't', underlying_symbol: p.symbol };
    if (p.barrier !== null && p.barrier !== undefined) req.barrier = String(p.barrier);
    if (p.selected_tick) req.selected_tick = Number(p.selected_tick);
    const r = await sock.send(req);
    return { payout: Number(r.proposal.payout), ask: Number(r.proposal.ask_price), spot: r.proposal.spot };
  }

  async buy(p) {
    if (!this.trade) throw new DerivError('Sign in to play.', 'SignedOut');
    const parameters = { amount: Number(p.stake), basis: 'stake', contract_type: p.contract_type, currency: p.currency || 'USD', duration: p.duration, duration_unit: p.unit || 't', underlying_symbol: p.symbol };
    if (p.barrier !== null && p.barrier !== undefined) parameters.barrier = String(p.barrier);
    if (p.selected_tick) parameters.selected_tick = Number(p.selected_tick);
    const r = await this.trade.send({ buy: 1, price: Number(p.stake), parameters });
    return r.buy;
  }

  /** Resolves with the settled contract (is_sold = 1). onUpdate sees every open update. */
  settle(contractId, onUpdate = () => {}) {
    const sock = this.trade;
    return new Promise((resolve, reject) => {
      let done = false, handle = null;
      const finish = (poc) => { if (done) return; done = true; handle?.stop(); resolve(poc); };
      const poll = async () => {
        for (let i = 0; i < 90 && !done; i++) {
          try {
            const r = await sock.send({ proposal_open_contract: 1, contract_id: contractId });
            const poc = r.proposal_open_contract;
            if (poc?.is_sold === 1) return finish(poc);
            if (poc) onUpdate(poc);
          } catch { /* try again */ }
          await new Promise((t) => setTimeout(t, 1000));
        }
        if (!done) { done = true; reject(new DerivError('Could not get the result from Deriv. Check History in a moment.', 'Timeout')); }
      };
      sock.subscribe({ proposal_open_contract: 1, contract_id: contractId }, (m) => {
        const poc = m.proposal_open_contract;
        if (!poc || poc.contract_id !== contractId) return;
        if (poc.is_sold === 1) finish(poc); else onUpdate(poc);
      }, { keep: false, onDrop: poll }).then((h) => { handle = h; if (done) h.stop(); }).catch(() => poll());
    });
  }
}

/** The ticks of a settled contract: Deriv's tick_stream if present, else our own recorded ticks between entry and exit. */
export function contractTicks(poc, recorded = []) {
  const ts = Array.isArray(poc.tick_stream) ? poc.tick_stream : [];
  if (ts.length) return ts.map((t) => ({ epoch: Number(t.epoch), quote: Number(t.tick_display_value ?? t.tick ?? t.quote) }));
  const a = Number(poc.entry_spot_time || poc.date_start), b = Number(poc.exit_spot_time || poc.date_expiry);
  if (!a || !b) return [];
  return recorded.filter((t) => t.epoch >= a && t.epoch <= b);
}

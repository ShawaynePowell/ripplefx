// Decima: boot, routing, header, lobby, history, settings, sign-in.
import { setSound, sfx } from './sound.js';
import { h, setSpeed } from './fx.js';
import { Deriv } from './deriv.js';
import * as Auth from './auth.js';
import * as Store from './store.js';
import { fmtMoney, fmtSigned, fmtPct, lastDigit, summarise } from './odds.js';
import { tableScreen } from './table.js';
import { marketName } from './markets.js';
import wheel from './games/wheel.js';
import eggs from './games/eggs.js';
import coin from './games/coin.js';
import reels from './games/reels.js';
import peak from './games/peak.js';
import chests from './games/chests.js';

export const GAMES = [wheel, eggs, coin, reels, peak, chests];

// Local test server only: ?mock=1 on localhost swaps Deriv for tests/mock-deriv.js. Never on a real host.
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
// Only while ?mock=1 is in the address: a plain localhost URL always talks to real Deriv.
sessionStorage.removeItem('decima.mock'); // older builds kept test mode on for the whole tab
const MOCK = LOCAL && new URLSearchParams(location.search).get('mock') === '1';
if (MOCK) { await import('/mock/deriv-mock.js'); Auth.useTestKeys(); Store.useTestKeys(); }

const listeners = new Set();
const app = {
  deriv: new Deriv(),
  settings: Store.loadSettings(),
  accounts: [], account: null, balance: null, history: [],
  mock: MOCK,
  currency() { return app.account?.currency || 'USD'; },
  realAllowed: Store.realAllowed,
  saveSettings() { Store.saveSettings(app.settings); },
  onAccount(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  changed() { for (const fn of listeners) fn(); renderHeader(); },
  recordRound(r) { if (app.account) app.history = Store.addHistory(app.account.account_id, r); },
};
if (LOCAL) window.decima = app; // console access while developing only (its Deriv client holds the sign-in header)

setSpeed(app.settings.speed === 'fast' ? 0.5 : 1);
setSound(app.settings.sound !== false);
app.deriv.on('balance', (b) => { app.balance = b.balance; renderHeader(); });

// ---------- shell ----------
const header = h('header', { class: 'top' });
const view = h('div', { class: 'view' });
const nav = h('nav', { class: 'nav', 'aria-label': 'Main' });
const sheetHost = h('div', { class: 'sheet-host', hidden: true });
const toastHost = h('div', { class: 'toasts', 'aria-live': 'polite' });
document.getElementById('app').append(header, view, nav, sheetHost, toastHost);

const token = () => h('span', { class: 'token', 'aria-hidden': 'true' }, '10');

function renderHeader() {
  const right = app.account
    ? h('button', { class: 'bal', type: 'button', 'aria-label': 'Switch account', onclick: openAccounts },
      h('span', { 'data-balance': '' }, fmtMoney(app.balance ?? app.account.balance, app.currency())),
      h('span', { class: `acct ${app.account.account_type}` }, app.account.account_type === 'real' ? 'Real' : 'Demo'))
    : h('button', { class: 'signin', type: 'button', onclick: openSignIn }, 'Sign in');
  header.replaceChildren(
    h('a', { class: 'mark', href: '#/', 'aria-label': 'Decima tables' }, token(), 'decima'),
    MOCK ? h('span', { class: 'mock-badge', title: 'Using the local test server, not Deriv' }, 'Test') : '',
    right);
}

function renderNav(route) {
  const item = (href, label, icon, on) => h('a', { href, class: on ? 'on' : '', 'aria-current': on ? 'page' : null }, h('span', { class: `ico ${icon}`, 'aria-hidden': 'true' }), label);
  nav.replaceChildren(
    item('#/', 'Tables', 'i-tables', route === 'lobby'),
    item('#/history', 'History', 'i-history', route === 'history'),
    item('#/settings', 'Settings', 'i-settings', route === 'settings'));
}

// ---------- sheets & toasts ----------
let sheetClose = null;
app.openSheet = (title, body) => {
  const close = h('button', { class: 'x', type: 'button', 'aria-label': 'Close', onclick: () => app.closeSheet() }, '×');
  const panel = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('div', { class: 'grab' }), h('div', { class: 'sheet-head' }, h('h2', {}, title), close), body);
  sheetHost.replaceChildren(h('div', { class: 'scrim', onclick: () => app.closeSheet() }), panel);
  sheetHost.hidden = false;
  requestAnimationFrame(() => sheetHost.classList.add('open'));
  const onKey = (e) => { if (e.key === 'Escape') app.closeSheet(); };
  document.addEventListener('keydown', onKey);
  sheetClose = () => document.removeEventListener('keydown', onKey);
  panel.querySelector('input, button:not(.x)')?.focus();
};
app.closeSheet = () => {
  sheetHost.classList.remove('open'); sheetClose?.(); sheetClose = null;
  setTimeout(() => { if (!sheetHost.classList.contains('open')) { sheetHost.hidden = true; sheetHost.replaceChildren(); } }, 220);
};
app.toast = (msg, kind = '') => {
  if (!msg) return;
  const t = h('div', { class: `toast ${kind}` }, msg);
  toastHost.append(t);
  const ms = kind === 'err' ? 9000 : 3600; // errors stay long enough to read
  setTimeout(() => t.classList.add('out'), ms);
  setTimeout(() => t.remove(), ms + 400);
};

// ---------- sign-in ----------
function openSignIn() {
  const clientId = app.settings.clientId || (MOCK ? 'mock-client' : '');
  const oauthBtn = h('button', { class: 'play', type: 'button', disabled: !clientId, onclick: () => startOAuth(false) }, 'Sign in with Deriv');
  const signup = h('button', { class: 'ghost', type: 'button', disabled: !clientId, onclick: () => startOAuth(true) }, 'Create a Deriv account');
  const need = clientId ? null : h('p', { class: 'warn' }, 'Add your Deriv app ID in Settings first. Register the app at Deriv with this redirect address: ', h('code', {}, Auth.redirectUri()));
  const pat = h('form', { class: 'pat' },
    h('p', { class: 'sub' }, 'Or use a Deriv API token. It stays in this browser tab only and is gone when you close it.'),
    h('label', { class: 'field' }, h('small', {}, 'API token'), h('input', { name: 'token', type: 'password', autocomplete: 'off', required: true })),
    h('label', { class: 'field' }, h('small', {}, 'App ID'), h('input', { name: 'appId', inputmode: 'numeric', required: true, value: app.settings.patAppId || '' })),
    h('button', { class: 'ghost', type: 'submit' }, 'Sign in with token'));
  pat.addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(pat));
    app.settings.patAppId = v.appId; app.saveSettings();
    Auth.usePat(v.token, v.appId);
    app.closeSheet();
    await connect();
  });
  app.openSheet('Sign in', h('div', { class: 'signin-sheet' },
    h('p', { class: 'sub' }, 'Decima plays with your own Deriv account. Your demo account opens first; real money stays off until you turn it on.'),
    oauthBtn, signup, need, h('hr'), pat));
}
app.openSignIn = openSignIn;

async function startOAuth(signupFlow) {
  const clientId = app.settings.clientId || (MOCK ? 'mock-client' : '');
  await Auth.startOAuth({ clientId, signup: signupFlow, ...(MOCK ? { authorizeUrl: '/mock/authorize.html' } : {}) });
}

async function connect() {
  const auth = Auth.currentAuth();
  if (!auth) return;
  try {
    const accounts = await app.deriv.useAuth(Auth.headersFor(auth));
    app.accounts = accounts.filter((a) => a.status !== 'disabled');
    if (!app.accounts.length) throw new Error('Deriv returned no trading accounts for this sign-in.');
    const savedId = sessionStorage.getItem(MOCK ? 'decima.test.account' : 'decima.account');
    const pick = app.accounts.find((a) => a.account_id === savedId) || app.accounts.find((a) => a.account_type === 'demo') || app.accounts[0];
    await useAccount(pick);
  } catch (e) {
    if (e.status === 401) {
      Auth.signOut();
      const how = auth.kind === 'pat'
        ? ' Check the token is copied in full, has the Trade scope, and that the app ID is the one you use with it.'
        : ' Sign in again.';
      app.toast(`Deriv refused this sign-in: ${e.message.replace(/\.$/, '')}.${how}`, 'err');
      app.changed(); route();
      return;
    }
    app.toast(e.message, 'err');
  }
}

async function useAccount(acct) {
  app.account = acct; app.balance = Number(acct.balance);
  sessionStorage.setItem(MOCK ? 'decima.test.account' : 'decima.account', acct.account_id);
  app.history = Store.loadHistory(acct.account_id);
  app.changed();
  try { await app.deriv.useAccount(acct); } catch (e) { app.toast(`Could not open trading on this account: ${e.message}`, 'err'); }
  app.changed();
  route();
}

function openAccounts() {
  const list = h('div', { class: 'accounts' }, app.accounts.map((a) => h('button', {
    type: 'button', class: `acct-row ${a.account_id === app.account?.account_id ? 'on' : ''}`, 'data-account': a.account_type,
    onclick: () => { app.closeSheet(); if (a.account_id !== app.account?.account_id) useAccount(a); },
  }, h('span', { class: `acct ${a.account_type}` }, a.account_type === 'real' ? 'Real' : 'Demo'),
  h('b', {}, fmtMoney(a.account_id === app.account?.account_id ? app.balance : a.balance, a.currency)),
  h('small', {}, a.account_type === 'real' && !app.realAllowed() ? 'Real-money play is off' : a.account_id))));
  app.openSheet('Your accounts', h('div', {}, list,
    h('button', { class: 'ghost', type: 'button', onclick: () => { app.closeSheet(); signOut(); } }, 'Sign out')));
}

function signOut() {
  Auth.signOut(); app.deriv.signOut();
  app.account = null; app.accounts = []; app.balance = null;
  sessionStorage.removeItem(MOCK ? 'decima.test.account' : 'decima.account');
  app.changed(); route();
}

// ---------- lobby ----------
const ART = {
  wheel: `<svg viewBox="-100 -100 200 200">${Array.from({ length: 10 }, (_, i) => { const a0 = (i * 36 - 108) * Math.PI / 180, a1 = (i * 36 - 72) * Math.PI / 180, am = (i * 36 - 90) * Math.PI / 180; return `<path d="M0 0 L${96 * Math.cos(a0)} ${96 * Math.sin(a0)} A96 96 0 0 1 ${96 * Math.cos(a1)} ${96 * Math.sin(a1)} Z" class="${i % 2 ? 'p' : 'q'}"/><text x="${70 * Math.cos(am)}" y="${70 * Math.sin(am) + 6}" transform="rotate(${i * 36} ${70 * Math.cos(am)} ${70 * Math.sin(am)})">${i}</text>`; }).join('')}</svg>`,
  eggs: '<svg viewBox="0 0 110 110"><ellipse cx="44" cy="62" rx="26" ry="34" class="e1"/><ellipse cx="78" cy="48" rx="22" ry="29" class="e2"/><path d="M57 44 l6 6 l5 -7 l6 6 l5 -6 l6 6 l5 -5" class="crack"/></svg>',
  coin: '<svg viewBox="0 0 86 86"><ellipse cx="45" cy="43" rx="30" ry="38" class="c1"/><ellipse cx="39" cy="43" rx="30" ry="38" class="c2"/><text x="39" y="55">2</text></svg>',
  reels: '<div class="mini-reels"><span>4</span><span>9</span><span>1</span><span>6</span><span class="last">8</span></div>',
  peak: '<svg viewBox="0 0 150 100"><rect x="8" y="58" width="20" height="36" rx="5" class="c"/><rect x="36" y="30" width="20" height="64" rx="5" class="c top"/><rect x="64" y="66" width="20" height="28" rx="5" class="c"/><rect x="92" y="46" width="20" height="48" rx="5" class="c"/><rect x="120" y="70" width="20" height="24" rx="5" class="c"/><path d="M36 22 L36 12 L41 17 L46 8 L51 17 L56 12 L56 22 Z" class="crown"/></svg>',
  chests: '<svg viewBox="0 0 120 100"><circle cx="70" cy="40" r="26" class="shine"/><path d="M40 46 C40 30 52 26 70 26 C88 26 100 30 100 46 Z" class="lid" transform="rotate(-24 40 46) translate(-4 -10)"/><rect x="40" y="46" width="60" height="38" rx="5" class="box"/><circle cx="70" cy="44" r="12" class="coin"/><rect x="66" y="46" width="8" height="38" class="strap"/></svg>',
};

let lobbyOff = null;
function lobby() {
  const sym = '1HZ100V';
  const price = h('div', { class: 'price' }, h('span', { class: 'head' }, '—'), h('span', { class: 'last' }, ''));
  const strip = h('div', { class: 'strip', 'aria-label': 'Last ten digits' });
  const live = h('section', { class: 'live', 'aria-label': 'Live last digit' },
    h('div', { class: 'mkt' }, h('span', {}, marketName(sym).replace('Vol', 'Volatility')), h('span', { class: 'live-dot' }, 'live')),
    price, strip,
    h('p', { class: 'note' }, 'Every table settles on the last digit of a real Deriv price like this one. Green tiles were even.'));
  const paint = () => {
    const buf = app.deriv.ticks[sym] || [], pip = app.deriv.pip(sym);
    const t = buf[buf.length - 1];
    if (!t) return;
    const s = Number(t.quote).toFixed(pip);
    price.firstChild.textContent = Number(s.slice(0, -1)).toLocaleString('en-US', { minimumFractionDigits: pip - 1, maximumFractionDigits: pip - 1 }) + (pip === 1 ? '.' : '');
    const lastEl = price.lastChild;
    lastEl.textContent = s.slice(-1);
    lastEl.classList.remove('pop'); void lastEl.offsetWidth; lastEl.classList.add('pop');
    strip.replaceChildren(...buf.slice(-10).map((x, i, a) => { const d = lastDigit(x.quote, pip); return h('span', { class: `${d % 2 ? '' : 'e'} ${i === a.length - 1 ? 'now' : ''}` }, String(d)); }));
  };
  lobbyOff?.();
  app.deriv.watchTicks(sym, paint).then((off) => { lobbyOff = off; paint(); }).catch(() => { price.firstChild.textContent = 'No live prices right now'; });

  const tiles = h('div', { class: 'games' }, GAMES.map((g, i) => h('a', {
    class: `game g-${g.id} tone-${g.tone} ${i === 0 || i === 3 ? 'wide' : ''}`, href: `#/t/${g.id}`, 'data-game': g.id,
  }, h('div', { class: 'art', html: ART[g.id] }), h('h3', {}, g.name), h('p', { class: 'k' }, g.short))));

  return h('main', { class: 'screen lobby' }, live,
    h('div', { class: 'sec' }, h('h2', {}, 'Tables'), h('a', { href: '#/odds' }, 'How the odds work')),
    tiles,
    h('p', { class: 'fine' }, 'Each table is an animation over one real Deriv contract. No table has an edge: on average Deriv keeps a small share of every stake.'));
}

// ---------- history ----------
function historyScreen() {
  if (!app.account) return h('main', { class: 'screen history' }, h('h1', {}, 'History'), h('div', { class: 'empty' }, h('p', {}, 'Sign in to see the rounds you play.'), h('button', { class: 'play', type: 'button', onclick: openSignIn }, 'Sign in')));
  const list = app.history;
  const s = summarise(list);
  const cur = app.currency();
  const stats = h('div', { class: 'stats' },
    h('div', {}, h('b', {}, String(s.n)), h('span', {}, 'rounds')),
    h('div', {}, h('b', {}, s.n ? fmtPct(s.winRate) : '–'), h('span', {}, 'won')),
    h('div', {}, h('b', { class: s.net < 0 ? 'neg' : s.net > 0 ? 'pos' : '' }, fmtSigned(s.net, cur)), h('span', {}, 'net result')),
    h('div', {}, h('b', {}, fmtMoney(s.staked, cur)), h('span', {}, 'staked')));
  const exp = s.n ? h('p', { class: 'cost' }, 'Deriv\'s average cut on these rounds: ', h('b', {}, fmtMoney(-s.expected, cur)), '. Your actual result differs from it by luck.') : null;
  const rows = list.length ? h('ol', { class: 'rounds' }, list.map((r) => h('li', { class: r.status, 'data-id': r.id },
    h('span', { class: 'dg' }, r.exitDigit ?? '·'),
    h('div', { class: 'what' }, h('b', {}, r.gameName), h('small', {}, `${r.label}, ${marketName(r.symbol)}, ${new Date(r.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`)),
    h('div', { class: 'money' }, h('b', {}, fmtSigned(r.profit, cur)), h('small', {}, `stake ${fmtMoney(r.stake, cur)}`)))))
    : h('div', { class: 'empty' }, h('p', {}, 'No rounds on this account yet. Pick a table to play.'), h('a', { class: 'play', href: '#/' }, 'See the tables'));
  return h('main', { class: 'screen history' }, h('h1', {}, 'History'),
    h('p', { class: 'sub' }, `${app.account.account_type === 'real' ? 'Real' : 'Demo'} account ${app.account.account_id}. Rounds played in Decima on this device.`),
    stats, exp, rows);
}

// ---------- settings ----------
function settingsScreen() {
  const S = app.settings;
  const sec = (title, ...kids) => h('section', { class: 'set' }, h('h2', {}, title), ...kids);
  const realSwitch = h('button', { class: `switch ${app.realAllowed() ? 'on' : ''}`, type: 'button', role: 'switch', 'aria-checked': String(app.realAllowed()), 'aria-label': 'Allow real-money play', onclick: toggleReal });
  function toggleReal() {
    if (app.realAllowed()) { Store.setRealAllowed(false); app.changed(); route(); app.toast('Real-money play is off.'); return; }
    const ok = h('button', { class: 'danger', type: 'button', onclick: () => { Store.setRealAllowed(true); app.closeSheet(); app.changed(); route(); app.toast('Real-money play is on for this tab.'); } }, 'Turn on real money');
    app.openSheet('Play with real money?', h('div', {},
      h('p', {}, 'Every Decima table loses a little on average: Deriv keeps from about $1.36 of every $100 on the cheapest digit bets to around $6 on Peak Race; each table shows its own figure. Wins are luck, not skill, and no bot changes that.'),
      h('p', {}, 'Only stake money you are fine losing. This switch turns itself off when you close the tab.'),
      ok, h('button', { class: 'ghost', type: 'button', onclick: () => app.closeSheet() }, 'Keep it off')));
  }
  const soundSwitch = h('button', { class: `switch ${S.sound !== false ? 'on' : ''}`, type: 'button', role: 'switch', 'aria-checked': String(S.sound !== false), 'aria-label': 'Table sounds', onclick: () => {
    S.sound = S.sound === false; app.saveSettings(); setSound(S.sound); route(); if (S.sound) sfx('tap');
  } });
  const speed = h('div', { class: 'seg' }, ['normal', 'fast'].map((v) => h('button', {
    type: 'button', class: S.speed === v ? 'on' : '', onclick: () => { S.speed = v; app.saveSettings(); setSpeed(v === 'fast' ? 0.5 : 1); route(); },
  }, v === 'fast' ? 'Fast' : 'Normal')));
  const appForm = h('form', { class: 'app-form' },
    h('label', { class: 'field' }, h('small', {}, 'Deriv app ID (OAuth client ID)'), h('input', { name: 'clientId', value: S.clientId, autocomplete: 'off', placeholder: 'from Deriv’s registered apps' })),
    h('label', { class: 'field' }, h('small', {}, 'Token relay URL (optional)'), h('input', { name: 'relayUrl', value: S.relayUrl, autocomplete: 'off', placeholder: 'https://…/oauth2/token' })),
    h('p', { class: 'sub' }, 'Register this redirect address with Deriv: ', h('code', {}, Auth.redirectUri()), '. A relay is only needed if Deriv refuses to finish sign-in from the browser.'),
    h('button', { class: 'ghost', type: 'submit' }, 'Save'));
  appForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(appForm));
    S.clientId = v.clientId.trim(); S.relayUrl = v.relayUrl.trim(); app.saveSettings(); app.toast('Saved.');
  });
  return h('main', { class: 'screen settings' }, h('h1', {}, 'Settings'),
    sec('Account', app.account
      ? h('div', { class: 'row-line' }, h('div', {}, h('b', {}, app.account.account_type === 'real' ? 'Real account' : 'Demo account'), h('small', {}, app.account.account_id)),
        h('button', { class: 'ghost sm', type: 'button', onclick: openAccounts }, 'Switch'))
      : h('div', { class: 'row-line' }, h('div', {}, h('b', {}, 'Not signed in'), h('small', {}, 'Odds and live prices work without signing in.')), h('button', { class: 'ghost sm', type: 'button', onclick: openSignIn }, 'Sign in')),
    app.account ? h('button', { class: 'ghost', type: 'button', onclick: signOut }, 'Sign out') : null),
    sec('Real money', h('div', { class: 'row-line' }, h('div', {}, h('b', {}, 'Allow real-money play'), h('small', {}, 'Off by default. Turns off again when you close this tab.')), realSwitch)),
    sec('Animations', speed),
    sec('Sound', h('div', { class: 'row-line' }, h('div', {}, h('b', {}, 'Table sounds'), h('small', {}, 'Spins, flips, cracks, and a chime when Deriv settles a win.')), soundSwitch)),
    sec('Deriv app', appForm),
    app.account ? sec('History', h('button', { class: 'ghost', type: 'button', onclick: () => { Store.clearHistory(app.account.account_id); app.history = []; app.toast('History cleared for this account.'); } }, 'Clear history for this account')) : null,
    sec('Honesty', h('p', { class: 'sub' }, 'Decima has no simulated or practice-real mode and never invents a result: every animation lands on Deriv\'s settled contract.'), h('a', { class: 'ghost', href: '#/odds' }, 'How the odds work')));
}

// ---------- odds explainer ----------
function oddsScreen() {
  const rows = [
    ['Over/Under Wheel', 'Digit Over / Under', 'Count the winning digits: Over 5 wins on 6, 7, 8, 9, so 40%.'],
    ['Golden Eggs', 'Digit Matches / Differs', 'Matches wins on 1 digit (10%), Differs on 9 (90%).'],
    ['Coin Toss', 'Digit Even / Odd', '5 digits each: 50%.'],
    ['Five Reels', 'Digit Over / Under, 5 ticks', 'Only the exit tick counts, so the same as the wheel.'],
    ['Peak Race', 'High / Low Ticks, 5 ticks', 'Roughly 1 in 5, a bit more for the first and last tick. We price all five picks and show the fair split.'],
    ['Treasure Chests', 'Digit Matches / Differs', 'Matches wins on 1 digit (10%), Differs on 9 (90%).'],
  ];
  return h('main', { class: 'screen odds-page' },
    h('a', { class: 'back', href: '#/', 'aria-label': 'Back to tables' }, '‹'),
    h('h1', {}, 'How the odds work'),
    h('p', {}, 'Each table buys one real Deriv contract with your stake. Deriv decides the result from its own price feed; the animation only shows it.'),
    h('dl', { class: 'terms' },
      h('dt', {}, 'Win chance'), h('dd', {}, 'How often the contract wins. Exact for digit tables, because each last digit is equally likely.'),
      h('dt', {}, 'Payout'), h('dd', {}, 'What Deriv pays back on a win, as a multiple of your stake, live from Deriv.'),
      h('dt', {}, 'Break-even'), h('dd', {}, 'The win rate you would need just to get your money back: stake ÷ payout. It is always a little higher than the real win chance.'),
      h('dt', {}, 'Deriv keeps'), h('dd', {}, 'The average amount lost per round: stake − win chance × payout. Over many rounds, results drift toward this.')),
    h('table', { class: 'map' }, h('thead', {}, h('tr', {}, h('th', {}, 'Table'), h('th', {}, 'Deriv contract'), h('th', {}, 'Win chance'))),
      h('tbody', {}, rows.map(([a, b, c]) => h('tr', {}, h('td', {}, a), h('td', {}, b), h('td', {}, c))))),
    h('p', { class: 'fine' }, 'Testing on real Deriv history found no strategy, pattern or bot that beats these margins. Auto-play only repeats rounds faster; stop-loss and take-profit limit how long it runs, not the odds.'));
}

// ---------- router ----------
let current = null;
function route() {
  const hash = location.hash || '#/';
  current?.cleanup?.();
  let screen, name;
  const m = hash.match(/^#\/t\/(\w+)/);
  if (m && GAMES.find((g) => g.id === m[1])) { screen = tableScreen(app, GAMES.find((g) => g.id === m[1])); name = 'table'; }
  else if (hash.startsWith('#/history')) { screen = historyScreen(); name = 'history'; }
  else if (hash.startsWith('#/settings')) { screen = settingsScreen(); name = 'settings'; }
  else if (hash.startsWith('#/odds')) { screen = oddsScreen(); name = 'odds'; }
  else { screen = lobby(); name = 'lobby'; }
  if (name !== 'lobby') { lobbyOff?.(); lobbyOff = null; }
  current = screen;
  document.body.dataset.route = name;
  view.replaceChildren(screen);
  view.scrollTop = 0; window.scrollTo(0, 0);
  renderNav(name);
}
addEventListener('hashchange', route);

// ---------- boot ----------
renderHeader();
route();
try {
  await Auth.finishOAuth({ relayUrl: app.settings.relayUrl });
} catch (e) { app.toast(e.message, 'err'); }
await connect();

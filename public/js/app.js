// RippleFX: boot, routing, header, lobby, history, settings, sign-in.
if (window.RIPPLEFX_FRAMED) throw new Error('RippleFX does not run inside another site.'); // see guard.js
import { ns, SANDBOX } from './ns.js';
import { DERIV_APP_ID } from './config.js';
import { setSound, sfx } from './sound.js';
import { h, setSpeed } from './fx.js';
import { Deriv } from './deriv.js';
import * as Auth from './auth.js';
import * as Store from './store.js';
import { fmtMoney, fmtSigned, fmtPct, lastDigit, summarise } from './odds.js';
import { tableScreen } from './table.js';
import { marketName } from './markets.js';
import { lounge } from './lounge.js';
import wheel from './games/wheel.js';
import eggs from './games/furlong.js';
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
const sheetHost = h('div', { class: 'sheet-host', hidden: true });
const toastHost = h('div', { class: 'toasts', 'aria-live': 'polite' });
document.getElementById('app').append(header, view, sheetHost, toastHost);

// Brand mark: a drop and two ripples.
const token = () => h('span', { class: 'token', 'aria-hidden': 'true', html: '<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="14" class="r2"/><circle cx="16" cy="16" r="9" class="r1"/><circle cx="16" cy="16" r="4.5" class="dr"/></svg>' });

function renderHeader() {
  const right = app.account
    ? h('button', { class: 'bal', type: 'button', 'aria-label': 'Switch account', onclick: openAccounts },
      h('span', { 'data-balance': '' }, fmtMoney(app.balance ?? app.account.balance, app.currency())),
      h('span', { class: `acct ${app.account.account_type}` }, app.account.account_type === 'real' ? 'Real' : 'Demo'))
    : h('button', { class: 'signin', type: 'button', onclick: openSignIn }, 'Sign in');
  header.replaceChildren(
    h('a', { class: 'mark', href: '#/', 'aria-label': 'RippleFX lounge' }, token(), h('span', { class: 'word' }, 'Ripple', h('b', {}, 'FX'))),
    MOCK ? h('span', { class: 'mock-badge', title: 'Using the local test server, not Deriv' }, 'Test') : '',
    SANDBOX ? h('span', { class: 'sandbox-badge', title: 'Sandbox site: changes are tested here before going live. Settings and sign-in are kept apart from the live site.' }, 'Sandbox') : '',
    right, menuButton);
}

// Main menu: a button at the top right opens Lounge, History and Settings.
let currentRoute = 'lobby';
const menuButton = h('button', { class: 'menu-btn', type: 'button', 'aria-label': 'Menu', 'aria-haspopup': 'true', 'aria-expanded': 'false', onclick: (e) => { e.stopPropagation(); toggleMenu(); } },
  h('span', { class: 'burger', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')));
const menu = h('nav', { class: 'menu', 'aria-label': 'Main', hidden: true });
document.getElementById('app').append(menu);
function closeMenu() { menu.hidden = true; menuButton.setAttribute('aria-expanded', 'false'); }
function toggleMenu() {
  if (!menu.hidden) return closeMenu();
  const item = (href, label, icon, on) => h('a', { href, class: on ? 'on' : '', 'aria-current': on ? 'page' : null, onclick: closeMenu }, h('span', { class: `ico ${icon}`, 'aria-hidden': 'true' }), label);
  menu.replaceChildren(
    item('#/', 'Lounge', 'i-tables', currentRoute === 'lobby'),
    item('#/history', 'History', 'i-history', currentRoute === 'history'),
    item('#/settings', 'Settings', 'i-settings', currentRoute === 'settings'));
  menu.hidden = false; menuButton.setAttribute('aria-expanded', 'true');
  menu.querySelector('a')?.focus();
}
document.addEventListener('click', (e) => { if (!menu.hidden && !menu.contains(e.target)) closeMenu(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { closeMenu(); menuButton.focus(); } });
function renderNav(route) { currentRoute = route; closeMenu(); }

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
  const clientId = app.settings.clientId || (MOCK ? 'mock-client' : DERIV_APP_ID);
  const oauthBtn = h('button', { class: 'play', type: 'button', disabled: !clientId, onclick: () => startOAuth(false) }, 'Sign in with Deriv');
  const signup = h('button', { class: 'ghost', type: 'button', disabled: !clientId, onclick: () => startOAuth(true) }, 'Create a Deriv account');
  const need = clientId ? null : h('p', { class: 'warn' }, 'Add your Deriv app ID in Settings first. Register the app at Deriv with this redirect address: ', h('code', {}, Auth.redirectUri()));
  const pat = h('form', { class: 'pat' },
    h('p', { class: 'sub' }, 'Or use a Deriv API token. It stays in this browser tab only and is gone when you close it.'),
    h('label', { class: 'field' }, h('small', {}, 'API token'), h('input', { name: 'token', type: 'password', autocomplete: 'off', required: true })),
    h('label', { class: 'field' }, h('small', {}, 'App ID'), h('input', { name: 'appId', inputmode: 'numeric', required: true, value: app.settings.patAppId || DERIV_APP_ID })),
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
    h('p', { class: 'sub' }, 'RippleFX trades with your own Deriv account. Your demo account opens first; real money stays off until you turn it on.'),
    oauthBtn, signup, need, h('hr'), pat));
}
app.openSignIn = openSignIn;

async function startOAuth(signupFlow) {
  const clientId = app.settings.clientId || (MOCK ? 'mock-client' : DERIV_APP_ID);
  await Auth.startOAuth({ clientId, signup: signupFlow, ...(MOCK ? { authorizeUrl: '/mock/authorize.html' } : {}) });
}

async function connect() {
  const auth = Auth.currentAuth();
  if (!auth) return;
  try {
    const accounts = await app.deriv.useAuth(Auth.headersFor(auth));
    app.accounts = accounts.filter((a) => a.status !== 'disabled');
    if (!app.accounts.length) throw new Error('Deriv returned no trading accounts for this sign-in.');
    const savedId = sessionStorage.getItem(ns(MOCK ? 'decima.test.account' : 'decima.account'));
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
  sessionStorage.removeItem(ns(MOCK ? 'decima.test.account' : 'decima.account'));
  app.changed(); route();
}

// ---------- lounge (home) ----------
const lobby = () => lounge(app, GAMES);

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
  const clear = list.length ? h('button', { class: 'ghost clear-history', type: 'button', onclick: confirmClear }, 'Clear history') : null;
  function confirmClear() {
    const yes = h('button', { class: 'danger', type: 'button', onclick: () => { Store.clearHistory(app.account.account_id); app.history = []; app.closeSheet(); route(); app.toast('History cleared.'); } }, `Clear ${list.length} round${list.length === 1 ? '' : 's'}`);
    app.openSheet('Clear your history?', h('div', {},
      h('p', {}, `This removes ${list.length === 1 ? 'the 1 round' : `all ${list.length} rounds`} recorded in RippleFX for account ${app.account.account_id} on this device. It can't be undone. Your trades and balance at Deriv are not affected.`),
      h('div', { class: 'row-btns' }, h('button', { class: 'ghost', type: 'button', onclick: () => app.closeSheet() }, 'Keep it'), yes)));
  }
  return h('main', { class: 'screen history' }, h('div', { class: 'history-head' }, h('h1', {}, 'History'), clear),
    h('p', { class: 'sub' }, `${app.account.account_type === 'real' ? 'Real' : 'Demo'} account ${app.account.account_id}. Rounds played in RippleFX on this device.`),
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
      h('p', {}, 'Every RippleFX bot loses a little on average: Deriv keeps from about $1.36 of every $100 on the cheapest digit bets to around $6 on Trade Winds; each table shows its own figure. Wins are luck, not skill, and no bot changes that.'),
      h('p', {}, 'Only stake money you are fine losing. This switch turns itself off when you close the tab.'),
      ok, h('button', { class: 'ghost', type: 'button', onclick: () => app.closeSheet() }, 'Keep it off')));
  }
  const soundSwitch = h('button', { class: `switch ${S.sound !== false ? 'on' : ''}`, type: 'button', role: 'switch', 'aria-checked': String(S.sound !== false), 'aria-label': 'Table sounds', onclick: () => {
    S.sound = S.sound === false; app.saveSettings(); setSound(S.sound); route(); if (S.sound) sfx('tap');
  } });
  const adminSwitch = h('button', { class: `switch ${S.admin ? 'on' : ''}`, type: 'button', role: 'switch', 'aria-checked': String(!!S.admin), 'aria-label': 'Admin tools', onclick: () => {
    S.admin = !S.admin; app.saveSettings(); route();
  } });
  const speed = h('div', { class: 'seg' }, ['normal', 'fast'].map((v) => h('button', {
    type: 'button', class: S.speed === v ? 'on' : '', onclick: () => { S.speed = v; app.saveSettings(); setSpeed(v === 'fast' ? 0.5 : 1); route(); },
  }, v === 'fast' ? 'Fast' : 'Normal')));
  const appForm = h('form', { class: 'app-form' },
    h('label', { class: 'field' }, h('small', {}, 'Deriv app ID (OAuth client ID)'), h('input', { name: 'clientId', value: S.clientId, autocomplete: 'off', placeholder: DERIV_APP_ID ? `built in: ${DERIV_APP_ID}` : 'from Deriv’s registered apps' })),
    h('label', { class: 'field' }, h('small', {}, 'Token relay URL (optional)'), h('input', { name: 'relayUrl', value: S.relayUrl, autocomplete: 'off', placeholder: 'https://…/oauth2/token' })),
    h('p', { class: 'sub' }, 'Register this redirect address with Deriv: ', h('code', {}, Auth.redirectUri()), '. A relay is only needed if Deriv refuses to finish sign-in from the browser.'),
    h('button', { class: 'ghost', type: 'submit' }, 'Save'));
  appForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(appForm));
    const relay = v.relayUrl.trim();
    if (relay && !Auth.safeRelay(relay)) { app.toast('The token relay must be a secure https:// address.'); return; }
    S.clientId = v.clientId.trim(); S.relayUrl = relay; app.saveSettings(); app.toast('Saved.');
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
    sec('Admin', h('div', { class: 'row-line' }, h('div', {}, h('b', {}, 'Admin tools'), h('small', {}, 'Shows the Admin button on Sunset Spin: auto-trades until you stop it, two spins per pick. This only hides the button; it is not a lock.')), adminSwitch)),
    sec('Honesty', h('p', { class: 'sub' }, 'RippleFX has no simulated or practice-real mode and never invents a result: every animation lands on Deriv\'s settled contract.'), h('a', { class: 'ghost', href: '#/odds' }, 'How the odds work')));
}

// ---------- odds explainer ----------
function oddsScreen() {
  const rows = [
    ['Sunset Spin (wheel)', 'Digit Over / Under', 'Count the winning digits: Over 5 wins on 6, 7, 8, 9, so 40%.'],
    ['Kingston Derby (horse race)', 'Digit Matches / Differs', 'Matches wins on 1 digit (10%), Differs on 9 (90%).'],
    ['Island Kick (penalty shootout)', 'Digit Even / Odd', '5 digits each: 50%.'],
    ['Reggae Rollers (bowling)', 'Digit Over / Under, 5 ticks', 'Only the exit tick counts, so the same as Sunset Spin.'],
    ['Trade Winds (balloons)', 'High / Low Ticks, 5 ticks', 'Roughly 1 in 5, a bit more for the first and last tick. We price all five picks and show the fair split.'],
    ['Pirate’s Vault (safe)', 'Digit Matches / Differs', 'Matches wins on 1 digit (10%), Differs on 9 (90%).'],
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

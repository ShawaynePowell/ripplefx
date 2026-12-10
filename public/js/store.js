// Saved settings and round history (localStorage). No tokens here: those stay in sessionStorage (auth.js).
import { ns } from './ns.js';

const SETTINGS = ns('decima.settings');
const HISTORY = ns('decima.history.');
// sessionStorage: real-money play resets to off in every new tab. The local test server uses its own key,
// so turning it on there never carries over to real Deriv in the same tab.
let REAL = ns('decima.realAllowed');
export const useTestKeys = () => { REAL = ns('decima.test.realAllowed'); };

const defaults = { clientId: '', relayUrl: '', speed: 'normal', sound: true, admin: false, markets: {}, picks: {}, stakes: {} };

export function loadSettings() {
  try { return { ...defaults, ...JSON.parse(localStorage.getItem(SETTINGS) || '{}') }; } catch { return { ...defaults }; }
}
export function saveSettings(s) { localStorage.setItem(SETTINGS, JSON.stringify(s)); }

export function loadHistory(accountId) {
  if (!accountId) return [];
  try { return JSON.parse(localStorage.getItem(HISTORY + accountId) || '[]'); } catch { return []; }
}
export function addHistory(accountId, round) {
  const list = loadHistory(accountId);
  list.unshift(round);
  localStorage.setItem(HISTORY + accountId, JSON.stringify(list.slice(0, 500)));
  return list;
}
export function clearHistory(accountId) { localStorage.removeItem(HISTORY + accountId); }

export const realAllowed = () => sessionStorage.getItem(REAL) === 'yes';
export const setRealAllowed = (on) => (on ? sessionStorage.setItem(REAL, 'yes') : sessionStorage.removeItem(REAL));

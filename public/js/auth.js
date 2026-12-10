// Sign-in with Deriv: OAuth 2.0 authorization code + PKCE (auth.deriv.com), or an API token as a fallback.
// The token lives in sessionStorage only: never localStorage, files, logs or URLs.
import { ns } from './ns.js';

let AUTH_KEY = ns('decima.auth');
/** The local test server keeps its sign-in apart from real Deriv's. */
export const useTestKeys = () => { AUTH_KEY = ns('decima.test.auth'); };
const PKCE_KEY = ns('decima.pkce');
export const AUTH_BASE = 'https://auth.deriv.com/oauth2';

const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = (n) => b64url(crypto.getRandomValues(new Uint8Array(n)));

export async function pkcePair() {
  const verifier = random(48); // 64 characters, inside PKCE's 43–128
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  return { verifier, challenge };
}

// Deriv sends people back to exactly one registered address: the shared return page auth/ at the top of
// the site (…/ripplefx/auth/). Live (…/ripplefx/) and sandbox (…/ripplefx/sandbox/) both use it.
const siteBase = () => location.pathname.replace(/sandbox\/.*$/, '').replace(/[^/]*$/, '');
export const redirectUri = () => `${location.origin}${siteBase()}auth/`;

/** Send the browser to Deriv's sign-in page. */
export async function startOAuth({ clientId, authorizeUrl = `${AUTH_BASE}/auth`, signup = false }) {
  const { verifier, challenge } = await pkcePair();
  const state = random(16);
  // `home` is where the return page sends you back to (this site, with ?mock=1 kept on localhost).
  sessionStorage.setItem(PKCE_KEY, JSON.stringify({ verifier, state, clientId, redirect: redirectUri(), home: location.origin + location.pathname + location.search }));
  const q = new URLSearchParams({
    response_type: 'code', client_id: clientId, redirect_uri: redirectUri(), scope: 'trade',
    state, code_challenge: challenge, code_challenge_method: 'S256',
  });
  if (signup) q.set('prompt', 'registration');
  location.assign(`${authorizeUrl}?${q}`);
}

/**
 * If the page was opened by Deriv's redirect (?code=…&state=…), swap the code for a token.
 * Deriv's guide prefers doing this from a server; RippleFX has none, so it tries the browser first
 * and, if Deriv refuses that, uses the token relay set in Settings.
 */
/** A token relay must be https (http only for a relay on this computer, for testing). */
export function safeRelay(u) {
  try { const x = new URL(u); return x.protocol === 'https:' || (x.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(x.hostname)); } catch { return false; }
}

export async function finishOAuth({ tokenUrl = `${AUTH_BASE}/token`, relayUrl = '' } = {}) {
  if (relayUrl && !safeRelay(relayUrl)) relayUrl = ''; // never send the sign-in code to an insecure address
  const url = new URL(location.href);
  const code = url.searchParams.get('code'), state = url.searchParams.get('state'), err = url.searchParams.get('error');
  if (!code && !err) return null;
  for (const k of ['code', 'state', 'error', 'error_description', 'scope']) url.searchParams.delete(k);
  history.replaceState(null, '', url.pathname + url.search + url.hash); // never leave the code in the address bar
  if (err) throw new Error(`Deriv sign-in was cancelled or refused (${err}).`);
  const saved = JSON.parse(sessionStorage.getItem(PKCE_KEY) || 'null');
  sessionStorage.removeItem(PKCE_KEY);
  if (!saved || saved.state !== state) throw new Error('Sign-in check failed: the reply did not match this browser. Try signing in again.');
  const body = new URLSearchParams({ grant_type: 'authorization_code', client_id: saved.clientId, code, code_verifier: saved.verifier, redirect_uri: saved.redirect });
  const targets = relayUrl ? [relayUrl] : [tokenUrl];
  let res = null;
  for (const t of targets) {
    try { res = await fetch(t, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body }); break; } catch { res = null; }
  }
  if (!res) throw new Error('Deriv did not allow this browser to finish sign-in. Add a token relay in Settings, or sign in with an API token instead.');
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) throw new Error(`Deriv refused the sign-in: ${data.error_description || data.error || res.status}.`);
  const auth = { kind: 'oauth', token: data.access_token, expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000 };
  sessionStorage.setItem(AUTH_KEY, JSON.stringify(auth));
  return auth;
}

/** API token (PAT) sign-in: Deriv requires the app ID header with these. */
export function usePat(token, appId) {
  const auth = { kind: 'pat', token: String(token).trim(), appId: String(appId).trim() };
  sessionStorage.setItem(AUTH_KEY, JSON.stringify(auth));
  return auth;
}

export function currentAuth() {
  const a = JSON.parse(sessionStorage.getItem(AUTH_KEY) || 'null');
  if (!a?.token) return null;
  if (a.expiresAt && Date.now() > a.expiresAt) { signOut(); return null; }
  return a;
}

export function headersFor(auth) {
  const h = { Authorization: `Bearer ${auth.token}` };
  if (auth.kind === 'pat') h['Deriv-App-ID'] = auth.appId;
  return h;
}

export function signOut() { sessionStorage.removeItem(AUTH_KEY); }

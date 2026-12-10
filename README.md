# RippleFX

Casino-style tables over real Deriv digit and tick contracts, played with your own Deriv account.
Every animation lands on the result of Deriv's settled contract, and every table shows its win chance, payout, break-even and Deriv's average cut. Every table has its own synthesised sounds (no audio files), with a mute button on each table and a switch in Settings.

| Bot (id) | Scene | Deriv contract |
|---|---|---|
| Sunset Spin (`wheel`) | Croupier (Marcus or Simone) spins a wheel | DIGITOVER / DIGITUNDER, 1 tick |
| Kingston Derby (`eggs`) | Ten-horse race | DIGITMATCH / DIGITDIFF, 1 tick |
| Island Kick (`coin`) | Penalty into the Even or Odd half of the goal | DIGITEVEN / DIGITODD, 1 tick |
| Reggae Rollers (`reels`) | Bowling, one bowl per tick; pins down = digit | DIGITOVER / DIGITUNDER, 5 ticks |
| Trade Winds (`peak`) | Hot-air balloons, one per tick | TICKHIGH / TICKLOW (High/Low Ticks), 5 ticks; Deriv ends a lost race early |
| Pirate’s Vault (`chests`) | Vault dial clicks to the digit | DIGITMATCH / DIGITDIFF, 1 tick |

The ids are the old table names, kept so saved picks, links and settings survive renames. The four scene games go back to their start a few seconds after each result.

## Run it
```
npm install
npm run serve        # http://localhost:5180  (add ?mock=1 for the local Deriv stand-in)
npm test             # unit tests (odds, results, auto-play)
npm run e2e          # Playwright against tests/mock/deriv-mock.js
node tools/screens.mjs   # screenshots of every screen into design/shots/app
```

## Deriv connection
- New API only: REST at `api.derivws.com`, trading over the one-time-password WebSocket URL from `POST /trading/v1/options/accounts/{id}/otp`. No legacy `ws.derivws.com/websockets/v3`, no `authorize` message.
- Sign-in: OAuth 2.0 + PKCE at `auth.deriv.com/oauth2` with scope `trade`. Register an app with Deriv, put its app ID in Settings, and register the redirect address shown there.
  Deriv's guide prefers the code-for-token exchange on a server; RippleFX tries it from the browser and can use a relay URL set in Settings if Deriv refuses. An API token (+ app ID) works as a fallback.
- The token is kept in `sessionStorage` only.
- The demo account opens first. Real-money play stays off until it is turned on in Settings, and turns off again when the tab closes.

## Honesty
No simulated or "practice real" mode, no invented results. No table has an edge: every Deriv contract pays back less than its fair odds.

## Live and sandbox

Two branches, one GitHub Pages site (published by `.github/workflows/pages.yml` on every push to either):

| Branch | Site | Use |
|---|---|---|
| `main` | https://shawaynepowell.github.io/ripplefx/ | Live |
| `sandbox` | https://shawaynepowell.github.io/ripplefx/sandbox/ | Testing; shows a red "Sandbox" badge |

The sandbox keeps its own settings, sign-in and running totals (keys prefixed `sandbox.`), so nothing tested there touches live.

Workflow: every change goes to `sandbox` first. Once it has been tried on the sandbox site, promote it:

```bash
git push origin sandbox:main
```

That fast-forwards live to exactly what was tested. Never commit straight to `main`.

Deriv sign-in: Deriv allows one redirect URL per app, so both sites sign in through the shared return page `https://shawaynepowell.github.io/ripplefx/auth/`, which hands the reply back to the site that started it (same origin only). An API token in Settings also works.

## Security
- No secrets in the repo: the Deriv app ID in `public/js/config.js` is public by design; tokens live only in the tab's `sessionStorage`.
- Only the repo owner can push; the Pages workflow runs only on pushes to `main` / `sandbox`, and the `github-pages` environment only accepts those two branches.
- Content-Security-Policy on both pages: scripts only from this site (the return page allows just its own inline script, by hash).
- `js/guard.js` refuses to run inside another site's frame (Pages can't send a frame-blocking header).
- The token relay must be `https://`; the return page never forwards off this origin; sign-in codes are stripped from the address bar at once.
- Admin tools only hide or show a button; anything a visitor does still trades only their own Deriv account.

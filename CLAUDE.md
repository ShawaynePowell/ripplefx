# RippleFX

Mobile-first casino-style web app over real Deriv digit/tick contracts. Plain ES modules in `public/`, no build step. Separate from TickLab: share no code or look with it.

- Bots (ids unchanged): Sunset Spin `wheel`, Kingston Derby `eggs` (games/furlong.js), Island Kick `coin`, Reggae Rollers `reels`, Trade Winds `peak`, Pirate’s Vault `chests`. Dealers Marcus and Simone (games/dealer.js).
- `public/js/odds.js` pure maths (win digits, odds, break-even, auto-play stops), `play.js` round runner + AutoPlay, `deriv.js` REST + OTP WebSocket client, `auth.js` OAuth PKCE / API token, `table.js` table screen, `games/*.js` one file per table, `lounge.js` home (live Ripple pool + bot booths), `app.js` shell/router. Storage keys keep the old `decima.` prefix on purpose so saved settings survive the rename.
- `tests/unit` (node:test), `tests/e2e` (Playwright), `tests/mock/deriv-mock.js` local Deriv stand-in (served at /mock/ by tools/serve.mjs, loaded only on localhost with ?mock=1).

Rules
- New Deriv API only (api.derivws.com REST + OTP WebSocket URLs). Never `ws.derivws.com/websockets/v3` or `authorize`.
- Tokens only in sessionStorage; never in chat, files, logs or git.
- Animations must land on Deriv's settled contract. No faked or simulated results, ever.
- Test on demo only. Real money off by default. Ask before publishing or pushing.
- Never claim profit; every table shows payout, win chance, break-even and Deriv's cut.

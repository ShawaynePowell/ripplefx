# Decima: design direction (draft for OK)

**Name:** Decima. Latin for "tenth": the ten digits 0–9 that every digit contract settles on.
**Line:** Ten digits, real ticks. The odds are printed on every table.

## Look
- Palette "plum lacquer and brass": Aubergine #2A0F24 (base), Plum #40183A (surfaces), Marigold #F5B427 (brand, Play), Mint #5ED3B4 (wins, demo), Rose #FF5C7A (losses, cost), Porcelain #FFF4E0 (text).
- Type: Unbounded (heavy, wide numerals) for digits and titles; Onest for odds, history, settings.
- The live last digit is the hero of the lobby. Every table puts win chance, payout, break-even and Deriv's average cut beside the Play button.

## Tables (each an animated skin over one real Deriv contract)
| Table | Contract | Animation lands on |
|---|---|---|
| Over/Under Wheel | DIGITOVER / DIGITUNDER, 1 tick | the settled exit digit |
| Golden Eggs | DIGITMATCH / DIGITDIFF | the egg of the exit digit cracks |
| Coin Toss | DIGITEVEN / DIGITODD | coin face = exit digit, even or odd |
| Five Reels | DIGITOVER / DIGITUNDER, 5 ticks | reel n = last digit of real tick n; the fifth decides |
| Peak Race | TICKHIGH / TICKLOW (High/Low Ticks), 5 ticks | five runners climb to the real ticks; Deriv ends a lost race early |
| Treasure Chests | DIGITMATCH / DIGITDIFF, 1 tick | the chest of the exit digit opens |

Every table: manual play and auto-play (stake, rounds, stop after losing X, stop after winning Y).

## App
Lobby, balance header with demo/real switch (real off until turned on in Settings), table screens, history, settings.
Sign-in: Deriv OAuth with PKCE; new API only (REST api.derivws.com + OTP WebSocket URLs). No simulated or faked results.

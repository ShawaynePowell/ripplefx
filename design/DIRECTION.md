# RippleFX: design direction

**Name:** RippleFX. Every tick of a Deriv price sends out a ripple; every bot settles on where it lands, the last digit.
**Feel:** a futuristic trading lounge after dark. Deep water and low brass light, not neon arcade. Real prices, real ticks, real odds on every table.

## Tokens
| Token | Hex | Role |
|---|---|---|
| Abyss | #061417 | page base, deep teal-black (not neutral black) |
| Deep / Deep-2 / Deep-3 | #0C2427 / #123236 / #1A4246 | surfaces, raised surfaces, active fills |
| Brass | #F2B84B | primary actions, lounge light, your picks |
| Glow | #4FF0C8 | bioluminescent aqua: wins, live data, even digits |
| Coral | #FF6B5E | losses, Deriv's cut, warnings |
| Foam | #E9F5F1 | text |
| Mist | #8EB0AA | secondary text (4.6:1 on Deep) |

Type: **Chakra Petch** (squared, instrument-panel numerals) for numbers, bot names and headings; **Manrope** for reading. Two clearly different families; no mono labels, no all-caps eyebrows.

## The hero: the Ripple pool
The lobby opens on a live pool, not a price ticker. The latest real tick drops into the centre: its last digit sits there large, and a ring spreads out to a dial of the ten digits 0–9 around the rim, where that digit's marker lights. Each marker carries an arc showing how often that digit came up in the last 200 real ticks (they hover around 10%, which is the honest point). Beside the pool: the full price with the last digit picked out, a sparkline of the last 60 ticks, and market chips to watch another market. Motion is the one orchestrated moment on the page and stops under reduced motion.

## Bots on the floor
Each table is a bot with its own name; the contract stays printed under it.

| Bot | Contract | Character |
|---|---|---|
| Riptide | Digit Over / Under, 1 tick (wheel + croupier) | the wheel that pulls you in |
| Aurelia | Digit Matches / Differs, 1 tick (golden eggs) | the golden nest |
| Parity | Digit Even / Odd, 1 tick (coin) | one coin, two faces |
| Cascade | Digit Over / Under, 5 ticks (five reels) | five ticks tumbling |
| Crest | High / Low Ticks, 5 ticks (race) | which tick tops the wave |
| Bounty | Digit Matches / Differs, 1 tick (chests) | ten chests, one opens |

Booth cards show name, contract, duration, exact win chance range, and your running total there when you have one.

## Layout
- Phone (<768): header, pool, booths in one column, bottom nav.
- Tablet (768–1023): pool and its read-outs side by side; booths in two columns; tables centred at 640px.
- Desktop (≥1024): left rail navigation, content up to 1240px; pool + read-outs as one wide panel; booths in three columns; on a table the stage sits left and the bet slip right, sticky. Sheets become centred dialogs.

## Review against generic defaults
- Rejected the design-system tool's suggestion (slate #0F172A, green CTA, Inter): the standard fintech dark kit. Kept its breakpoints and accessibility checks.
- Not the near-black + single acid accent cliché: the base is tinted teal and the accents split warm (brass, your actions) and cool (glow, live data and wins), each with a job.
- Not a SaaS card grid: booths differ in size by role, the hero is a live instrument, and radii follow hierarchy (pool round, booths 22px, chips pill).

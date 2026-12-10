// RippleFX end-to-end: every table against the local Deriv stand-in (tests/mock/deriv-mock.js).
import { test, expect } from '@playwright/test';

async function boot(page, { settings = {}, mock = {} } = {}) {
  await page.addInitScript(({ settings, mock }) => {
    window.__mockConfig = { tickMs: 120, ...mock };
    if (!localStorage.getItem('decima.settings')) localStorage.setItem('decima.settings', JSON.stringify({ speed: 'fast', ...settings }));
  }, { settings, mock });
  await page.goto('/?mock=1');
  await expect(page.locator('.pool-digit')).not.toHaveText('', { timeout: 5000 });
}

async function signIn(page) {
  await page.getByRole('button', { name: 'Sign in' }).first().click();
  await page.getByRole('button', { name: 'Sign in with Deriv' }).click();
  await expect(page).toHaveURL(/\/mock\/authorize\.html\?/);
  const u = new URL(page.url());
  expect(u.searchParams.get('code_challenge_method')).toBe('S256');
  expect(u.searchParams.get('scope')).toBe('trade');
  await page.getByRole('button', { name: 'Allow' }).click();
  await expect(page.locator('.bal .acct')).toHaveText('Demo');
  expect(page.url()).not.toContain('code='); // the code never stays in the address bar
}

/** Play one round and check the shown result matches the contract the mock settled. */
async function playAndCheck(page, game) {
  await page.goto(`/?mock=1#/t/${game}`);
  const play = page.locator('.slip .play');
  await expect(page.locator('.odds b[data-k="payout"]')).toBeVisible();
  await play.click();
  const banner = page.locator('.banner.show');
  await expect(banner).toBeVisible({ timeout: 15000 });
  const last = await page.evaluate(() => { const c = window.__mock.contracts.at(-1); return { won: c.won, id: c.id, digit: Number(c.ticks.at(-1).quote.toFixed(c.p.underlying_symbol.match(/^R_(75|50)$/) ? 4 : c.p.underlying_symbol.match(/^R_(25|10)$/) ? 3 : 2).slice(-1)) }; });
  await expect(banner).toHaveClass(last.won ? /won/ : /lost/);
  await expect(banner.locator('b')).toHaveText(last.won ? /^Won / : /^Lost /);
  return last;
}

test('the lounge shows the live digit, real tick stats and all six bots before sign-in', async ({ page }) => {
  await boot(page);
  await expect(page.locator('.floor .booth')).toHaveCount(6);
  await expect(page.locator('.booth h3')).toHaveText(['Sunset Spin', 'Kingston Derby', 'Island Kick', 'Reggae Rollers', 'Trade Winds', 'Pirate’s Vault']);
  // the pool's digit is the last digit of the latest tick the mock sent
  const [digit, last] = await page.evaluate(() => [document.querySelector('.pool-digit').textContent, window.__mock && window.decima.deriv.ticks['1HZ100V'].at(-1).quote.toFixed(2).slice(-1)]);
  expect(digit).toBe(last);
  await expect(page.locator('.split-n').first()).toContainText(/\d+% even/);
  // watch another market
  await page.getByRole('radio', { name: 'V25' }).click();
  await expect(page.locator('.rd-mkt')).toHaveText('Volatility 25 (1s)');
  await page.locator('[data-game="wheel"]').click();
  await expect(page.locator('.odds b[data-k="chance"]')).toHaveText('40%');
  await expect(page.locator('.gate')).toContainText('Sign in');
  await expect(page.locator('.slip .play')).toBeDisabled();
});

test('OAuth PKCE sign-in opens the demo account; no token in localStorage', async ({ page }) => {
  await boot(page);
  await signIn(page);
  await expect(page.locator('[data-balance]')).toHaveText('$10,000.00');
  const stored = await page.evaluate(() => ({ local: JSON.stringify(localStorage), session: sessionStorage.getItem('decima.test.auth') }));
  expect(stored.local).not.toContain('ory_at_');
  expect(stored.session).toContain('ory_at_'); // the test server's sign-in, kept under its own key
  await expect.poll(() => page.evaluate(() => window.__mock.sent.some((s) => s.kind === 'trading'))).toBe(true);
  const legacy = await page.evaluate(() => window.__mock.sent.some((s) => 'authorize' in s.req));
  expect(legacy).toBe(false);
});

test('the sandbox signs in through the shared return page and keeps its own sign-in', async ({ page }) => {
  await page.addInitScript(() => { window.__mockConfig = { tickMs: 120 }; });
  await page.goto('/sandbox/?mock=1');
  await expect(page.locator('.sandbox-badge')).toBeVisible();
  await page.getByRole('button', { name: 'Sign in' }).first().click();
  await page.getByRole('button', { name: 'Sign in with Deriv' }).click();
  await expect(page).toHaveURL(/\/mock\/authorize\.html\?/);
  // Deriv gets the one registered address, not the sandbox's own
  expect(new URL(page.url()).searchParams.get('redirect_uri')).toBe(new URL('/auth/', page.url()).href);
  await page.getByRole('button', { name: 'Allow' }).click();
  // …and the return page hands the reply back to the sandbox, which finishes the sign-in
  await expect(page.locator('.bal .acct')).toHaveText('Demo');
  expect(new URL(page.url()).pathname).toBe('/sandbox/');
  expect(page.url()).not.toContain('code=');
  const keys = await page.evaluate(() => Object.keys(sessionStorage));
  expect(keys).toContain('sandbox.decima.test.auth');
  expect(keys).not.toContain('decima.test.auth');
});

test('Sunset Spin (Over/Under wheel) lands on the exit digit', async ({ page }) => {
  await boot(page);
  await signIn(page);
  await page.evaluate(() => { window.__mock.cfg.nextDigits = Array(40).fill(7); });
  const r = await playAndCheck(page, 'wheel');
  expect(r.digit).toBe(7);
  expect(r.won).toBe(true); // Over 5
  await expect(page.locator('.hub b')).toHaveText('7');
  await expect(page.locator('.wheel-wrap')).toHaveClass(/won/);
  await expect(page.locator('.dealer')).toHaveAttribute('data-mood', 'won'); // the dealer cheers only once Deriv settles a win
  await expect(page.locator('.dealer')).toHaveAttribute('data-mood', 'idle', { timeout: 6000 });
});

test('Kingston Derby: the horse of the exit digit wins the race', async ({ page }) => {
  await boot(page);
  await signIn(page);
  await page.goto('/?mock=1#/t/eggs');
  await page.getByRole('radio', { name: 'Matches' }).click();
  await page.getByRole('radio', { name: 'Your horse 4' }).click();
  await page.evaluate(() => { window.__mock.cfg.nextDigits = Array(40).fill(4); });
  const r = await playAndCheck(page, 'eggs');
  expect(r.won).toBe(true);
  await expect(page.locator('.lane[data-digit="4"]')).toHaveClass(/landed/);
  await expect(page.locator('.lane.landed')).toHaveCount(1);
  expect(await page.locator('.lane[data-digit="4"] .horse').evaluate((el) => el.style.getPropertyValue('--p'))).toBe('1.0000'); // on the line
});

test('Island Kick (penalty) puts the ball in the half of the exit digit, honestly a loss here', async ({ page }) => {
  await boot(page);
  await signIn(page);
  await page.evaluate(() => { window.__mock.cfg.nextDigits = Array(40).fill(3); });
  const r = await playAndCheck(page, 'coin'); // default pick: Even
  expect(r.won).toBe(false);
  await expect(page.locator('.pitch .ball-num')).toHaveText('3');
  await expect(page.locator('.pitch .half.odd')).toHaveClass(/scored/);
  await expect(page.locator('.pitch .half.even')).not.toHaveClass(/scored/);
  await expect(page.locator('.pitch')).toHaveClass(/lost/);
});

test('Reggae Rollers (bowling): five bowls show the contract ticks; the fifth decides and knocks down that many pins', async ({ page }) => {
  await boot(page);
  await signIn(page);
  await page.evaluate(() => { window.__mock.cfg.nextDigits = Array.from({ length: 60 }, (_, i) => [0, 3, 1, 4, 2, 1, 0][i % 7]); }); // mixed digits, all under 5
  const r = await playAndCheck(page, 'reels'); // Under 5
  expect(r.won).toBe(true);
  await expect(page.locator('.frame.done')).toHaveCount(5);
  await expect(page.locator('.frame.decider')).toHaveClass(/hit/);
  const shown = await page.locator('.frame b').allTextContents();
  const ticks = await page.evaluate(() => window.__mock.contracts.at(-1).ticks.map((t) => t.quote.toFixed(2).slice(-1)));
  expect(shown).toEqual(ticks.slice(-5)); // each frame is exactly that tick's last digit
  await expect(page.locator('.alley .pin.down')).toHaveCount(r.digit); // the last bowl's pins down = Deriv's exit digit
});

test('Trade Winds (balloons) crowns the real highest tick and prices all five picks', async ({ page }) => {
  await boot(page);
  await signIn(page);
  await page.goto('/?mock=1#/t/peak');
  await page.getByRole('radio', { name: 'Balloon 3' }).click();
  await expect(page.locator('.odds span').first()).toHaveText('fair chance (est.)');
  await expect(page.locator('.cost')).toContainText('all five picks');
  await expect.poll(() => page.evaluate(() => new Set(window.__mock.sent.filter((s) => s.req.proposal && s.req.contract_type === 'TICKHIGH').map((s) => s.req.selected_tick)).size)).toBe(5);
  const r = await playAndCheck(page, 'peak');
  const c = await page.evaluate(() => { const c = window.__mock.contracts.at(-1); return { q: c.ticks.map((t) => t.quote), sel: c.p.selected_tick }; });
  expect(c.sel).toBe(3);
  const max = Math.max(...c.q);
  const crowned = await page.locator('.peak-svg .crown').evaluateAll((els) => els.map((e) => e.getAttribute('opacity') === '1'));
  expect(crowned).toEqual([0, 1, 2, 3, 4].map((i) => c.q[i] === max)); // lanes that never ran get no crown
  expect(r.won).toBe(c.q.length === 5 && c.q[2] === max);
  if (c.q.length < 5) await expect(page.locator('.peak-note')).toContainText('Deriv ended the race');
});

test('Trade Winds (balloons): a race Deriv ends early is shown as ended, not padded', async ({ page }) => {
  test.setTimeout(60000);
  await boot(page);
  await signIn(page);
  // Runner 1, Highest: most races end early (any later tick above tick 1). Play until one does.
  let n = 5;
  for (let i = 0; i < 12 && n === 5; i++) {
    await playAndCheck(page, 'peak');
    n = await page.evaluate(() => window.__mock.contracts.at(-1).ticks.length);
  }
  expect(n).toBeLessThan(5);
  await expect(page.locator('.banner.show')).toHaveClass(/lost/);
  await expect(page.locator('.peak-svg .runner.out')).toHaveCount(5 - n);
  await expect(page.locator('.peak-note')).toContainText(`after ${n} tick`);
});

test('Pirate’s Vault (safe): the dial stops on the exit digit and the door opens', async ({ page }) => {
  await boot(page);
  await signIn(page);
  await page.goto('/?mock=1#/t/chests');
  await page.getByRole('radio', { name: 'Your number 6' }).click();
  await page.evaluate(() => { window.__mock.cfg.nextDigits = Array(40).fill(2); });
  const r = await playAndCheck(page, 'chests'); // Matches 6, exit 2
  expect(r.won).toBe(false);
  await expect(page.locator('.dial-n[data-digit="2"]')).toHaveClass(/landed/);
  await expect(page.locator('.dial-n.landed')).toHaveCount(1);
  await expect(page.locator('.safe')).toHaveClass(/open/);
  await expect(page.locator('.safe .vault-digit')).toHaveText('2');
  // the dial really turned digit 2 to the pointer at the top
  const rot = await page.locator('.safe .dial').evaluate((el) => Number(el.getAttribute('transform').match(/rotate\(([-\d.]+)/)[1]));
  expect(((rot % 360) + 360) % 360).toBeCloseTo(((-2 * 36) % 360 + 360) % 360, 5);
});

test('auto-play stops at take-profit and records every round', async ({ page }) => {
  await boot(page);
  await signIn(page);
  await page.goto('/?mock=1#/t/eggs'); // Differs 3
  await page.evaluate(() => { window.__mock.cfg.nextDigits = Array(400).fill(8); }); // every round wins
  await page.locator('.slip .auto').click();
  await page.locator('input[name="stake"]').fill('1');
  await page.locator('input[name="rounds"]').fill('20');
  await page.locator('input[name="takeProfit"]').fill('0.25');
  await page.getByRole('button', { name: 'Start auto-play' }).click();
  await expect(page.locator('.toast')).toContainText('take-profit', { timeout: 30000 });
  const n = await page.evaluate(() => window.__mock.contracts.length);
  expect(n).toBeGreaterThanOrEqual(2);
  expect(n).toBeLessThan(20);
  await page.goto('/?mock=1#/history');
  await expect(page.locator('.rounds li')).toHaveCount(n);
  await expect(page.locator('.rounds li.won')).toHaveCount(n);
});

test('auto-play stop-loss', async ({ page }) => {
  await boot(page);
  await signIn(page);
  await page.goto('/?mock=1#/t/eggs');
  await page.evaluate(() => { window.__mock.cfg.nextDigits = Array(400).fill(3); }); // Differs 3 loses every time
  await page.locator('.slip .auto').click();
  await page.locator('input[name="stake"]').fill('1');
  await page.locator('input[name="rounds"]').fill('10');
  await page.locator('input[name="stopLoss"]').fill('2');
  await page.getByRole('button', { name: 'Start auto-play' }).click();
  await expect(page.locator('.toast')).toContainText('stop-loss', { timeout: 30000 });
  expect(await page.evaluate(() => window.__mock.contracts.length)).toBe(2);
});

test('real account is blocked until real money is turned on in Settings', async ({ page }) => {
  await boot(page);
  await signIn(page);
  await page.locator('.bal').click();
  await page.locator('.acct-row[data-account="real"]').click();
  await expect(page.locator('.bal .acct')).toHaveText('Real');
  await page.goto('/?mock=1#/t/wheel');
  await expect(page.locator('.slip .play')).toBeDisabled();
  await expect(page.locator('.gate')).toContainText('Real-money play is off');
  await page.goto('/?mock=1#/settings');
  await page.getByRole('switch', { name: 'Allow real-money play' }).click();
  await expect(page.getByRole('dialog')).toContainText('loses a little on average');
  await page.getByRole('button', { name: 'Keep it off' }).click();
  await page.goto('/?mock=1#/t/wheel');
  await expect(page.locator('.slip .play')).toBeDisabled();
  expect(await page.evaluate(() => window.__mock.sent.some((s) => s.req.buy))).toBe(false);
});

test('API token sign-in works as a fallback', async ({ page }) => {
  await boot(page);
  await page.getByRole('button', { name: 'Sign in' }).first().click();
  await page.locator('input[name="token"]').fill('pat_good');
  await page.locator('input[name="appId"]').fill('12345');
  await page.getByRole('button', { name: 'Sign in with token' }).click();
  await expect(page.locator('.bal .acct')).toHaveText('Demo');
  const settings = await page.evaluate(() => localStorage.getItem('decima.settings'));
  expect(settings).not.toContain('pat_good');
});

test('a refused buy is shown, not faked', async ({ page }) => {
  await boot(page, { mock: { failBuy: 'Trading is not offered for this duration.' } });
  await signIn(page);
  await page.goto('/?mock=1#/t/wheel');
  await expect(page.locator('.odds b[data-k="payout"]')).toBeVisible();
  await page.locator('.slip .play').click();
  await expect(page.locator('.banner.err')).toHaveText('Trading is not offered for this duration.');
  await page.goto('/?mock=1#/history');
  await expect(page.locator('.rounds li')).toHaveCount(0);
});

test('test-server mode does not stick once ?mock=1 is gone', async ({ page }) => {
  await boot(page);
  await expect(page.locator('.mock-badge')).toBeVisible();
  await page.route('https://api.derivws.com/**', (r) => r.abort());
  await page.route('wss://**', (r) => r.abort?.());
  await page.goto('/');
  await expect(page.locator('.mark')).toBeVisible();
  await expect(page.locator('.mock-badge')).toHaveCount(0);
  expect(await page.evaluate(() => typeof window.__mock)).toBe('undefined');
});

test('a refused API token says why', async ({ page }) => {
  await boot(page);
  await page.getByRole('button', { name: 'Sign in' }).first().click();
  await page.locator('input[name="token"]').fill('wrong');
  await page.locator('input[name="appId"]').fill('12345');
  await page.getByRole('button', { name: 'Sign in with token' }).click();
  await expect(page.locator('.toast.err')).toContainText('Deriv refused this sign-in');
  await expect(page.locator('.toast.err')).toContainText('app ID');
  await expect(page.getByRole('button', { name: 'Sign in' }).first()).toBeVisible();
});

test('a failed trading-connection call is retried', async ({ page }) => {
  await boot(page, { mock: { failOtp: 2 } });
  await signIn(page);
  await expect.poll(() => page.evaluate(() => window.__mock.sent.some((s) => s.kind === 'trading')), { timeout: 10000 }).toBe(true);
  await expect(page.locator('.toast.err')).toHaveCount(0);
});

test('stake buttons step through presets and never jump down on "+"', async ({ page }) => {
  await boot(page);
  await page.goto('/?mock=1#/t/coin');
  const input = page.locator('.stake-input');
  await input.fill('100'); await input.dispatchEvent('change');
  await page.getByRole('button', { name: 'Raise stake' }).click();
  await expect(input).toHaveValue('100.00');
  await page.getByRole('button', { name: 'Lower stake' }).click();
  await expect(input).toHaveValue('25.00');
  await input.fill('1'); await input.dispatchEvent('change');
  await page.getByRole('button', { name: 'Raise stake' }).click();
  await expect(input).toHaveValue('2.00');
});

test('a hanging trading-connection call times out and is retried', async ({ page }) => {
  test.setTimeout(40000);
  await boot(page, { mock: { hangOtp: 1 } });
  await signIn(page);
  await expect.poll(() => page.evaluate(() => window.__mock.sent.some((s) => s.kind === 'trading')), { timeout: 20000 }).toBe(true);
});

test('real money turned on in test mode stays off for real Deriv in the same tab', async ({ page }) => {
  await boot(page);
  await page.goto('/?mock=1#/settings');
  await page.getByRole('switch', { name: 'Allow real-money play' }).click();
  await page.getByRole('button', { name: 'Turn on real money' }).click();
  await expect(page.getByRole('switch', { name: 'Allow real-money play' })).toHaveAttribute('aria-checked', 'true');
  await page.route('https://api.derivws.com/**', (r) => r.abort());
  await page.goto('/#/settings');
  await expect(page.getByRole('switch', { name: 'Allow real-money play' })).toHaveAttribute('aria-checked', 'false');
  expect(await page.evaluate(() => sessionStorage.getItem('decima.realAllowed'))).toBeNull();
});

test('the table mute button turns sounds off and the choice is remembered', async ({ page }) => {
  await boot(page);
  await page.goto('/?mock=1#/t/coin');
  const mute = page.locator('.gbar .mute');
  await expect(mute).toHaveAttribute('aria-pressed', 'false');
  await mute.click();
  await expect(mute).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('decima.settings')).sound)).toBe(false);
  await page.reload();
  await expect(page.locator('.gbar .mute')).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/?mock=1#/settings');
  await expect(page.getByRole('switch', { name: 'Table sounds' })).toHaveAttribute('aria-checked', 'false');
});

test('a settled win throws coins; a loss does not', async ({ page }) => {
  await boot(page);
  await signIn(page);
  await page.evaluate(() => { window.__mock.cfg.nextDigits = Array(40).fill(8); });
  await playAndCheck(page, 'coin'); // Even wins on 8
  await expect(page.locator('.burst')).toHaveCount(1);
  await page.waitForTimeout(2000);
  await page.evaluate(() => { window.__mock.cfg.nextDigits = Array(40).fill(3); });
  await page.locator('.slip .play').click();
  await page.locator('.banner.show.lost').waitFor({ timeout: 15000 });
  await expect(page.locator('.burst')).toHaveCount(0);
});

test('each table keeps a running profit/loss total, separate from the balance', async ({ page }) => {
  await boot(page);
  await signIn(page);
  await page.goto('/?mock=1#/t/coin');
  const run = page.locator('.run');
  await expect(run.locator('.run-net')).toHaveText('$0.00');
  await expect(page.locator('.odds b[data-k="payout"]')).toBeVisible();
  // forced digits are shared by every live market, so queue plenty
  await page.evaluate(() => { window.__mock.cfg.nextDigits = Array(400).fill(8); }); // Even wins
  await page.locator('.slip .play').click();
  await page.locator('.banner.show.won').waitFor({ timeout: 15000 });
  await page.waitForTimeout(1600);
  await page.evaluate(() => { window.__mock.cfg.nextDigits = Array(400).fill(3); }); // then a loss
  await page.locator('.slip .play').click();
  await page.locator('.banner.show.lost').waitFor({ timeout: 15000 });
  const net = await page.evaluate(() => Math.round(window.__mock.contracts.slice(-2).reduce((s, c) => s + (c.won ? c.payout - c.buy : -c.buy), 0) * 100) / 100);
  await expect(run.locator('.run-net')).toHaveText(`${net > 0 ? '+' : net < 0 ? '−' : ''}$${Math.abs(net).toFixed(2)}`);
  await expect(run.locator('.run-sub')).toHaveText('2 rounds, 1 won, $2.00 staked');
  await expect(run).toHaveAttribute('data-sign', net > 0 ? 'up' : 'down');
  // another table keeps its own total; coming back keeps this one
  await page.goto('/?mock=1#/t/wheel');
  await expect(page.locator('.run .run-net')).toHaveText('$0.00');
  await page.goto('/?mock=1#/t/coin');
  await expect(page.locator('.run .run-sub')).toHaveText('2 rounds, 1 won, $2.00 staked');
  await page.locator('.run-reset').click();
  await expect(page.locator('.run .run-net')).toHaveText('$0.00');
});

test('the 24h button starts a non-stop wheel run and the same button stops it', async ({ page }) => {
  await boot(page);
  await signIn(page);
  await page.goto('/?mock=1#/t/wheel');
  await expect(page.locator('.odds b[data-k="payout"]')).toBeVisible();
  const day = page.locator('.actions .day');
  await expect(day).toHaveAttribute('aria-label', 'Start a 24-hour run');
  await day.click();
  const sheet = page.locator('.sheet');
  await expect(sheet).toContainText('Run for 24 hours');
  await expect(sheet).toContainText(/About [\d,]+ rounds in 24 hours/);
  await expect(sheet.locator('input[name="stopLoss"]')).toHaveValue(''); // no limit unless you set one
  await sheet.getByRole('radio', { name: 'Keep Over 5' }).click(); // this test keeps one pick; random mode has its own test
  await expect(sheet).toContainText('Over 5 on Vol 100 (1s), round after round');
  await sheet.getByRole('button', { name: 'Start 24-hour run' }).click();
  await expect(day).toHaveAttribute('aria-label', 'Stop the 24-hour run');
  await expect(page.locator('.autobar')).toContainText(/24-hour run, 23h 59m left/);
  await expect(page.locator('.autobar')).not.toContainText('null');
  await expect(page.locator('.actions .auto')).toBeDisabled();
  await expect.poll(() => page.evaluate(() => window.__mock.contracts.length), { timeout: 20000 }).toBeGreaterThanOrEqual(3);
  await day.click(); // stop
  await expect(page.locator('.toast').last()).toContainText('Stopped by you.', { timeout: 15000 });
  await expect(day).toHaveAttribute('aria-label', 'Start a 24-hour run');
  const bought = await page.evaluate(() => window.__mock.contracts.length);
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => window.__mock.contracts.length)).toBe(bought); // nothing more is bought
  await expect(page.locator('.actions .auto')).toBeEnabled();
});

test('a 24-hour run keeps trading while the tab is hidden', async ({ page }) => {
  await boot(page);
  await signIn(page);
  await page.goto('/?mock=1#/t/wheel');
  await expect(page.locator('.odds b[data-k="payout"]')).toBeVisible();
  await page.locator('.actions .day').click();
  await page.locator('.sheet').getByRole('button', { name: 'Start 24-hour run' }).click();
  await expect.poll(() => page.evaluate(() => window.__mock.contracts.length), { timeout: 15000 }).toBeGreaterThanOrEqual(1);
  // pretend the tab went to the background: animation frames stop, so rounds must not wait on them
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    window.requestAnimationFrame = () => 0;
  });
  const before = await page.evaluate(() => window.__mock.contracts.length);
  await expect.poll(() => page.evaluate(() => window.__mock.contracts.length), { timeout: 15000 }).toBeGreaterThanOrEqual(before + 3);
  await page.locator('.actions .day').click();
});

test('a random 24h run picks Over/Under and a barrier for every spin, and buys exactly that', async ({ page }) => {
  await boot(page);
  await signIn(page);
  await page.goto('/?mock=1#/t/wheel');
  await expect(page.locator('.odds b[data-k="payout"]')).toBeVisible();
  await page.locator('.actions .day').click();
  const sheet = page.locator('.sheet');
  await expect(sheet.getByRole('radio', { name: 'Random each spin' })).toHaveAttribute('aria-checked', 'true');
  await expect(sheet).toContainText(/Across all 18 picks Deriv keeps on average \$0\.\d\d of every \$1\.00 staked/);
  await sheet.getByRole('button', { name: 'Start 24-hour run' }).click();
  await expect(page.locator('.autobar')).toContainText('Random 24h run');
  await expect.poll(() => page.evaluate(() => window.__mock.contracts.length), { timeout: 40000 }).toBeGreaterThanOrEqual(6);
  await page.locator('.actions .day').click();
  await expect(page.locator('.toast').last()).toContainText('Stopped by you.', { timeout: 15000 });
  const bought = await page.evaluate(() => window.__mock.contracts.map((c) => [c.p.contract_type, Number(c.p.barrier)]));
  for (const [type, b] of bought) {
    expect(['DIGITOVER', 'DIGITUNDER']).toContain(type);
    expect(type === 'DIGITOVER' ? b >= 0 && b <= 8 : b >= 1 && b <= 9).toBe(true);
  }
  expect(new Set(bought.map((x) => x.join())).size).toBeGreaterThan(1); // the pick changes between spins
  // history records the pick each round was actually bought with
  const hist = await page.evaluate(() => JSON.parse(localStorage.getItem('decima.history.DOT90001234')).slice(0, 6).reverse().map((r) => [r.contract_type, Number(r.barrier)]));
  expect(hist).toEqual(bought.slice(-hist.length));
  // your own pick comes back after the run
  await expect(page.getByRole('radio', { name: 'Over' })).toHaveAttribute('aria-checked', 'true');
});

test('the admin button is hidden until turned on in Settings', async ({ page }) => {
  await boot(page);
  await signIn(page);
  await page.goto('/?mock=1#/t/wheel');
  await expect(page.locator('.actions .day')).toBeVisible();
  await expect(page.locator('.actions .admin')).toHaveCount(0);
  await page.goto('/?mock=1#/settings');
  await page.getByRole('switch', { name: 'Admin tools' }).click();
  await page.goto('/?mock=1#/t/wheel');
  await expect(page.locator('.actions .admin')).toBeVisible();
  await page.goto('/?mock=1#/t/coin');
  await expect(page.locator('.actions .admin')).toHaveCount(0); // Sunset Spin only
});

test('admin run: two spins per pick, never Over 8 / Under 9 / Under 1 / Over 0, until the same button stops it', async ({ page }) => {
  await boot(page, { settings: { admin: true } });
  await signIn(page);
  await page.goto('/?mock=1#/t/wheel');
  await expect(page.locator('.odds b[data-k="payout"]')).toBeVisible();
  await page.locator('.actions .admin').click();
  const sheet = page.locator('.sheet');
  await expect(sheet).toContainText('14 picks remain');
  await expect(sheet).toContainText(/Across these picks Deriv keeps on average \$0\.\d\d of every \$1\.00 staked/);
  await sheet.getByRole('button', { name: 'Start admin run' }).click();
  await expect(page.locator('.autobar')).toContainText('Admin run');
  await expect(page.locator('.actions .admin')).toContainText('Stop');
  await expect(page.locator('.actions .auto')).toBeDisabled();
  await expect.poll(() => page.evaluate(() => window.__mock.contracts.length), { timeout: 60000 }).toBeGreaterThanOrEqual(8);
  await page.locator('.actions .admin').click();
  await expect(page.locator('.toast').last()).toContainText('Stopped by you.', { timeout: 15000 });
  const bought = await page.evaluate(() => window.__mock.contracts.map((c) => `${c.p.contract_type}${Number(c.p.barrier)}`));
  for (const k of ['DIGITOVER8', 'DIGITUNDER9', 'DIGITUNDER1', 'DIGITOVER0']) expect(bought).not.toContain(k);
  // complete pairs: spins 1-2 share a pick, 3-4 share a pick, …; each pair differs from the one before
  const pairs = Math.floor(bought.length / 2);
  for (let i = 0; i < pairs; i++) {
    expect(bought[2 * i + 1]).toBe(bought[2 * i]);
    if (i) expect(bought[2 * i]).not.toBe(bought[2 * i - 2]);
  }
  await expect(page.locator('.actions .admin')).toContainText('Admin');
  await expect(page.getByRole('radio', { name: 'Over' })).toHaveAttribute('aria-checked', 'true'); // your pick is back
});

test('on a phone every bot fits one screen: the play button shows without scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 750 }); // an iPhone screen once the browser bars are taken off
  await boot(page);
  await signIn(page);
  for (const g of ['wheel', 'eggs', 'coin', 'reels', 'peak', 'chests']) {
    await page.goto(`/?mock=1#/t/${g}`);
    await expect(page.locator('.slip .play')).toBeVisible();
    const fit = await page.evaluate(() => ({ bottom: document.querySelector('.slip .play').getBoundingClientRect().bottom, vh: innerHeight }));
    expect(fit.bottom, g).toBeLessThanOrEqual(fit.vh);
  }
});

test('the top-right menu opens Lounge, History and Settings; History can be cleared after a confirm', async ({ page }) => {
  await boot(page);
  await signIn(page);
  await expect(page.locator('nav.nav')).toHaveCount(0); // no side or bottom bar any more
  await playAndCheck(page, 'coin');
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link')).toHaveText(['Lounge', 'History', 'Settings']);
  await page.getByRole('link', { name: 'History' }).click();
  await expect(page).toHaveURL(/#\/history$/);
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden();
  await expect(page.locator('.rounds li')).toHaveCount(1);
  await page.getByRole('button', { name: 'Clear history' }).click();
  await page.getByRole('button', { name: 'Keep it' }).click();
  await expect(page.locator('.rounds li')).toHaveCount(1);
  await page.getByRole('button', { name: 'Clear history' }).click();
  await page.getByRole('button', { name: 'Clear 1 round' }).click();
  await expect(page.locator('.rounds li')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Clear history' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden();
});

test('after each result the four scene games go back to their start (odds and payout untouched)', async ({ page }) => {
  test.setTimeout(60000);
  await boot(page);
  await signIn(page);
  await playAndCheck(page, 'coin');
  await expect(page.locator('.pitch .half.scored')).toHaveCount(1); // the result shows first
  await expect(page.locator('.pitch .half.scored')).toHaveCount(0, { timeout: 6000 });
  await expect(page.locator('.pitch')).not.toHaveClass(/won|lost|resetting/);
  await expect(page.locator('.pitch .ball-num')).toHaveText('');

  await playAndCheck(page, 'reels');
  await expect(page.locator('.alley .frame.done')).toHaveCount(5);
  await expect(page.locator('.alley .frame.done')).toHaveCount(0, { timeout: 6000 });
  await expect(page.locator('.alley .pin.down')).toHaveCount(0);
  await expect(page.locator('.alley')).not.toHaveClass(/won|lost|resetting/);

  await playAndCheck(page, 'chests');
  await expect(page.locator('.safe')).toHaveClass(/open/);
  await expect(page.locator('.safe')).not.toHaveClass(/open/, { timeout: 6000 });
  await expect(page.locator('.safe .dial-n.landed')).toHaveCount(0, { timeout: 6000 });
  await expect.poll(() => page.locator('.safe .dial').evaluate((el) => Math.round(((Number(el.getAttribute('transform').match(/rotate\(([-\d.]+)/)[1]) % 360) + 360) % 360)), { timeout: 6000 }).toBe(0);

  await playAndCheck(page, 'peak');
  await expect(page.locator('.peak-svg .crown[opacity="1"]')).not.toHaveCount(0);
  await expect(page.locator('.peak-svg .crown[opacity="1"]')).toHaveCount(0, { timeout: 6000 });
  await expect(page.locator('.peak-wrap')).not.toHaveClass(/won|lost/, { timeout: 6000 });
  await expect(page.locator('.peak-svg .tether')).toHaveCount(5);
  expect(await page.locator('.peak-svg .tether').evaluateAll((els) => els.every((e) => e.getAttribute('y2') === '200'))).toBe(true); // all back on the field
});

test('phones cannot swipe the page sideways, even if something is wider than the screen; the top bar still sticks', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await boot(page);
  for (const route of ['', '#/history', '#/settings', '#/t/wheel', '#/t/coin', '#/t/chests']) {
    await page.goto(`/?mock=1${route}`);
    await page.evaluate(() => { const d = document.createElement('div'); d.style.cssText = 'width:700px;height:4px'; document.querySelector('main, .screen, .view').append(d); });
    await page.evaluate(() => window.scrollTo(400, 600));
    const r = await page.evaluate(() => ({ x: window.scrollX, sw: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth, top: document.querySelector('.top').getBoundingClientRect().top }));
    expect(r.x, route || 'lounge').toBe(0);
    expect(r.sw, route || 'lounge').toBeLessThanOrEqual(r.vw);
    expect(r.top, route || 'lounge').toBe(0);
  }
});

test('security: the content policy never blocks the app while playing every table', async ({ page }) => {
  test.setTimeout(60000);
  const blocked = [];
  page.on('console', (m) => { if (/Content Security Policy|Refused to/i.test(m.text())) blocked.push(m.text()); });
  await boot(page);
  await signIn(page);
  for (const g of ['wheel', 'eggs', 'coin', 'reels', 'peak', 'chests']) await playAndCheck(page, g);
  await page.goto('/?mock=1#/settings');
  expect(await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content')).toContain("script-src 'self'");
  expect(blocked).toEqual([]);
});

test('security: RippleFX stays blank inside another site\'s frame', async ({ page }) => {
  await page.setContent('<iframe id="f" src="http://127.0.0.1:5181/?mock=1" width="400" height="600"></iframe>'); // a page on another origin framing the app
  await expect.poll(() => page.frames().some((x) => x.url().includes('mock=1'))).toBe(true);
  const f = page.frames().find((x) => x.url().includes('mock=1'));
  await f.waitForLoadState('load');
  await page.waitForTimeout(500);
  expect(await f.evaluate(() => ({ framed: window.RIPPLEFX_FRAMED === true, hidden: getComputedStyle(document.documentElement).display === 'none', app: document.getElementById('app').childElementCount }))).toEqual({ framed: true, hidden: true, app: 0 });
});

test('security: the token relay must be a secure https address', async ({ page }) => {
  await boot(page);
  await page.goto('/?mock=1#/settings');
  await page.locator('input[name="relayUrl"]').fill('http://example.com/token');
  await page.locator('input[name="relayUrl"]').press('Enter');
  await expect(page.locator('.toast')).toContainText('secure https://');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('decima.test.settings') || localStorage.getItem('decima.settings') || '{}').relayUrl || '')).toBe('');
});

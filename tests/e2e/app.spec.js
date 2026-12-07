// Decima end-to-end: every table against the local Deriv stand-in (tests/mock/deriv-mock.js).
import { test, expect } from '@playwright/test';

async function boot(page, { settings = {}, mock = {} } = {}) {
  await page.addInitScript(({ settings, mock }) => {
    window.__mockConfig = { tickMs: 120, ...mock };
    if (!localStorage.getItem('decima.settings')) localStorage.setItem('decima.settings', JSON.stringify({ speed: 'fast', ...settings }));
  }, { settings, mock });
  await page.goto('/?mock=1');
  await expect(page.locator('.live .last')).not.toHaveText('', { timeout: 5000 });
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

test('lobby shows the live digit and all six tables before sign-in', async ({ page }) => {
  await boot(page);
  await expect(page.locator('.games .game')).toHaveCount(6);
  await expect(page.locator('.strip span')).toHaveCount(10);
  await page.locator('[data-game="wheel"]').click();
  await expect(page.locator('.odds b[data-k="chance"]')).toHaveText('40%');
  await expect(page.locator('.gate')).toContainText('Sign in');
  await expect(page.locator('.slip .play')).toBeDisabled();
});

test('OAuth PKCE sign-in opens the demo account; no token in localStorage', async ({ page }) => {
  await boot(page);
  await signIn(page);
  await expect(page.locator('[data-balance]')).toHaveText('$10,000.00');
  const stored = await page.evaluate(() => ({ local: JSON.stringify(localStorage), session: sessionStorage.getItem('decima.auth') }));
  expect(stored.local).not.toContain('ory_at_');
  expect(stored.session).toContain('ory_at_');
  await expect.poll(() => page.evaluate(() => window.__mock.sent.some((s) => s.kind === 'trading'))).toBe(true);
  const legacy = await page.evaluate(() => window.__mock.sent.some((s) => 'authorize' in s.req));
  expect(legacy).toBe(false);
});

test('Over/Under Wheel lands on the exit digit', async ({ page }) => {
  await boot(page);
  await signIn(page);
  await page.evaluate(() => { window.__mock.cfg.nextDigits = Array(40).fill(7); });
  const r = await playAndCheck(page, 'wheel');
  expect(r.digit).toBe(7);
  expect(r.won).toBe(true); // Over 5
  await expect(page.locator('.hub b')).toHaveText('7');
  await expect(page.locator('.wheel-wrap')).toHaveClass(/won/);
});

test('Golden Eggs cracks the egg of the exit digit', async ({ page }) => {
  await boot(page);
  await signIn(page);
  await page.goto('/?mock=1#/t/eggs');
  await page.getByRole('radio', { name: 'Matches' }).click();
  await page.getByRole('radio', { name: 'Your egg 4' }).click();
  await page.evaluate(() => { window.__mock.cfg.nextDigits = Array(40).fill(4); });
  const r = await playAndCheck(page, 'eggs');
  expect(r.won).toBe(true);
  await expect(page.locator('.egg[data-digit="4"]')).toHaveClass(/cracked/);
  await expect(page.locator('.egg.cracked')).toHaveCount(1);
});

test('Coin Toss shows the losing face honestly', async ({ page }) => {
  await boot(page);
  await signIn(page);
  await page.evaluate(() => { window.__mock.cfg.nextDigits = Array(40).fill(3); });
  const r = await playAndCheck(page, 'coin'); // default pick: Even
  expect(r.won).toBe(false);
  await expect(page.locator('.coin .odd b')).toHaveText('3');
  await expect(page.locator('.coin-wrap')).toHaveClass(/lost/);
});

test('Five Reels stop on the contract ticks, the fifth decides', async ({ page }) => {
  await boot(page);
  await signIn(page);
  await page.evaluate(() => { window.__mock.cfg.nextDigits = Array(60).fill(2); });
  const r = await playAndCheck(page, 'reels'); // Under 5
  expect(r.won).toBe(true);
  await expect(page.locator('.reel.stopped')).toHaveCount(5);
  await expect(page.locator('.reel.decider')).toHaveClass(/hit/);
  // what sits on the payline is exactly the contract's ticks
  const shown = await page.evaluate(() => {
    const y = document.querySelector('.payline').getBoundingClientRect().top + 32;
    return [...document.querySelectorAll('.reel')].map((r) => [...r.querySelectorAll('.strip span')].find((s) => { const b = s.getBoundingClientRect(); return b.top <= y && b.bottom >= y; })?.textContent);
  });
  const ticks = await page.evaluate(() => window.__mock.contracts.at(-1).ticks.map((t) => t.quote.toFixed(2).slice(-1)));
  expect(shown).toEqual(ticks.slice(-5));
});

test('Balloon Ride (Rise/Fall) shows Deriv\'s result and fair odds', async ({ page }) => {
  await boot(page);
  await signIn(page);
  await page.goto('/?mock=1#/t/balloon');
  await expect(page.locator('.odds span').first()).toHaveText('fair chance (est.)');
  await expect(page.locator('.cost')).toContainText('margin');
  await playAndCheck(page, 'balloon');
  await expect(page.locator('.trail')).toHaveAttribute('d', /M.+L/);
});

test('Tightrope (Touch/No touch) shows Deriv\'s result', async ({ page }) => {
  await boot(page);
  await signIn(page);
  const r = await playAndCheck(page, 'rope');
  const sent = await page.evaluate(() => window.__mock.sent.filter((s) => s.req.buy).at(-1).req.parameters);
  expect(sent.contract_type).toBe('NOTOUCH');
  expect(sent.barrier).toMatch(/^\+\d/);
  await expect(page.locator('.rope-note')).toHaveText(r.won ? 'The price never reached the flag.' : 'The price touched the flag.');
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

test('Tightrope buys the same barrier it priced', async ({ page }) => {
  await boot(page);
  await signIn(page);
  await page.goto('/?mock=1#/t/rope');
  await expect(page.locator('.odds b[data-k="payout"]')).toBeVisible();
  await page.waitForTimeout(1500); // newer ticks arrive after the price
  const priced = await page.evaluate(() => window.__mock.sent.filter((s) => s.req.proposal && s.req.contract_type === 'NOTOUCH').at(-1).req.barrier);
  await page.locator('.slip .play').click();
  await expect(page.locator('.banner.show')).toBeVisible({ timeout: 15000 });
  const bought = await page.evaluate(() => window.__mock.sent.filter((s) => s.req.buy).at(-1).req.parameters.barrier);
  expect(bought).toBe(priced);
});

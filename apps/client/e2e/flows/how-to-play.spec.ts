/**
 * The new-player introduction ("How to play"), from both entry points.
 *
 * - Landing: opens, focus moves in, Esc / Close return focus to the link.
 * - Lobby: a joined player opens and closes it and is still in the same lobby,
 *   with the roster intact on both their screen and the Facilitator's.
 * - At the smallest supported window (1280 × 720) only the sheet scrolls: the
 *   wheel over the sheet or the desk around it never moves the page behind.
 */
import { test, expect, type Page } from '@playwright/test';
import { CLIENT_URL, hostSession, joinSession } from '../helpers/session.js';

const dialog = (page: Page) => page.getByRole('dialog', { name: 'How to Play' });

/** Wheel over the sheet and over the desk; the sheet scrolls, the page does not. */
async function expectOnlyTheSheetScrolls(page: Page): Promise<void> {
  const pageScroll = () => page.evaluate(() => document.scrollingElement!.scrollTop);
  const sheetScroll = () => page.getByTestId('intro-scroll').evaluate((el) => el.scrollTop);
  const before = await pageScroll();

  const sheet = page.getByTestId('intro-scroll');
  const fits = await sheet.evaluate((el) => el.scrollHeight <= el.clientHeight);
  expect(fits, 'the introduction is long enough to scroll at 1280 × 720').toBe(false);
  await sheet.hover();
  await page.mouse.wheel(0, 600);
  await expect.poll(sheetScroll).toBeGreaterThan(0);
  expect(await pageScroll()).toBe(before);

  // The desk to the side of the sheet.
  await page.mouse.move(20, 360);
  await page.mouse.wheel(0, 600);
  await page.waitForTimeout(150);
  expect(await pageScroll()).toBe(before);
}

test('Landing: opens, scrolls only the sheet, closes on Esc and on Close', async ({ page }) => {
  await page.goto(`${CLIENT_URL}/`);
  const link = page.getByRole('button', { name: 'How to play' });
  await expect(link).toBeVisible({ timeout: 30_000 });

  await link.click();
  await expect(dialog(page)).toBeVisible();
  // Focus moved into the dialog.
  expect(await dialog(page).evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await expect(dialog(page).getByRole('heading', { name: 'Strikes and the countdown' })).toBeAttached();
  await expectOnlyTheSheetScrolls(page);

  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  await expect(link).toBeFocused();

  await link.click();
  await dialog(page).getByRole('button', { name: /Close/ }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Host a session' })).toBeVisible();
});

test('Lobby: a player reads it and comes back to the same lobby', async ({ page, browser }) => {
  test.setTimeout(90_000);
  const joinCode = await hostSession(page);
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
  const ada = await context.newPage();
  try {
    await joinSession(ada, joinCode, 'Ada', 'Expert', { ready: false });
    const roster = ada.getByTestId('roster');
    await expect(roster).toContainText('Ada');

    await ada.getByRole('button', { name: 'How to play' }).click();
    await expect(dialog(ada)).toBeVisible();
    await expectOnlyTheSheetScrolls(ada);

    await ada.keyboard.press('Escape');
    await expect(dialog(ada)).toHaveCount(0);
    await expect(ada.getByRole('button', { name: 'How to play' })).toBeFocused();

    // Still the same lobby: roster on both screens, join code in the header,
    // and the player's own ready control still works.
    await expect(roster).toBeVisible();
    await expect(roster.getByRole('listitem')).toHaveCount(2);
    await expect(ada.getByTestId('join-code')).toHaveText(joinCode);
    await expect(page.getByTestId('roster')).toContainText('Ada');
    await ada.getByRole('button', { name: 'Mark ready', exact: true }).click();
    await expect(page.getByTestId('roster')).toContainText('Ada');
    await expect(ada.getByRole('button', { name: 'Undo ready', exact: true })).toHaveAttribute('aria-pressed', 'true');

    // The Facilitator has the same entry.
    await page.getByRole('button', { name: 'How to play' }).click();
    await expect(dialog(page)).toBeVisible();
    await dialog(page).getByRole('button', { name: /Close/ }).click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Open preparation' })).toBeVisible();
  } finally {
    await context.close();
  }
});

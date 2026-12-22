/**
 * The Expert's manual never scrolls as a whole page.
 *
 * The manual sits under the app header (Bomb Squad title, session code, sound
 * control). It must take exactly the space left under that header: the SHEET
 * scrolls to read a long chapter, and nothing else moves. A manual sized to the
 * full window height instead pushes the page past the window, and the wheel
 * then scrolls the whole page instead of the chapter.
 *
 * Checked at the smallest supported window (1280 × 720), where it is tightest,
 * in both places the manual appears: preparation and the live round — and in
 * Russian, whose longer chapter titles wrap in the list. The Defuser's bomb
 * stage follows the same rule in both phases.
 */
import { test, expect, type Page } from '@playwright/test';
import { assignTeam, hostSession, joinSession, openPreparation, startTheRound } from '../helpers/session.js';

const NAV = 'nav[aria-label="Manual chapters"]';
/** Shown only in Preparation (not ActiveRound) — its absence means the round is live. */
const PREP_MANUAL_LINE = "You're on the manual. Read fast.";

async function expectManualFillsWindow(expert: Page): Promise<void> {
  await expect(expert.locator(NAV)).toBeVisible({ timeout: 30_000 });
  await expect(expert.locator(`${NAV} button`)).toHaveCount(12); // 11 module chapters + the appendix

  const layout = await expert.evaluate((navSelector) => {
    const page = document.scrollingElement!;
    const inWindow = (el: Element | null): boolean => {
      if (el === null) return false;
      const r = el.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= window.innerHeight + 0.5;
    };
    // A chapter counts only if the list is not cutting it off either.
    const navBottom = document.querySelector(navSelector)!.getBoundingClientRect().bottom;
    const chapterButtons = [...document.querySelectorAll(`${navSelector} button`)].filter(
      (button) => button.getBoundingClientRect().bottom <= navBottom + 0.5,
    );
    const sheet = document.querySelector('article .overflow-y-auto');
    return {
      pageHeight: page.scrollHeight,
      windowHeight: window.innerHeight,
      headerInWindow: inWindow(document.querySelector('header')),
      chaptersInWindow: chapterButtons.filter(inWindow).length,
      // The sheet's own footer (prev / next) is the bottom edge of the paper.
      nextInWindow: inWindow([...document.querySelectorAll('article button')].at(-1) ?? null),
      sheetScrolls: sheet !== null && sheet.scrollHeight > sheet.clientHeight,
    };
  }, NAV);

  // The page is exactly as tall as the window: nothing to scroll.
  expect(layout.pageHeight).toBeLessThanOrEqual(layout.windowHeight);
  // Header, every chapter in the list and the bottom of the sheet are all on screen at once.
  expect(layout.headerInWindow).toBe(true);
  expect(layout.chaptersInWindow).toBe(12);
  expect(layout.nextInWindow).toBe(true);
  // The chapter itself (Wires: four rule tables) is what scrolls.
  expect(layout.sheetScrolls).toBe(true);

  // And the wheel over the sheet moves the chapter, not the page.
  await expert.locator('article .overflow-y-auto').hover();
  await expert.mouse.wheel(0, 400);
  await expect
    .poll(() => expert.evaluate(() => document.querySelector('article .overflow-y-auto')!.scrollTop))
    .toBeGreaterThan(0);
  expect(await expert.evaluate(() => window.scrollY)).toBe(0);
}

/** The Defuser's bomb stage takes the space under the header too: the page never scrolls. */
async function expectBombFillsWindow(defuser: Page): Promise<void> {
  await expect(defuser.locator('canvas')).toBeVisible({ timeout: 30_000 });
  const layout = await defuser.evaluate(() => {
    const r = document.querySelector('canvas')!.getBoundingClientRect();
    const header = document.querySelector('header')!.getBoundingClientRect();
    return {
      pageHeight: document.scrollingElement!.scrollHeight,
      windowHeight: window.innerHeight,
      canvasTop: r.top,
      canvasBottom: r.bottom,
      headerBottom: header.bottom,
    };
  });
  expect(layout.pageHeight).toBeLessThanOrEqual(layout.windowHeight);
  // The bomb sits below the header and ends inside the window.
  expect(layout.canvasTop).toBeGreaterThanOrEqual(layout.headerBottom - 0.5);
  expect(layout.canvasBottom).toBeLessThanOrEqual(layout.windowHeight + 0.5);
}

test('the manual fills the space under the header and only the sheet scrolls', async ({ page, browser }) => {
  test.setTimeout(180_000);
  const joinCode = await hostSession(page);
  const contexts = await Promise.all(
    [0, 1].map(() => browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' })),
  );
  const [ada, grace] = await Promise.all(contexts.map((c) => c.newPage()));

  try {
    await joinSession(ada!, joinCode, 'Ada', 'Defuser');
    await joinSession(grace!, joinCode, 'Grace', 'Expert');
    // Ada assigned first → round-1 Defuser; Grace stays the Expert.
    await assignTeam(page, 'Ada', 'A');
    await assignTeam(page, 'Grace', 'A');

    // Preparation: the manual sits under the header AND the prep hint line.
    await openPreparation(page);
    await expect(grace!.getByText(PREP_MANUAL_LINE)).toBeVisible({ timeout: 30_000 });
    await expectManualFillsWindow(grace!);
    await expectBombFillsWindow(ada!);

    // Live round: the same manual, directly under the header.
    await startTheRound(page);
    await expect(grace!.getByText(PREP_MANUAL_LINE)).toHaveCount(0, { timeout: 30_000 });
    await expectManualFillsWindow(grace!);
    await expectBombFillsWindow(ada!);

    // Russian runs longest (several chapter titles wrap in the list): every
    // chapter must still be on screen, and still only the sheet scrolls.
    await grace!.getByRole('button', { name: 'RU', exact: true }).click();
    await expect(grace!.locator(`${NAV} button`).first()).toContainText('Провода');
    await expectManualFillsWindow(grace!);
  } finally {
    await Promise.all(contexts.map((c) => c.close()));
  }
});

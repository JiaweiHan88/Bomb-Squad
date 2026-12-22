/**
 * Facilitator controls (playtest 2026-12-22), end to end through the header
 * menu: abort a live round (scored as a failed, retryable round), end the game
 * early (final scoreboard with the early-end note), then close the session —
 * every browser drops to the landing page and the old join code stops working.
 */
import { test, expect, type Page } from '@playwright/test';
import {
  assignTeam,
  configureWiresOnly,
  CLIENT_URL,
  expectBetweenRounds,
  hostSession,
  joinSession,
  openPreparation,
  setRole,
  spawnBots,
  startTheRound,
} from '../helpers/session.js';

/** Open the header menu and run one action through its two-step confirm. */
async function facilitatorAction(page: Page, label: string): Promise<void> {
  const panel = page.getByTestId('facilitator-menu-panel');
  if (!(await panel.isVisible())) await page.getByTestId('facilitator-menu').click();
  await panel.getByRole('button', { name: label, exact: true }).click();
  await panel.getByRole('button', { name: 'Confirm', exact: true }).click();
}

test('abort round, end game early, then close the session for everyone', async ({ page, browser }) => {
  test.setTimeout(240_000);
  const joinCode = await hostSession(page);

  const adaContext = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
  const adaPage = await adaContext.newPage();
  await joinSession(adaPage, joinCode, 'Ada', 'Defuser');
  // Players never see the menu.
  await expect(adaPage.getByTestId('facilitator-menu')).toHaveCount(0);

  const bots = await spawnBots(page, { joinCode, teams: 1, perTeam: 3 }, 5);
  try {
    await assignTeam(page, 'Ada', 'A');
    await assignTeam(page, 'Bot-A1', 'A');
    await setRole(page, 'Bot-A1', 'expert');
    await assignTeam(page, 'Bot-A2', 'B');
    await assignTeam(page, 'Bot-A3', 'B');
    await setRole(page, 'Bot-A3', 'expert');
    await configureWiresOnly(page);

    // ── Abort the live round ────────────────────────────────────────────────
    await openPreparation(page);
    await startTheRound(page);
    await expect(adaPage.locator('canvas')).toBeVisible({ timeout: 30_000 });
    await facilitatorAction(page, 'Abort round');

    await expectBetweenRounds(page);
    await expectBetweenRounds(adaPage);
    const teamA = page.getByTestId('scoreboard-team-A');
    await expect(teamA.getByRole('img', { name: 'Aborted by the facilitator' })).toBeVisible();
    // Scored like a failure, so the facilitator may retry it.
    await expect(page.getByRole('button', { name: 'Retry round' })).toBeVisible();

    // ── End the game early ──────────────────────────────────────────────────
    await facilitatorAction(page, 'End game now');
    await expect(page.getByTestId('final-teams')).toBeVisible({ timeout: 30_000 });
    await expect(adaPage.getByTestId('final-ended-early')).toContainText('ended this game early');

    // ── Close the session ───────────────────────────────────────────────────
    await facilitatorAction(page, 'Close session');
    await expect(page.getByRole('button', { name: 'Host a session' })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('You closed the session.')).toBeVisible();
    await expect(adaPage.getByText('The facilitator closed the session.')).toBeVisible({ timeout: 15_000 });

    // A refresh does not bring Ada back into the dead session.
    await adaPage.reload();
    await expect(adaPage.getByRole('button', { name: 'Host a session' })).toBeVisible({ timeout: 15_000 });

    // The old join code no longer works.
    const lateContext = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const latePage = await lateContext.newPage();
    try {
      await latePage.goto(`${CLIENT_URL}/`);
      await latePage.getByLabel(/name/i).fill('Late');
      await latePage.getByRole('button', { name: 'Expert', exact: true }).click();
      const firstCell = latePage.getByLabel('Join code character 1');
      await firstCell.click();
      await firstCell.pressSequentially(joinCode, { delay: 30 });
      await expect(latePage.getByRole('alert')).toBeVisible({ timeout: 15_000 });
      await expect(latePage.getByTestId('join-code')).toHaveCount(0);
    } finally {
      await lateContext.close();
    }
  } finally {
    bots.stop();
    await adaContext.close();
  }
});

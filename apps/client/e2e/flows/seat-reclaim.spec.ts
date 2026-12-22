/**
 * Seat reclaim (playtest 2026-12-22): a player who drops mid-round and has lost
 * their tab — so has no reattach token — gets back in with nothing but the join
 * code, once the Facilitator hands them their seat. Before this the seat was
 * stranded and the disconnect pause could never be resumed.
 */
import { test, expect, type Browser, type BrowserContext } from '@playwright/test';
import {
  assignTeam,
  CLIENT_URL,
  configureWiresOnly,
  hostSession,
  joinSession,
  openPreparation,
  setRole,
  startTheRound,
} from '../helpers/session.js';

const playerContext = (browser: Browser): Promise<BrowserContext> =>
  browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });

test('a dropped player with no tab left rejoins by code, takes their seat back, and the round resumes', async ({
  page,
  browser,
}) => {
  test.setTimeout(240_000);
  const joinCode = await hostSession(page);

  // One team, two humans: Ada defuses, Ben reads. No bots — the disconnect pause
  // waits on every active-team player, and both of these are driven here.
  const adaContext = await playerContext(browser);
  const adaPage = await adaContext.newPage();
  await joinSession(adaPage, joinCode, 'Ada', 'Defuser');
  const benContext = await playerContext(browser);
  const benPage = await benContext.newPage();
  await joinSession(benPage, joinCode, 'Ben', 'Expert');
  const backContext = await playerContext(browser);
  const backPage = await backContext.newPage();

  try {
    await assignTeam(page, 'Ada', 'A');
    await assignTeam(page, 'Ben', 'A');
    await setRole(page, 'Ben', 'expert');
    await configureWiresOnly(page);
    await openPreparation(page);
    await startTheRound(page);
    await expect(adaPage.locator('canvas')).toBeVisible({ timeout: 30_000 });

    // ── Ada's browser is gone for good: sessionStorage (and her token) with it ──
    await adaContext.close();
    const strip = page.getByTestId('pause-strip');
    await expect(strip).toHaveAttribute('data-kind', 'disconnect', { timeout: 15_000 });
    await expect(strip).toContainText('Ada');
    // Ben readies up, but the pause still waits on the empty seat.
    await benPage.getByTestId('pause-ready').click();
    await expect(page.getByTestId('pause-resume')).toBeDisabled();

    // ── A fresh browser, armed with only the join code ─────────────────────────
    await backPage.goto(`${CLIENT_URL}/`);
    await expect(async () => {
      await backPage.getByLabel(/name/i).fill('ada');
      await backPage.getByRole('button', { name: 'Defuser', exact: true }).click();
      const firstCell = backPage.getByLabel('Join code character 1');
      await firstCell.click();
      await firstCell.pressSequentially(joinCode, { delay: 30 });
      // Held for the Facilitator — neither refused nor seated as a stranger.
      await expect(backPage.getByTestId('held-join')).toHaveAttribute('data-state', 'waiting', {
        timeout: 5_000,
      });
    }).toPass({ timeout: 30_000 });

    // ── The Facilitator is asked, and hands Ada's seat back ────────────────────
    const prompt = page.getByTestId('seat-reclaim-prompt');
    await expect(prompt.getByTestId('seat-reclaim-name')).toHaveText('ada wants in');
    // Mid-round there is no "new player" option — only her seat, or decline.
    await expect(prompt.getByTestId('seat-reclaim-new')).toHaveCount(0);
    const seat = prompt.getByRole('button', { name: /Ada/ });
    await expect(seat).toContainText('Team A · Defuser');
    await seat.click();
    await expect(prompt).toBeHidden();

    // ── She is back in her own seat: the live bomb, and off the dropped list ───
    await expect(backPage.getByTestId('held-join')).toHaveCount(0);
    await expect(backPage.locator('canvas')).toBeVisible({ timeout: 30_000 });
    await expect(strip).not.toContainText('Ada');
    await backPage.getByTestId('pause-ready').click();

    // ── …and the pause that could never clear now resumes ──────────────────────
    const resume = page.getByTestId('pause-resume');
    await expect(resume).toBeEnabled();
    await resume.click();
    await expect(strip).toBeHidden({ timeout: 10_000 });
    await expect(backPage.getByTestId('pause-strip')).toBeHidden();
    await expect(benPage.getByTestId('pause-strip')).toBeHidden();

    // The reclaimed seat has a token of its own: a refresh keeps her in the game.
    await backPage.reload();
    await expect(backPage.locator('canvas')).toBeVisible({ timeout: 30_000 });
    await expect(backPage.getByRole('button', { name: 'Host a session' })).toHaveCount(0);
  } finally {
    await backContext.close();
    await benContext.close();
    await adaContext.close().catch(() => undefined);
  }
});

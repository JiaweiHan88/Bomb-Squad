/**
 * New game in the same lobby: play a full single-team relay (Ada, then the
 * opted-in Facilitator), end it, start a new game from the final scoreboard, and
 * play a round of it. Proves the join code, players, teams and config carry over,
 * the scores do not, and the second game's bomb is really playable.
 */
import { test, expect } from '@playwright/test';
import {
  assignTeam,
  configureWiresOnly,
  endSession,
  expectBetweenRounds,
  hostSession,
  joinSession,
  markReady,
  openPreparation,
  startNewGame,
  startNextRound,
  startTheRound,
} from '../helpers/session.js';
import { solveWiresBombInBrowser } from '../helpers/bombSolve.js';

test('after a finished game the Facilitator starts another without a new lobby', async ({
  page,
  browser,
}) => {
  test.setTimeout(240_000);
  const joinCode = await hostSession(page);
  const adaContext = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    reducedMotion: 'reduce',
  });
  const adaPage = await adaContext.newPage();
  await joinSession(adaPage, joinCode, 'Ada', 'Defuser');

  try {
    await assignTeam(page, 'Ada', 'A');
    await assignTeam(page, 'Facilitator', 'A');
    await configureWiresOnly(page);

    // Game 1: Ada defuses round 1, the Facilitator round 2.
    await openPreparation(page);
    await startTheRound(page);
    await solveWiresBombInBrowser(adaPage);
    await expectBetweenRounds(page);
    await startNextRound(page);
    await startTheRound(page);
    await solveWiresBombInBrowser(page);
    await expectBetweenRounds(page);
    await endSession(page);

    // Everyone sees the results; only the Facilitator can restart.
    await expect(adaPage.getByTestId('final-teams')).toBeVisible({ timeout: 30_000 });
    await expect(adaPage.getByRole('button', { name: 'New game' })).toHaveCount(0);
    await startNewGame(page);

    // Both land in the SAME lobby, still on Team A.
    for (const p of [page, adaPage]) {
      await expect(p.getByTestId('join-code')).toHaveText(joinCode, { timeout: 15_000 });
      await expect(p.getByTestId('roster').locator('li')).toHaveCount(2);
    }
    const adaRow = page.getByTestId('roster').locator('li').filter({ hasText: 'Ada' });
    await expect(adaRow.getByRole('button', { name: 'A', exact: true })).toHaveAttribute('aria-pressed', 'true');

    // Game 2 starts from Ada again once she re-readies, and scores from zero.
    await markReady(adaPage);
    await openPreparation(page);
    await startTheRound(page);
    await solveWiresBombInBrowser(adaPage);
    await expectBetweenRounds(page);
    await expect(page.getByTestId('scoreboard-team-A')).toContainText('Round 1');
    await expect(page.getByTestId('scoreboard-team-A')).not.toContainText('Round 2');
  } finally {
    await adaContext.close();
  }
});

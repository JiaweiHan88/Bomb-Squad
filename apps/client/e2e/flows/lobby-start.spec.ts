/**
 * Starting from the lobby: the round waits for every seated player to be ready,
 * the Facilitator's Defuser pick defuses round 1 (whatever the assignment order),
 * and the between-rounds scoreboard says how each round ended.
 */
import { test, expect, type Page } from '@playwright/test';
import {
  assignTeam,
  configureWiresOnly,
  expectBetweenRounds,
  hostSession,
  joinSession,
  markReady,
  openPreparation,
  setRole,
  startNextRound,
  startTheRound,
} from '../helpers/session.js';
import { solveWiresBombInBrowser, strikeOutWiresBomb } from '../helpers/bombSolve.js';

test('ready gate, lobby Defuser pick, and round outcomes between rounds', async ({ page, browser }) => {
  test.setTimeout(180_000);
  const joinCode = await hostSession(page);
  const contexts = await Promise.all(
    [0, 1].map(() => browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' })),
  );
  const [ada, ben] = (await Promise.all(contexts.map((c) => c.newPage()))) as [Page, Page];

  try {
    await joinSession(ada, joinCode, 'Ada', 'Defuser', { ready: false });
    await joinSession(ben, joinCode, 'Ben', 'Defuser', { ready: false });
    await assignTeam(page, 'Ada', 'A');
    await assignTeam(page, 'Ben', 'A');
    // Ada was added first and holds the seat; picking Ben hands it over.
    await expect(page.getByLabel('Role for Ben')).toHaveValue('expert');
    await setRole(page, 'Ben', 'defuser');
    await expect(page.getByLabel('Role for Ada')).toHaveValue('expert');
    await configureWiresOnly(page);

    const open = page.getByRole('button', { name: 'Open preparation' });
    await expect(open).toBeDisabled();
    await expect(page.getByTestId('prep-hint')).toHaveText('Waiting for Ada, Ben to mark ready.');
    await markReady(ada);
    await expect(page.getByTestId('prep-hint')).toHaveText('Waiting for Ben to mark ready.');
    await expect(open).toBeDisabled();
    await markReady(ben);

    // Round 1: Ben has the bomb.
    await openPreparation(page);
    await startTheRound(page);
    await solveWiresBombInBrowser(ben);
    await expectBetweenRounds(page);
    await expect(page.getByTestId('scoreboard-round-A-0').getByRole('img')).toHaveAccessibleName('Defused');

    // Round 2: Ada's turn — nobody is skipped or repeated.
    await startNextRound(page);
    await startTheRound(page);
    await strikeOutWiresBomb(ada);
    await expectBetweenRounds(page);
    await expect(page.getByTestId('scoreboard-round-A-1').getByRole('img')).toHaveAccessibleName('Detonated');
  } finally {
    await Promise.all(contexts.map((c) => c.close()));
  }
});

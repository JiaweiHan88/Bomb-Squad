/**
 * Who's on First on /dev/sandbox — three stages. Each stage's press is
 * recomputed from PUBLIC state (the current board's display + labels) via the
 * shared `solutionIndex` — never a baked answer (the module stores none). A
 * wrong press strikes and keeps the stage; a correct press advances; the third
 * correct press disarms. The stage lights are read from the scene by name.
 */
import { test, expect, type Page } from '@playwright/test';
import { currentBoard, solutionIndex, type WhosOnFirstState } from '@bomb-squad/shared';
import { clickMesh, readBomb, waitForBomb, waitForMesh } from '../helpers/canvas.js';
import { generateSandboxModule, inspectorRow } from '../helpers/sandbox.js';

/** The correct button index for the live stage, from public state. */
async function liveSolution(page: Page): Promise<{ stage: number; sol: number }> {
  const d = (await readBomb(page)).modules[0]!.data as WhosOnFirstState;
  return { stage: d.stage, sol: solutionIndex(currentBoard(d)!) };
}

test('whos-on-first: a wrong press strikes in place; three looked-up presses solve', async ({ page }) => {
  const data = await generateSandboxModule<WhosOnFirstState>(page, 'whos-on-first', '7');
  await waitForMesh(page, 'm0-wof-button-0');
  await waitForMesh(page, 'm0-wof-stage-3');
  expect(data.stage, 'a fresh instance starts at stage 1').toBe(1);
  expect(data.boards).toHaveLength(3);

  // Wrong press at stage 1 → strike, module recovers, stage unchanged.
  const first = await liveSolution(page);
  await clickMesh(page, `m0-wof-button-${(first.sol + 1) % 6}`);
  await expect(inspectorRow(page, 'strikes')).toHaveText('1');
  await expect(inspectorRow(page, 'status')).toHaveText('armed');
  expect((await liveSolution(page)).stage, 'a wrong press keeps the stage').toBe(1);

  // Three correct presses: stages 1 → 2 → 3 → solved.
  for (const stage of [1, 2, 3]) {
    const live = await liveSolution(page);
    expect(live.stage).toBe(stage);
    await clickMesh(page, `m0-wof-button-${live.sol}`);
    await waitForBomb(page, (b) =>
      stage === 3
        ? b.modules[0]!.status === 'solved'
        : (b.modules[0]!.data as WhosOnFirstState).stage === stage + 1,
    );
  }

  const final = await readBomb(page);
  expect(final.strikes, 'the correct presses must not add strikes').toBe(1);
  await expect(inspectorRow(page, 'status')).toHaveText('solved');
  await expect(inspectorRow(page, 'bomb.solved')).toHaveText('true');
});

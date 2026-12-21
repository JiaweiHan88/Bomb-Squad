/**
 * Task 6 backfill — Wire Sequences on /dev/sandbox: the first genuinely
 * STATEFUL Medium module (multi-panel, up/down nav, cumulative-occurrence
 * auto-solve). Should-cut wires are recomputed from PUBLIC state via the
 * shared `shouldCut` (global reading order); the spec navigates the real
 * panels, cuts through the canvas, and covers both strikes: a wrong cut (wire
 * stays severed — physical-cut contract) and moving down too early (stays put).
 */
import { test, expect } from '@playwright/test';
import { shouldCut, type WireSequencesState } from '@bomb-squad/shared';
import { clickMesh, waitForBomb, waitForMesh } from '../helpers/canvas.js';
import { generateSandboxModule, inspectorRow } from '../helpers/sandbox.js';

/** Global index of panel p, slot s. */
function globalIndex(state: WireSequencesState, panel: number, slot: number): number {
  return state.panels.slice(0, panel).reduce((n, pl) => n + pl.wires.length, 0) + slot;
}

/**
 * Click the wire near its NUMBERED end (local -x runs back along the wire).
 * Wires cross mid-panel and may share a letter, but every wire starts at its own
 * number, so this is the one stretch no other wire can cover. It also avoids the
 * dead-centre raycast occluder noted in deferred-work.md.
 */
const WIRE_CLICK_OFFSET: [number, number, number] = [-0.15, 0, 0];

test('wire-sequences: nav + cumulative-occurrence cuts solve; a wrong cut and an early down both strike', async ({
  page,
}) => {
  // Deterministic seed choice: walk fixed candidates until panel 0 carries a
  // NON-should-cut wire AND a should-cut one (for the two strike legs). Generation is seeded, so the
  // chosen seed is identical on every run.
  let data!: WireSequencesState;
  let wrongGlobal = -1;
  for (const seed of ['7', '8', '9', '11', '13']) {
    data = await generateSandboxModule<WireSequencesState>(page, 'wire-sequences', seed);
    const wrongSlot = data.panels[0]!.wires.findIndex(
      (_, s) => !shouldCut(data, globalIndex(data, 0, s)),
    );
    const needsCut = data.panels[0]!.wires.some((_, s) => shouldCut(data, globalIndex(data, 0, s)));
    if (wrongSlot >= 0 && needsCut) {
      wrongGlobal = globalIndex(data, 0, wrongSlot);
      break;
    }
  }
  expect(wrongGlobal, 'no candidate seed produced both a should-cut and a non-should-cut wire on panel 0').not.toBe(-1);
  await waitForMesh(page, `m0-wseq-wire-0`);

  // Wrong cut → strike, and the wire stays PHYSICALLY severed (no re-strike
  // faucet: a repeat CUT on a severed wire is a no-op).
  await clickMesh(page, `m0-wseq-wire-${wrongGlobal}`, { offset: WIRE_CLICK_OFFSET });
  await expect(inspectorRow(page, 'strikes')).toHaveText('1');
  const struck = await waitForBomb(page, (b) => b.strikes === 1);
  const struckData = struck.modules[0]!.data as WireSequencesState;
  expect(struckData.panels[0]!.wires.map((w) => w.cut)).toContain(true);

  // Moving down with a should-cut wire still uncut → strike, panel unchanged.
  await clickMesh(page, `m0-wseq-nav-down`);
  await expect(inspectorRow(page, 'strikes')).toHaveText('2');
  const early = await waitForBomb(page, (b) => b.strikes === 2);
  expect((early.modules[0]!.data as WireSequencesState).currentPanel).toBe(0);

  // Solve: per panel, cut every should-cut wire (global reading order), then
  // navigate down. Auto-solves on the final should-cut cut — no submit.
  for (let p = 0; p < data.panels.length; p++) {
    for (let s = 0; s < data.panels[p]!.wires.length; s++) {
      const g = globalIndex(data, p, s);
      if (!shouldCut(data, g)) continue;
      await clickMesh(page, `m0-wseq-wire-${g}`, { offset: WIRE_CLICK_OFFSET });
      await waitForBomb(page, (b) => {
        const d = b.modules[0]!.data as WireSequencesState;
        return d.panels[p]!.wires[s]!.cut;
      });
    }
    const solvedNow = await waitForBomb(page, () => true);
    if (solvedNow.modules[0]!.status === 'solved') break;
    if (p < data.panels.length - 1) {
      await clickMesh(page, `m0-wseq-nav-down`);
      await waitForBomb(page, (b) => {
        const d = b.modules[0]!.data as WireSequencesState;
        return d.currentPanel === p + 1;
      });
    }
  }
  await expect(inspectorRow(page, 'status')).toHaveText('solved');
  await expect(inspectorRow(page, 'bomb.solved')).toHaveText('true');
  await expect(inspectorRow(page, 'strikes')).toHaveText('2'); // finishing each panel first never strikes
});

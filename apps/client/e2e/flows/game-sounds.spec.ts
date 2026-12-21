/**
 * In-game sounds (Story 10.1), driven through the real canvas in /dev/sandbox.
 * Asserts WHAT was played via the dev sound log; how it sounds is Jay's call.
 */
import { test, expect } from '@playwright/test';
import { solveWires, type BombContext, type WireColor } from '@bomb-squad/shared';
import { clickMesh, readBomb, waitForBomb, waitForMesh } from '../helpers/canvas.js';
import { generateSandboxModule } from '../helpers/sandbox.js';
import { heardCues, heardSounds } from '../helpers/sounds.js';

const count = (cues: string[], cue: string) => cues.filter((c) => c === cue).length;

test('wires: snip per real cut, buzzer on a strike, chime then fanfare on the solve', async ({ page }) => {
  const data = await generateSandboxModule<{ wires: { color: WireColor; cut: boolean }[] }>(page, 'wires', '7');
  await waitForMesh(page, 'm0-wire-0');
  const bomb = await readBomb(page);
  const correct = solveWires(data.wires.map((w) => w.color), bomb.context as BombContext);
  const wrong = data.wires.findIndex((_, i) => i !== correct);

  await clickMesh(page, `m0-wire-${wrong}`);
  await waitForBomb(page, (b) => b.strikes === 1);
  let heard = await heardCues(page);
  expect([count(heard, 'snip'), count(heard, 'strike')]).toEqual([1, 1]);

  // Severed wire: nothing left to cut, nothing to hear.
  await clickMesh(page, `m0-wire-${wrong}`);
  expect(count(await heardCues(page), 'snip')).toBe(1);

  await clickMesh(page, `m0-wire-${correct}`);
  await waitForBomb(page, (b) => b.solved);
  heard = await heardCues(page);
  expect([count(heard, 'snip'), count(heard, 'solve'), count(heard, 'fanfare')]).toEqual([2, 1, 1]);
});

test('simon and morse play in time with their lamps', async ({ page }) => {
  const simon = await generateSandboxModule<{ sequence: string[] }>(page, 'simon-says', '7');
  const note = ['red', 'blue', 'green', 'yellow'].indexOf(simon.sequence[0]!);
  await expect.poll(async () => (await heardSounds(page)).find((s) => s.cue === 'simon')?.note).toBe(note);

  await generateSandboxModule(page, 'morse-code', '7');
  await expect.poll(async () => count(await heardCues(page), 'morse')).toBeGreaterThan(2);
});

test('the mute switch silences the game and survives a reload', async ({ page }) => {
  await page.goto('/');
  const toggle = page.getByRole('switch', { name: 'Sound effects', exact: true });
  await toggle.click(); // mutes — the click itself must already be silent
  await expect(toggle).not.toBeChecked();
  expect(await heardCues(page)).toEqual([]);
  await page.reload();
  await expect(toggle).not.toBeChecked();
  await toggle.click();
  await expect(toggle).toBeChecked();
  await toggle.click();
  await toggle.click();
  await expect.poll(() => heardCues(page)).toContain('menu');
});

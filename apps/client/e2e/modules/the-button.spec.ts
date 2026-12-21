/**
 * TD-7 (coverage completion) — The Button on /dev/sandbox (Easy tier, Story 5.4).
 * A single press/hold button: the correct play (tap vs hold-and-release-at-a-
 * timer-digit) is recomputed from PUBLIC state (colour + label + the button's own
 * ctx) via the shared `decideButton`; the hold-release digit from the strip
 * colour via `releaseDigitFor` — never a baked answer (the module stores none).
 *
 * TAP vs HOLD is judged by press length (HOLD_THRESHOLD_MS): an instant click
 * is a tap; `clickMesh(..., { holdMs })` keeps the pointer down past the
 * threshold for a hold. The HOLD-answer spec drives all three outcomes via the
 * sandbox's frozen-clock control: a tap strikes; a hold released while the timer
 * does NOT show the strip's digit strikes; a hold released while it DOES solves.
 * RELEASE reads the frozen timer we set, so there is no live countdown. The
 * TAP-answer spec proves the mirror: a hold strikes, a tap solves.
 */
import { test, expect } from '@playwright/test';
import { decideButton, releaseDigitFor, HOLD_THRESHOLD_MS, type ButtonState } from '@bomb-squad/shared';
import { clickMesh, waitForBomb, waitForMesh } from '../helpers/canvas.js';
import { generateSandboxModule, inspectorRow } from '../helpers/sandbox.js';

/** Long enough past the threshold that frame jitter can't turn it into a tap. */
const HOLD = { holdMs: HOLD_THRESHOLD_MS + 300 };

/** Generate seeds in order until the instance's answer is `want`. */
async function instanceWithAnswer(page: import('@playwright/test').Page, want: 'tap' | 'hold') {
  for (let seed = 1; seed <= 60; seed++) {
    const data = await generateSandboxModule<ButtonState>(page, 'the-button', String(seed));
    if (decideButton(data.color, data.label, data.ctx) === want) return data;
  }
  throw new Error(`no ${want}-answer instance in seeds 1..60`);
}

/** Freeze the sandbox clock at `seconds` (single digit) and confirm it landed. */
async function setClock(page: import('@playwright/test').Page, seconds: number) {
  if (!Number.isInteger(seconds) || seconds < 0 || seconds > 9) {
    // The digits echo below assumes the m:ss shape [0, 0, s] — two-digit
    // seconds would time out with no hint why.
    throw new Error(`setClock: single-digit seconds only (got ${seconds})`);
  }
  const label = page.locator('label', { hasText: 'Clock seconds' });
  await label.locator('input').fill(String(seconds));
  await page.getByRole('button', { name: 'Set clock' }).click();
  // Deterministic wait: the sidebar echoes the frozen timer's digits, proving the
  // store timer is set before we release the button. (seconds 1..9 → "0:0s".)
  await expect(label).toContainText(`digits [0, 0, ${seconds}]`);
}

test('the-button (hold answer): a tap strikes, a hold on the wrong digit strikes, a hold on the right digit solves', async ({
  page,
}) => {
  // Deterministic: the ctx is the fixed sandbox context, so decideButton is
  // stable per seed and the first hold-answer seed is always the same one.
  const data = await instanceWithAnswer(page, 'hold');
  await waitForMesh(page, 'm0-button');

  const releaseDigit = releaseDigitFor(data.stripColor);
  const wrongSeconds = releaseDigit === 2 ? 3 : 2;
  // The frozen clock will show digits [0, 0, wrongSeconds]; NONE of them may
  // equal the strip digit, or the "wrong" release is silently correct. Guards a
  // future strip-table change mapping a colour to 0 (the two fixed zeros).
  expect(
    [0, wrongSeconds],
    'wrong-release timer digits must exclude the strip digit',
  ).not.toContain(releaseDigit);

  // Tapping a hold-answer button strikes, even with the right digit showing.
  await setClock(page, releaseDigit);
  await clickMesh(page, 'm0-button');
  await expect(inspectorRow(page, 'strikes')).toHaveText('1');
  await waitForBomb(page, (b) => b.strikes === 1 && b.modules[0]!.status !== 'solved');

  // Hold, then release while the timer shows a non-matching digit → strike.
  await setClock(page, wrongSeconds);
  await clickMesh(page, 'm0-button', HOLD);
  await expect(inspectorRow(page, 'strikes')).toHaveText('2');
  await waitForBomb(page, (b) => b.strikes === 2 && b.modules[0]!.status !== 'solved');

  // Hold, then release while the timer shows the strip's digit → solved.
  await setClock(page, releaseDigit);
  await clickMesh(page, 'm0-button', HOLD);
  await expect(inspectorRow(page, 'status')).toHaveText('solved');
  await expect(inspectorRow(page, 'bomb.solved')).toHaveText('true');
});

test('the-button (tap answer): holding strikes, a tap solves', async ({ page }) => {
  await instanceWithAnswer(page, 'tap');
  await waitForMesh(page, 'm0-button');

  await clickMesh(page, 'm0-button', HOLD);
  await expect(inspectorRow(page, 'strikes')).toHaveText('1');
  await waitForBomb(page, (b) => b.strikes === 1 && b.modules[0]!.status !== 'solved');

  await clickMesh(page, 'm0-button');
  await expect(inspectorRow(page, 'status')).toHaveText('solved');
  await expect(inspectorRow(page, 'bomb.solved')).toHaveText('true');
});

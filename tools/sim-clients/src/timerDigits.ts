/**
 * Timer-display digit extraction for the bots. `formatTimerDisplay` comes from
 * @bomb-squad/shared (the same formatter the client LCD and the server use);
 * `timerRemainingMs` mirrors the client's `apps/client/src/scenes/timerLcd.ts`,
 * which is not imported because apps/client pulls in React/three. The bot uses
 * these digits only to decide WHEN to release a held button — the server reads
 * the countdown itself to judge the release.
 *
 * NOTE on the clock: the bot uses `Date.now()` as the server-now estimate. The
 * server timer is server-epoch-ms; on localhost / in-process the skew is ~0
 * (the documented test environment). For remote runs a small skew is harmless —
 * it only shifts which second the hold releases on.
 */
import type { TimerState } from '@bomb-squad/shared';
import { formatTimerDisplay } from '@bomb-squad/shared';

/** M:SS / MM:SS, seconds floored — shared with the client LCD and the server. */
export { formatTimerDisplay };

/** Remaining ms within the current segment, clamped ≥ 0 (mirror of timerLcd.ts). */
export function timerRemainingMs(timer: TimerState, serverNowMs: number): number {
  const now = timer.pausedAt ?? serverNowMs;
  const remaining = timer.remainingAtStart - (now - timer.startedAt) * timer.speedMultiplier;
  return remaining > 0 ? remaining : 0;
}

/** The digits currently shown on the timer LCD (e.g. "4:05" → [4,0,5]). */
export function displayedTimerDigits(timer: TimerState, serverNowMs: number): number[] {
  return formatTimerDisplay(timerRemainingMs(timer, serverNowMs))
    .replace(/\D/g, '')
    .split('')
    .map(Number);
}

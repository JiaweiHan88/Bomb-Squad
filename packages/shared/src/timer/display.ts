/**
 * Countdown display formatting — shared so the client LCD and the server read
 * the SAME digits. The server needs them to judge time-dependent module rules
 * (The Button's "release when the timer shows a 4 in any position") from its
 * own clock instead of trusting digits the client claims to have seen.
 */

/**
 * M:SS (extends to MM:SS for ≥10-minute configs). Seconds are floored — the
 * display must never show a second that has not fully elapsed away.
 */
export function formatTimerDisplay(remainingMs: number): string {
  const totalSeconds = Math.floor(Math.max(0, remainingMs) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/** The digits shown on the countdown for `remainingMs`, e.g. 103 000 ms ("1:43") → [1, 4, 3]. */
export function timerDisplayDigits(remainingMs: number): number[] {
  return formatTimerDisplay(remainingMs)
    .replace(/\D/g, '')
    .split('')
    .map(Number);
}

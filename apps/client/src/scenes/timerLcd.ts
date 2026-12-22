/**
 * Pure timer-LCD math (no React, no three.js) — Story 4.4.
 *
 * The client never runs its own countdown: it renders the server's TimerState
 * descriptor (ADR-005) by re-evaluating the within-segment formula every frame.
 * Segment rebasing (resume, strike escalation) is the server's job — see the
 * segment-reset convention in packages/shared/src/types/timer.ts.
 */
import type { StrikeCount, TimerState } from '@bomb-squad/shared';

/**
 * Remaining ms within the current timer segment, clamped to ≥ 0.
 * AC3: the extrapolated zero is a display floor — never negative, never an
 * event. When pausedAt is set the clock is frozen (pausedAt substitutes now).
 */
export function timerRemainingMs(timer: TimerState, serverNowMs: number): number {
  const now = timer.pausedAt ?? serverNowMs;
  const remaining = timer.remainingAtStart - (now - timer.startedAt) * timer.speedMultiplier;
  return remaining > 0 ? remaining : 0;
}

/** M:SS countdown formatting — shared with the server, which judges timer digits. */
export { formatTimerDisplay } from '@bomb-squad/shared';

/**
 * Unlit-segment ghost layer for a display string: every digit becomes 8 (the
 * DSEG all-segments-lit glyph); the colon survives. DSEG7's fixed-width digits
 * make the ghost a perfect underlay with zero per-digit position math.
 */
export function timerGhostFor(display: string): string {
  return display.replace(/\d/g, '8');
}

/** Under this remaining time the LCD glow pulses on the second (EXPERIENCE.md). */
export const LCD_PULSE_THRESHOLD_MS = 10_000;
/** Base glow intensity multiplier (DESIGN componentSpec.timer glow). */
export const LCD_GLOW_BASE = 1;
/** "+20% glow intensity per strike" (DESIGN componentSpec.timer pulseOnStrike). */
export const LCD_GLOW_STRIKE_STEP = 0.2;
/** Peak pulse boost at the instant the displayed second flips. */
export const LCD_GLOW_PULSE_BOOST = 0.9;

/**
 * Complete glow-intensity description, applied verbatim by the component (the
 * LCD's single animated scalar — digits NEVER animate, AC2):
 *  - base + 20% per strike;
 *  - under 10s remaining, a pulse phase-locked to the digit change: peak right
 *    after the displayed second flips, decaying to nothing as the next flip
 *    approaches (a paused/dead clock has frozen remaining → frozen glow);
 *  - reducedMotion strips the pulse, keeping the static strike-adjusted base.
 */
export function lcdGlowIntensity(
  remainingMs: number,
  strikes: StrikeCount,
  reducedMotion: boolean,
): number {
  const base = LCD_GLOW_BASE + strikes * LCD_GLOW_STRIKE_STEP;
  if (reducedMotion) return base;
  if (remainingMs <= 0 || remainingMs >= LCD_PULSE_THRESHOLD_MS) return base;
  // Time since the displayed second flipped, as a 0→1 phase: remaining just
  // dropped past a whole second when remaining % 1000 is just under 1000.
  const phase = (1000 - (remainingMs % 1000)) / 1000;
  return base + LCD_GLOW_PULSE_BOOST * (1 - phase);
}

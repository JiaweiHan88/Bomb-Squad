import type { RoundOutcome } from '@bomb-squad/shared';
import { ROUND_DEFUSED_LABEL, ROUND_FAILED_LABEL } from './copy.js';

/**
 * Defused ✓ / detonated ✗ for one scoreboard round, shared by the between-rounds
 * and final scoreboards. The glyph carries the meaning; colour only reinforces it.
 */
export default function RoundOutcomeMark({ outcome }: { outcome: RoundOutcome }) {
  const defused = outcome === 'defused';
  return (
    <span
      role="img"
      aria-label={defused ? ROUND_DEFUSED_LABEL : ROUND_FAILED_LABEL}
      className={defused ? 'text-led-green' : 'text-led-red'}
    >
      {defused ? '✓' : '✗'}
    </span>
  );
}

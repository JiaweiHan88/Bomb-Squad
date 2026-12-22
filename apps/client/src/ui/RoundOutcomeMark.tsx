import type { RoundOutcome } from '@bomb-squad/shared';
import { ROUND_ABORTED_LABEL, ROUND_DEFUSED_LABEL, ROUND_FAILED_LABEL } from './copy.js';

/**
 * Defused ✓ / detonated ✗ / aborted ⊘ for one scoreboard round, shared by the
 * between-rounds and final scoreboards. The glyph carries the meaning; colour
 * only reinforces it. An aborted round scores like a failure, so it stays red.
 */
export default function RoundOutcomeMark({ outcome }: { outcome: RoundOutcome }) {
  const defused = outcome === 'defused';
  const aborted = outcome === 'aborted';
  const label = defused ? ROUND_DEFUSED_LABEL : aborted ? ROUND_ABORTED_LABEL : ROUND_FAILED_LABEL;
  return (
    <span role="img" aria-label={label} title={label} className={defused ? 'text-led-green' : 'text-led-red'}>
      {defused ? '✓' : aborted ? '⊘' : '✗'}
    </span>
  );
}

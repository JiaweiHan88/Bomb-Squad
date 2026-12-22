import type { RoundModuleTally as Tally } from '@bomb-squad/shared';
import { SCOREBOARD_MODULES } from './copy.js';

/**
 * "4/7 modules" beside a scoreboard round row. Renders nothing for an unknown
 * tally (a round recorded before tallies existed, or a bomb that could not be
 * read) — never a misleading 0.
 */
export default function RoundModuleTally({ tally }: { tally: Tally | null | undefined }) {
  if (tally === null || tally === undefined) return null;
  return (
    <span className="font-mono text-xs uppercase tracking-wide text-ink-muted tabular-nums">
      {SCOREBOARD_MODULES(tally.solved, tally.total)}
    </span>
  );
}

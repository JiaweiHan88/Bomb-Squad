import { makeSeededRng } from '../../seeding/index.js';
import {
  MAX_OCCURRENCE,
  WIRE_SEQ_COLORS,
  WIRE_SEQ_LETTERS,
  WIRE_SEQ_MAX_TOTAL_WIRES,
  WIRE_SEQ_PANEL_COUNT,
  WIRE_SEQ_SLOTS,
  type WireSeqPanel,
  type WireSeqWire,
  type WireSequencesState,
} from './types.js';
import { hasCrossedWires, maxColorOccurrence, panelNeedsCut } from './solve.js';

const MIN_WIRES_PER_PANEL = 1;
const MAX_WIRES_PER_PANEL = WIRE_SEQ_SLOTS;
const MAX_ATTEMPTS = 10000;

/**
 * Pure, seeded instance generator — the ONLY place randomness is allowed in a
 * module, and only via makeSeededRng (Math.random is banned project-wide).
 * Synchronous and CPU-cheap. `ctx` is unused — Wire Sequences has no
 * bomb-context rule (like keypads/whos-on-first), so the signature takes seed
 * alone.
 *
 * Algorithm:
 *  1. Always WIRE_SEQ_PANEL_COUNT (4) panels.
 *  2. Per panel, seeded wire count (1–3) in distinct seeded slots, each wire a
 *     seeded colour + letter, all cut: false; currentPanel starts at 0.
 *  3. VALIDATE-THEN-REROLL from the SAME seeded stream until ALL hold:
 *       (i)   the LAST panel has ≥1 should-cut wire, so no panel can be skipped
 *             (this also means the instance is never born-solved — AC1),
 *       (ii)  at least one panel has crossed wires, so tracing is needed, and
 *       (iii) at most WIRE_SEQ_MAX_TOTAL_WIRES (9) wires in all — which also
 *             keeps every colour within the table's 9 occurrences.
 *     Cap the loop and throw loud if unsatisfiable (a thrown round is
 *     debuggable; a silent born-solved/unsolvable puzzle is not).
 *
 * The answer is NOT stored: the reducer recomputes shouldCut/isSolved from the
 * public panels + CUT_RULES at cut-time (wires AI1 — nothing secret in state).
 */
const totalWires = (state: WireSequencesState): number =>
  state.panels.reduce((n, panel) => n + panel.wires.length, 0);

export function generateWireSequences(seed: number): WireSequencesState {
  const rng = makeSeededRng(seed); // asserts non-negative integer seed
  const randInt = (n: number): number => Math.floor(rng() * n);
  const pick = <T>(arr: readonly T[]): T => arr[randInt(arr.length)];

  const draw = (): WireSequencesState => {
    const panels: WireSeqPanel[] = Array.from({ length: WIRE_SEQ_PANEL_COUNT }, () => {
      const wireCount = MIN_WIRES_PER_PANEL + randInt(MAX_WIRES_PER_PANEL - MIN_WIRES_PER_PANEL + 1);
      // Drop random slots until wireCount remain — stays sorted (reading order).
      const slots = Array.from({ length: WIRE_SEQ_SLOTS }, (_, i) => i);
      while (slots.length > wireCount) slots.splice(randInt(slots.length), 1);
      const wires: WireSeqWire[] = slots.map((slot) => ({
        slot,
        color: pick(WIRE_SEQ_COLORS),
        letter: pick(WIRE_SEQ_LETTERS),
        cut: false,
      }));
      return { wires };
    });
    return { panels, currentPanel: 0 };
  };

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const state = draw();
    if (
      panelNeedsCut(state, state.panels.length - 1) &&
      state.panels.some(hasCrossedWires) &&
      totalWires(state) <= WIRE_SEQ_MAX_TOTAL_WIRES &&
      maxColorOccurrence(state) <= MAX_OCCURRENCE
    ) {
      return state;
    }
  }

  /* istanbul ignore next -- unreachable: a valid instance is found in a handful of tries */
  throw new Error('wire-sequences: could not generate an in-domain instance with a last-panel cut and crossed wires');
}

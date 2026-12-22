/**
 * keypads — The Keypads module (Story 6.1, FR24). First Medium-tier module.
 *
 * A 2×2 grid of four symbol buttons. Exactly one of six reference columns (each
 * seven symbols, listed top-to-bottom) contains all four symbols shown on the
 * keypad; the team must press the four buttons in the order their symbols appear
 * top-to-bottom in that unique column. A press out of order is a strike.
 *
 * No stored answer (wires AI1 / passwords convention): the solution column and
 * press order are NEVER stored in state. They are derivable from public data —
 * generation guarantees exactly one reference column contains all four `keys`,
 * and the press order is that column's top-to-bottom ordering. Each PRESS
 * recomputes the expected order from the public KEYPAD_COLUMNS table; nothing
 * secret rides in state or crosses to the client (the column table is public
 * manual content).
 *
 * Like passwords (and unlike the-button) there is no live-timer dependency and
 * no colour cue — Keypads is pure press-in-order validated against a public
 * column table.
 */

/** Module identifier — kebab-case (project naming convention). */
export const KEYPADS_MODULE_ID = 'keypads';

/** The keypad is a 2×2 grid: four buttons (0=TL, 1=TR, 2=BL, 3=BR). */
export const KEY_COUNT = 4;
/**
 * Six reference columns in the manual. Named KEYPAD_-prefixed (not the passwords
 * `COLUMN_COUNT`) — the shared barrel re-exports every module's public names, so
 * a bare `COLUMN_COUNT` would collide with passwords' five keypad columns.
 */
export const KEYPAD_COLUMN_COUNT = 6;
/** Each reference column lists seven symbols, top-to-bottom. */
export const SYMBOLS_PER_COLUMN = 7;

/**
 * The canonical symbol vocabulary — stable kebab-case ids naming this game's
 * own drawn symbols. How a symbol looks is a RENDERING concern (see
 * KEYPAD_SYMBOL_ART in symbols.ts); the reducer, solver and generator treat
 * these ids as opaque, so the artwork can change without touching any logic.
 */
export const KEYPAD_SYMBOLS = [
  'forked-stem',
  'zigzag-dot',
  'double-arc',
  'eye-slit',
  'coil',
  'down-triangle-dot',
  'split-ring',
  'stepped-hook',
  'slant-bars',
  'ringed-stem',
  'brackets-dot',
  'tent-curl',
  'linked-loops',
  'half-disc-bars',
  'x-dots',
  'angle-arc',
  'nested-corners',
  'wave-dots',
  'diamond-stem',
  'hex-bar',
  'struck-s',
  'twin-wedges',
  'asterisk',
  'three-rings',
  'back-hooks',
  'crescent-bar',
  'corner-ticks-dot',
] as const;

export type SymbolId = (typeof KEYPAD_SYMBOLS)[number];

/**
 * The SIX reference columns (GDD Module 3: Keypads). The column STRUCTURE —
 * which positions share a symbol across columns — follows the classic layout;
 * the symbols themselves are this game's own drawings. `KEYPAD_COLUMNS[c]` is
 * column c's seven symbol ids in TOP-TO-BOTTOM order (index 0 = top). The order is load-bearing — it IS the
 * press order. Distinct symbols recur across columns (e.g. double-arc in cols 1/3,
 * wave-dots in cols 4/5), but no two columns share more than 3
 * symbols (< KEY_COUNT) — the invariant that makes every 4-subset's solution
 * column unambiguous (AC1). A pinned test asserts the pairwise overlap stays
 * below KEY_COUNT; generation additionally verifies uniqueness per instance.
 *
 * ONE constant, THREE consumers: the generator picks a target column + 4
 * symbols, the solver finds the unique containing column and its top-to-bottom
 * order, and the manual renders the whole table. They cannot diverge.
 */
export const KEYPAD_COLUMNS: ReadonlyArray<ReadonlyArray<SymbolId>> = [
  // Col 1
  ['forked-stem', 'zigzag-dot', 'double-arc', 'eye-slit', 'coil', 'down-triangle-dot', 'split-ring'],
  // Col 2
  ['stepped-hook', 'forked-stem', 'split-ring', 'slant-bars', 'ringed-stem', 'down-triangle-dot', 'brackets-dot'],
  // Col 3
  ['tent-curl', 'linked-loops', 'slant-bars', 'half-disc-bars', 'x-dots', 'double-arc', 'ringed-stem'],
  // Col 4
  ['angle-arc', 'nested-corners', 'wave-dots', 'coil', 'half-disc-bars', 'brackets-dot', 'diamond-stem'],
  // Col 5
  ['hex-bar', 'diamond-stem', 'wave-dots', 'struck-s', 'nested-corners', 'twin-wedges', 'asterisk'],
  // Col 6
  ['angle-arc', 'stepped-hook', 'three-rings', 'back-hooks', 'hex-bar', 'crescent-bar', 'corner-ticks-dot'],
] as const;

export interface KeypadsState {
  /** `keys[i]` is the symbol id shown on grid position i (0=TL,1=TR,2=BL,3=BR). */
  readonly keys: ReadonlyArray<SymbolId>;
  /** Ordered grid indices pressed correctly so far (the team's progress). */
  readonly pressed: ReadonlyArray<number>;
}

/** Defuser action: press one grid button. Actions reach the reducer as `unknown`. */
export type KeypadsAction = { type: 'PRESS'; keyIndex: number };

/** Lifecycle action forwarded whole by the bomb reducer (see types/actions.ts). */
export type KeypadsReset = { type: 'MODULE_RESET' };

/** Runtime guard: actions reach reducers as `unknown` (untrusted input). */
export function isKeypadsAction(action: unknown): action is KeypadsAction | KeypadsReset {
  if (typeof action !== 'object' || action === null || !('type' in action)) return false;
  const type = (action as { type: unknown }).type;
  if (type === 'MODULE_RESET') return true;
  if (type !== 'PRESS') return false;
  return typeof (action as { keyIndex?: unknown }).keyIndex === 'number';
}

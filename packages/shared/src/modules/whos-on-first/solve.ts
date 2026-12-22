import {
  DISPLAY_POSITIONS,
  LABEL_PRIORITIES,
  BUTTON_COUNT,
  WOF_STAGE_COUNT,
  type WhosOnFirstBoard,
  type WhosOnFirstState,
} from './types.js';

/**
 * Pure solver helpers — all read the single shared DISPLAY_POSITIONS /
 * LABEL_PRIORITIES constants, so the generator's solvability check, the reducer's
 * press validation, and the manual cannot disagree about either table.
 *
 * No answer is stored: every helper recomputes from the public display + labels.
 * The per-board helpers take ONE stage's board; `currentBoard` picks the live one.
 */

/**
 * The board for the module's current stage, or null for a malformed state
 * (stage out of 1..WOF_STAGE_COUNT, or a missing board — never produced by
 * generate; the guard protects the reducer's untrusted path).
 */
export function currentBoard(state: WhosOnFirstState): WhosOnFirstBoard | null {
  const { stage, boards } = state;
  if (!Number.isInteger(stage) || stage < 1 || stage > WOF_STAGE_COUNT) return null;
  if (!Array.isArray(boards)) return null;
  return boards[stage - 1] ?? null;
}

/**
 * STEP 1 — the button position (0–5) to READ for `display`, or -1 for an unknown
 * display word (the generator only emits known words; the guard protects the
 * reducer's untrusted path).
 */
export function readPosition(display: string): number {
  return Object.prototype.hasOwnProperty.call(DISPLAY_POSITIONS, display) ? DISPLAY_POSITIONS[display] : -1;
}

/** The label at the Step-1 read position, or '' if the display/position is invalid. */
export function readLabel(board: WhosOnFirstBoard): string {
  const pos = readPosition(board.display);
  if (pos < 0 || pos >= board.labels.length) return '';
  return board.labels[pos];
}

/**
 * STEP 2 — the button index to press: the first word in the read label's priority
 * list that is present among the six buttons. Returns -1 for a malformed instance
 * (unknown display, or a read label with no priority list, or no list word on the
 * module) — never produced by generate, which guarantees a solution exists.
 */
export function solutionIndex(board: WhosOnFirstBoard): number {
  const label = readLabel(board);
  if (label === '') return -1;
  // Prototype-safe own-key check (mirror readPosition): a malformed label like
  // 'constructor' must not resolve an inherited Object.prototype member.
  if (!Object.prototype.hasOwnProperty.call(LABEL_PRIORITIES, label)) return -1;
  const list = LABEL_PRIORITIES[label];
  for (const word of list) {
    const idx = board.labels.indexOf(word);
    if (idx !== -1) return idx;
  }
  return -1;
}

/** Is `buttonIndex` the module's solution press? Pure helper shared by the reducer. */
export function isCorrectPress(board: WhosOnFirstBoard, buttonIndex: number): boolean {
  const sol = solutionIndex(board);
  return sol !== -1 && sol === buttonIndex && buttonIndex < BUTTON_COUNT;
}

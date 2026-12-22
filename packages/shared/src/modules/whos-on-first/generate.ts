import { makeSeededRng } from '../../seeding/index.js';
import {
  BUTTON_COUNT,
  DISPLAY_WORDS,
  LABEL_FAMILIES,
  WOF_STAGE_COUNT,
  type WhosOnFirstBoard,
  type WhosOnFirstState,
} from './types.js';
import { solutionIndex } from './solve.js';

/**
 * Pure, seeded instance generator — the ONLY place randomness is allowed, and
 * only via makeSeededRng (Math.random is banned project-wide). Synchronous and
 * CPU-cheap (called for all modules at round start). `ctx` is unused — Who's on
 * First has no bomb-context rule (same as generateKeypads/generatePasswords).
 *
 * Algorithm, once per stage (WOF_STAGE_COUNT boards, generated up front like
 * memory's stages so the reducer stays pure and a reset replays them):
 *  1. Pick a display word from the 28 (seeded).
 *  2. Pick one of the two label families, then SIX distinct labels from it
 *     (seeded Fisher–Yates, take the first six).
 *  3. Re-roll a board identical to the previous stage's, so advancing a stage
 *     always visibly changes the module (astronomically rare; bounded loop).
 *
 * Solvability is STRUCTURAL, not by re-roll: Step 1 maps the display to a
 * position that always exists (6 buttons); the label there is one of the six
 * buttons and always appears in its own priority list, so a first-match always
 * exists. We assert solutionIndex is valid as a never-happens safety net (a
 * thrown round is debuggable; a silent unsolvable puzzle is not).
 *
 * The answer is NOT stored: each PRESS recomputes it from the public tables +
 * the current public board (wires AI1 / keypads / passwords).
 */
export function generateWhosOnFirst(seed: number): WhosOnFirstState {
  const rng = makeSeededRng(seed); // asserts non-negative integer seed
  const randInt = (n: number): number => Math.floor(rng() * n);

  const drawBoard = (): WhosOnFirstBoard => {
    const display = DISPLAY_WORDS[randInt(DISPLAY_WORDS.length)];
    const family = LABEL_FAMILIES[randInt(LABEL_FAMILIES.length)];
    // Fisher–Yates over the family's indices; take the first BUTTON_COUNT.
    const idx = Array.from({ length: family.length }, (_, i) => i);
    for (let i = idx.length - 1; i > 0; i--) {
      const j = randInt(i + 1);
      [idx[i], idx[j]] = [idx[j], idx[i]];
    }
    return { display, labels: idx.slice(0, BUTTON_COUNT).map((i) => family[i]) };
  };

  const sameBoard = (a: WhosOnFirstBoard, b: WhosOnFirstBoard): boolean =>
    a.display === b.display && a.labels.every((l, i) => l === b.labels[i]);

  const boards: WhosOnFirstBoard[] = [];
  for (let stage = 0; stage < WOF_STAGE_COUNT; stage++) {
    let board = drawBoard();
    const prev = boards[stage - 1];
    for (let tries = 0; prev && sameBoard(board, prev) && tries < 8; tries++) board = drawBoard();
    /* istanbul ignore next -- unreachable: the read label is always one of the six buttons */
    if (solutionIndex(board) === -1) {
      throw new Error('whos-on-first: generated an unsolvable instance');
    }
    boards.push(board);
  }

  return { boards, stage: 1 };
}

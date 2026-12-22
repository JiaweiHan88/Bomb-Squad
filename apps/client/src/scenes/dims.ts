/**
 * Bomb case dimensions + bay positions (pure — no React, no three.js).
 *
 * The bomb is a carry case with a 3×2 grid of SQUARE module bays on the front
 * and on the back. The timer is a bay of its own (front, top-left), so 11
 * modules + timer fill both faces.
 */

export const COLS = 3;
export const ROWS = 2;
/** Slot pitch (centre to centre). */
export const CELL = 1.0;
/** Outer edge of a bay's metal bezel. */
export const BAY = 0.93;
/** Inner (recessed) module face. Module bodies stay inside ±0.38. */
export const BAY_INNER = 0.8;
/** Width of the painted frame around the bay grid. */
export const FRAME = 0.22;
export const FACE_W = COLS * CELL + 2 * FRAME; // 3.44
export const FACE_H = ROWS * CELL + 2 * FRAME; // 2.44
export const DEPTH = 1.3;
/** 45° cut on the four long edges of the case. */
export const CHAMFER = 0.2;
/** How far the painted frame stands proud of the dark face panel. */
export const FRAME_T = 0.07;
/** z of the dark face panel that the bays are mounted on. */
export const PANEL_Z = DEPTH / 2 - FRAME_T;

export const HALF_W = FACE_W / 2;
export const HALF_H = FACE_H / 2;
export const SLOTS_PER_FACE = COLS * ROWS;
/** Bays on the whole case: one grid on the front, one on the back. */
export const BAY_COUNT = SLOTS_PER_FACE * 2;

export interface Slot {
  index: number;
  position: [number, number, number];
  /** +1 = front face (+z), −1 = back face (−z). */
  face: 1 | -1;
}

/** Slot 0 is the timer; module i sits in slot i + 1. */
export const TIMER_SLOT = 0;

export function slotFor(index: number): Slot {
  const face: 1 | -1 = Math.floor(index / SLOTS_PER_FACE) % 2 === 0 ? 1 : -1;
  const onFace = index % SLOTS_PER_FACE;
  const col = onFace % COLS;
  const row = Math.floor(onFace / COLS);
  return {
    index,
    face,
    // x mirrors on the back face so the grid reads left-to-right when faced.
    position: [(col - (COLS - 1) / 2) * CELL * face, ((ROWS - 1) / 2 - row) * CELL, face * PANEL_Z],
  };
}

/** Deterministic 0..1 hash for per-part visual variation (never game logic). */
export function hash01(a: number, b = 0, c = 0): number {
  let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

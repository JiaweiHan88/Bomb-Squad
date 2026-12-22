/**
 * Deterministic seeded bomb generation (architecture Pattern 4): config →
 * templateSeed → shared layout → per-team frozen BombContext + module data →
 * BombState. Pure TypeScript, zero deps, callable from the server helper
 * (initializeRoundBombs) or any sandbox. The server keeps only the I/O wrapper.
 */
export {
  generateBombContext,
  INDICATOR_LABELS,
  MAX_BATTERIES,
  MAX_INDICATORS,
  PORT_TYPES,
  SERIAL_LENGTH,
  SERIAL_LETTERS,
} from './bombContext.js';
export { generateLayout } from './layout.js';
export { MAX_MODULE_COUNT, MIN_MODULE_COUNT, STRIKE_LIMIT } from './limits.js';
export { generateRoundBombs } from './assembleBomb.js';

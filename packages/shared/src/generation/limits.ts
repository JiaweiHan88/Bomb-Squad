import type { StrikeCount } from '../types/index.js';

/**
 * Hard limits of a bomb, in one place so rules text (the new-player
 * introduction) and generation read the same numbers.
 */

/** Fewest modules a bomb carries (RoundConfig.moduleCount lower bound). */
export const MIN_MODULE_COUNT = 3;

/**
 * Most modules a bomb carries: the case has 3×2 bays on the front and on the
 * back, and the front top-left bay holds the timer — 11 bays for modules.
 */
export const MAX_MODULE_COUNT = 11;

/**
 * The strike that sets the bomb off. Strikes are team-wide for the whole bomb;
 * the timer bay shows one light per survivable strike (STRIKE_LIMIT - 1).
 * Tied to the StrikeCount type: it must be that type's largest member.
 */
export const STRIKE_LIMIT = 3 satisfies StrikeCount;

// Compile-time tie: StrikeCount must be exactly 0…STRIKE_LIMIT, so changing
// one without the other fails typecheck.
type Assert<T extends true> = T;
export type _StrikeLimitIsLargestStrikeCount = Assert<
  Exclude<StrikeCount, 0 | 1 | 2 | typeof STRIKE_LIMIT> extends never
    ? Exclude<StrikeCount, 0 | 1 | 2> extends typeof STRIKE_LIMIT
      ? true
      : false
    : false
>;

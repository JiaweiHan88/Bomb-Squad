import type { ModuleState, Reducer } from '../../types/index.js';
import { isButtonAction, HOLD_THRESHOLD_MS, type ButtonState } from './types.js';
import { decideButton, releaseDigitFor } from './solve.js';

/**
 * Pure reducer for The Button module.
 *
 * Interaction model (matches modulePressHoldHandlers, which never measures hold
 * duration): the only verbs are PRESS (pointer-down) and RELEASE (pointer-up),
 * each stamped with its instant `at`; the reducer judges what the pair meant
 * from the GDD rule decision.
 *
 *  - PRESS → `held: true`, `heldSince: at`. No solve / strike yet. Idempotent
 *    while already held (the first press's instant stands).
 *  - RELEASE → the press lasted `at - heldSince`. Shorter than
 *    HOLD_THRESHOLD_MS was a TAP, otherwise a HOLD.
 *      · TAP-answer button: a tap solves; a hold is a strike.
 *      · HOLD-answer button: a tap is a strike; a hold solves iff the displayed
 *        timer shows the strip's digit in any position
 *        (`timerDigits.includes(...)`), otherwise a strike.
 *    RELEASE always clears `held` / `heldSince`.
 *
 * Contract obligations (project-context Testing Rules):
 *  - Actions arrive as `unknown` (untrusted) — guard, never throw.
 *  - Never mutate input state; return new objects via spread.
 *  - 'struck' is TRANSIENT: the bomb reducer rolls it into a team strike and
 *    re-arms the module (4.3/5.3 roll-up contract).
 *  - solved-inert: actions on a solved module are no-ops.
 *  - MODULE_RESET (forwarded whole, bypassing the bomb reducer's solved guard)
 *    re-arms and un-holds; the generated layout/strip is preserved.
 *  - No Date.now(), no Math.random(), no I/O — time enters only as the actions'
 *    `at` and RELEASE's `timerDigits`.
 */
export const buttonReducer: Reducer<ModuleState<ButtonState>, unknown> = (state, action) => {
  if (!isButtonAction(action)) return state; // guard: malformed/unknown action → no-op

  if (action.type === 'MODULE_RESET') {
    return state.status === 'armed' && !state.data.held
      ? state // already in the reset shape — avoid a needless new object
      : { ...state, status: 'armed', data: { ...state.data, held: false, heldSince: null } };
  }

  // Defense-in-depth: the bomb reducer keeps solved modules inert, but the
  // module reducer must be safe standalone (the sandbox runs it directly).
  if (state.status === 'solved') return state;

  if (action.type === 'PRESS') {
    if (state.data.held) return state; // idempotent: already held
    return { ...state, data: { ...state.data, held: true, heldSince: action.at } };
  }

  // RELEASE
  if (!state.data.held) return state; // a release with no matching press is a no-op

  // A held state without a press instant (malformed / pre-timing data) measures
  // as a zero-length press, i.e. a tap — never a throw.
  const heldFor = action.at - (state.data.heldSince ?? action.at);
  const wasHold = heldFor >= HOLD_THRESHOLD_MS;

  const decision = decideButton(state.data.color, state.data.label, state.data.ctx);
  const solved =
    decision === 'tap'
      ? !wasHold
      : wasHold && action.timerDigits.includes(releaseDigitFor(state.data.stripColor));

  return {
    ...state,
    status: solved ? 'solved' : 'struck',
    data: { ...state.data, held: false, heldSince: null },
  };
};

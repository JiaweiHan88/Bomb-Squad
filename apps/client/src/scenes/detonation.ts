import { useEffect, useState } from 'react';
import { useGameStore } from '../store/gameStore.js';
import { useUiStore } from '../store/uiStore.js';

/**
 * The detonation, as presentation state.
 *
 * The server's verdict is `resolution` (set from the live BOMB_EXPLODED event,
 * never from a snapshot, so a reconnect cannot replay a blast). The moment a
 * failed outcome lands, this stamps `uiStore.detonatedAt`; the bomb scene plays
 * the blast from that timestamp, and the app keeps the round surface mounted
 * for DETONATION_HOLD_MS so the blast is not cut off by the scoreboard — the
 * server enters 'between-rounds' in the same tick it announces the explosion.
 *
 * An aborted round is not a detonation: nothing blows up.
 */

/** How long the round surface stays up after the bomb goes off. */
export const DETONATION_HOLD_MS = 2_600;
/** The verdict banner waits this long, so it does not tint the fireball. */
export const DETONATION_BANNER_DELAY_MS = 1_100;

export type DetonationPhase = 'none' | 'blast' | 'aftermath' | 'over';

/** Pure: where in the blast `elapsedMs` falls. */
export function detonationPhase(elapsedMs: number | null): DetonationPhase {
  if (elapsedMs === null || !Number.isFinite(elapsedMs)) return 'none';
  if (elapsedMs < DETONATION_BANNER_DELAY_MS) return 'blast';
  if (elapsedMs < DETONATION_HOLD_MS) return 'aftermath';
  return 'over';
}

const isDetonation = (outcome: string | undefined): boolean =>
  outcome === 'exploded' || outcome === 'time-expired';

let installed = false;

/**
 * Follow the game store for the lifetime of the page. Idempotent; call once
 * from the app bootstrap. Returns nothing to undo on purpose: both stores
 * outlive every component.
 *
 * The stamp is dropped again when the verdict clears (BOMB_INIT), and as soon
 * as the session moves on to anything but the between-rounds scoreboard — a
 * new round's bomb must never open already blown up.
 */
export function installDetonationWatch(): void {
  if (installed) return;
  installed = true;
  let previous = useGameStore.getState();
  useGameStore.subscribe((state) => {
    const was = isDetonation(previous.resolution?.outcome);
    const now = isDetonation(state.resolution?.outcome);
    const movedOn =
      state.session?.status !== previous.session?.status && state.session?.status !== 'between-rounds';
    previous = state;
    const ui = useUiStore.getState();
    if (now && !was) ui.setDetonatedAt(performance.now());
    else if ((!now || movedOn) && ui.detonatedAt !== null) ui.setDetonatedAt(null);
  });
}

/** The current phase of the blast, re-rendering only when it changes. */
export function useDetonationPhase(): DetonationPhase {
  const detonatedAt = useUiStore((s) => s.detonatedAt);
  const [phase, setPhase] = useState<DetonationPhase>(() =>
    detonationPhase(detonatedAt === null ? null : performance.now() - detonatedAt),
  );

  useEffect(() => {
    if (detonatedAt === null) {
      setPhase('none');
      return;
    }
    const elapsed = performance.now() - detonatedAt;
    setPhase(detonationPhase(elapsed));
    const timers = [DETONATION_BANNER_DELAY_MS, DETONATION_HOLD_MS]
      .filter((at) => at > elapsed)
      .map((at) => window.setTimeout(() => setPhase(detonationPhase(performance.now() - detonatedAt)), at - elapsed + 4));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [detonatedAt]);

  return phase;
}

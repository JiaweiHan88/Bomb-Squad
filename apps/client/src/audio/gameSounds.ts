import {
  BUTTON_MODULE_ID,
  SIMON_COLORS,
  SIMON_SAYS_MODULE_ID,
  type BombState,
  type ModuleState,
  type StrikeCount,
} from '@bomb-squad/shared';
import { useGameStore } from '../store/gameStore.js';
import { useUiStore } from '../store/uiStore.js';
import { isModuleInteractionReadOnly } from '../modules/interaction.js';
import {
  BUTTON,
  CHIME_MODULES,
  EXPLOSION,
  FANFARE,
  MORSE,
  SIMON,
  SNIP,
  SOLVE,
  STRIKE,
  TICK,
  TICK_LEVELS,
  type DemoHit,
  type SoundCue,
} from './cues.js';
import { playHits, playSound } from './player.js';

/**
 * Which sound goes with which game moment (Story 10.1).
 *
 * Who hears what:
 * - Strikes, solves and round endings follow the server's bomb events, so the
 *   Defuser, Experts and lounge all hear them.
 * - Ticks, clicks, Simon tones and Morse beeps are Defuser-only. Simon and Morse
 *   would otherwise hand Experts what the Defuser is meant to describe, and
 *   several laptops ticking in one room drift apart.
 */

interface ActionSound {
  cue: SoundCue;
  hits: readonly DemoHit[];
}

/** One click = the key going down and coming back up. */
const CLICK: ActionSound = { cue: BUTTON, hits: [{ at: 0, note: 0 }, { at: 0.09, note: 1 }] };
const KEY_DOWN: ActionSound = { cue: BUTTON, hits: [{ at: 0, note: 0 }] };
const KEY_UP: ActionSound = { cue: BUTTON, hits: [{ at: 0, note: 1 }] };

interface WireLike {
  cut?: boolean;
}

/** Is the wire a CUT action names already severed? Wire Sequences counts wires
 *  across all panels; the other two modules keep one flat list. */
function isAlreadyCut(data: unknown, wireIndex: number): boolean {
  const { wires, panels } = data as {
    wires?: readonly WireLike[];
    panels?: readonly { wires: readonly WireLike[] }[];
  };
  const all = wires ?? panels?.flatMap((p) => p.wires) ?? [];
  return all[wireIndex]?.cut === true;
}

/**
 * The sound of a Defuser action on a module in its CURRENT (pre-action) state,
 * or null when the click does nothing physical (solved module, severed wire).
 */
export function soundForAction(
  mod: ModuleState<unknown> | undefined,
  action: unknown,
): ActionSound | null {
  if (!mod || mod.status === 'solved' || typeof action !== 'object' || action === null) return null;
  const { type, wireIndex = 0, color } = action as { type?: string; wireIndex?: number; color?: string };
  if (type === 'MODULE_RESET') return null;
  if (type === 'CUT') {
    return isAlreadyCut(mod.data, wireIndex) ? null : { cue: SNIP, hits: [{ at: 0, note: wireIndex }] };
  }
  if (mod.moduleId === BUTTON_MODULE_ID) return type === 'PRESS' ? KEY_DOWN : KEY_UP;
  if (mod.moduleId === SIMON_SAYS_MODULE_ID) {
    const note = (SIMON_COLORS as readonly string[]).indexOf(color ?? '');
    return note === -1 ? CLICK : { cue: SIMON, hits: [{ at: 0, note }] };
  }
  return CLICK;
}

export function playAction(sound: ActionSound): void {
  playHits(sound.cue, sound.hits);
}

/** A strike landed. The third is silent here: the explosion follows at once. */
export function playStrike(previous: number, strikes: StrikeCount): void {
  if (strikes > previous && strikes < 3) playSound(STRIKE);
}

/** Chime when a module goes from unsolved to solved. Call BEFORE the store applies it. */
export function playModuleUpdate(bomb: BombState | null, moduleIndex: number, next: ModuleState<unknown>): void {
  const previous = bomb?.modules[moduleIndex];
  if (!previous || previous.status === 'solved' || next.status !== 'solved') return;
  const note = CHIME_MODULES.findIndex((m) => m.moduleId === next.moduleId);
  playSound(SOLVE, { note: Math.max(0, note) });
}

/** Lets the last module's chime ring before the fanfare answers it. */
const FANFARE_DELAY_S = 0.4;

export function playDefused(): void {
  playSound(FANFARE, { delay: FANFARE_DELAY_S });
}

export function playExploded(): void {
  playSound(EXPLOSION);
}

export function tickLevel(remainingMs: number): number {
  if (remainingMs < 10_000) return TICK_LEVELS.under10;
  if (remainingMs < 30_000) return TICK_LEVELS.under30;
  return TICK_LEVELS.calm;
}

/** Call when the displayed second changes; strikes speed the display up, so the
 *  ticking speeds up with it. */
export function playTick(remainingMs: number): void {
  if (isModuleInteractionReadOnly() || remainingMs <= 0) return;
  playSound(TICK, { level: tickLevel(remainingMs) });
}

/** Self-playing modules only sound while the Defuser is zoomed in on them —
 *  a Morse lamp loops all round, and a bomb can carry several. */
function isListeningTo(moduleIndex: number): boolean {
  if (isModuleInteractionReadOnly()) return false;
  if (useUiStore.getState().activeModuleIndex === moduleIndex) return true;
  return useGameStore.getState().bomb?.modules.length === 1;
}

export function playSimonFlash(moduleIndex: number, color: string): void {
  if (!isListeningTo(moduleIndex)) return;
  const note = (SIMON_COLORS as readonly string[]).indexOf(color);
  if (note !== -1) playSound(SIMON, { note });
}

/** `units` is the lamp's on-time in Morse units. */
export function playMorseFlash(moduleIndex: number, units: number): void {
  if (isListeningTo(moduleIndex)) playSound(MORSE, { note: units });
}

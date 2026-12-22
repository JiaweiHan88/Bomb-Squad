import { useUiStore } from '../store/uiStore.js';
import { scheduleDemo, type DemoHit, type SoundCue } from './cues.js';
import { preloadSamples } from './samples.js';

/**
 * In-game sound player (Story 10.1): one AudioContext for the page, separate
 * from LiveKit's voice playback.
 *
 * Browsers only allow audio after a user gesture, so the context is created by
 * `unlockSound` on the first pointer/key press. Until then — and in tests, where
 * Web Audio does not exist — sounds are DROPPED, never queued: a strike that
 * plays late is worse than one that does not play.
 */

let ctx: AudioContext | null = null;
let master: GainNode | null = null;

const masterLevel = (): number => {
  const { soundMuted, soundVolume } = useUiStore.getState();
  return soundMuted ? 0 : soundVolume;
};

/** Create/resume the context. Call from a user-gesture handler. */
export function unlockSound(): void {
  if (typeof AudioContext === 'undefined') return;
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' });
    master = ctx.createGain();
    master.gain.value = masterLevel();
    master.connect(ctx.destination);
    // Recordings load from the first gesture on, long before a bomb can go off.
    void preloadSamples();
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
}

// Follow the volume control live (the store outlives every component).
useUiStore.subscribe(() => {
  if (master) master.gain.value = masterLevel();
});

/** What was asked to play, for the e2e suite (dev builds only). */
interface SoundLogWindow {
  __E2E_SOUNDS__?: { cue: string; note: number }[];
}

/** Play hits of a cue's chosen variant now. */
export function playHits(cue: SoundCue, hits: readonly DemoHit[]): void {
  const variant = cue.variants[0];
  if (!variant || !ctx || !master || ctx.state !== 'running' || masterLevel() === 0) return;
  if (import.meta.env.DEV) {
    const log = ((window as unknown as SoundLogWindow).__E2E_SOUNDS__ ??= []);
    for (const hit of hits) log.push({ cue: cue.id, note: hit.note });
    if (log.length > 500) log.splice(0, log.length - 500);
  }
  scheduleDemo({ ctx, out: master }, variant, { id: 'game', label: '', hits }, ctx.currentTime);
}

export function playSound(
  cue: SoundCue,
  { note = 0, level = 1, delay = 0 }: { note?: number; level?: number; delay?: number } = {},
): void {
  playHits(cue, [{ at: delay, note, level }]);
}

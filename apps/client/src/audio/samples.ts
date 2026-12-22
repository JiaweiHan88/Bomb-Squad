import type { AudioTarget } from './synth.js';

/**
 * Recorded sounds. Everything else in the game is synthesised (synth.ts); a
 * recording is used where synthesis falls short — so far only the explosion.
 *
 * A recording has to be fetched and decoded before it can be scheduled, and
 * the player never waits (a late sound is worse than none), so `sample`
 * reports whether it played and the cue falls back to its synthesised voice
 * until the recording is in. Decoding runs on a throwaway offline context: it
 * needs no user gesture, and a decoded buffer plays in any context.
 */

/**
 * "Explosion FX" by SoundReality, from pixabay.com (Pixabay Content License:
 * free to use, no attribution required). The file starts with 0.12 s of
 * silence, which `EXPLOSION_SAMPLE_LEAD_S` skips so the blast lands on the flash.
 */
export const EXPLOSION_SAMPLE_URL = '/audio/explosion.mp3';
export const EXPLOSION_SAMPLE_LEAD_S = 0.11;

const SAMPLE_URLS: readonly string[] = [EXPLOSION_SAMPLE_URL];

const buffers = new Map<string, AudioBuffer>();
const loads = new Map<string, Promise<void>>();

function load(url: string): Promise<void> {
  let pending = loads.get(url);
  if (!pending) {
    pending = (async () => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
      const decoder = new OfflineAudioContext(1, 1, 44_100);
      buffers.set(url, await decoder.decodeAudioData(await response.arrayBuffer()));
    })().catch((error: unknown) => {
      // Leave no failed promise behind, so the next preload tries again.
      loads.delete(url);
      console.warn('[audio] recording unavailable, using the synthesised sound', error);
    });
    loads.set(url, pending);
  }
  return pending;
}

/** Fetch and decode every recording. Safe to call repeatedly; never rejects. */
export function preloadSamples(): Promise<void> {
  if (typeof OfflineAudioContext === 'undefined' || typeof fetch === 'undefined') return Promise.resolve();
  return Promise.all(SAMPLE_URLS.map(load)).then(() => undefined);
}

/**
 * Schedule a recording at `at`, starting `offset` seconds into the file.
 * Returns false — and plays nothing — when it has not been decoded yet.
 */
export function sample(target: AudioTarget, url: string, at: number, offset = 0): boolean {
  const buffer = buffers.get(url);
  if (!buffer) return false;
  const source = target.ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(target.out);
  source.start(at, offset);
  return true;
}

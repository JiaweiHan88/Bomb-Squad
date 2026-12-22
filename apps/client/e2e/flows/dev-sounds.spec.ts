/**
 * /dev/sounds audition page (Story 10.1 prep). jsdom has no Web Audio, so the
 * voices are rendered here, in a real browser, through an OfflineAudioContext.
 */
import { test, expect } from '@playwright/test';

interface Level {
  id: string;
  peak: number;
  /** Loudest 50 ms RMS window. */
  loudness: number;
  tail: number;
}

test('every sound variant is audible, unclipped and ends in silence', async ({ page }) => {
  await page.goto('/dev/sounds');
  const levels = await page.evaluate(async (): Promise<Level[]> => {
    const path = '/src/audio/cues.ts';
    const { SOUND_CUES, scheduleDemo } = (await import(/* @vite-ignore */ path)) as typeof import('../../src/audio/cues.js');
    // Recorded voices must be decoded first, or their synthesised stand-in is what gets measured.
    const samplesPath = '/src/audio/samples.ts';
    const { preloadSamples, sample, EXPLOSION_SAMPLE_URL } = (await import(/* @vite-ignore */ samplesPath)) as typeof import('../../src/audio/samples.js');
    await preloadSamples();
    const probe = new OfflineAudioContext(1, 1, 44_100);
    if (!sample({ ctx: probe, out: probe.destination }, EXPLOSION_SAMPLE_URL, 0)) throw new Error('explosion recording did not load');
    const rate = 44_100;
    const results: Level[] = [];
    for (const cue of SOUND_CUES) {
      for (const variant of cue.variants) {
        for (const demo of cue.demos) {
          // Room for the longest voice: the explosion rings for just under 4 s.
          const end = Math.max(...demo.hits.map((h) => h.at)) + 4.5;
          const ctx = new OfflineAudioContext(1, Math.ceil(end * rate), rate);
          scheduleDemo({ ctx, out: ctx.destination }, variant, demo, 0);
          const data = (await ctx.startRendering()).getChannelData(0);
          let peak = 0;
          let loudness = 0;
          const window = Math.round(rate * 0.05);
          for (let start = 0; start < data.length; start += window) {
            let sum = 0;
            for (let i = start; i < Math.min(start + window, data.length); i++) {
              const sample = data[i] ?? 0;
              peak = Math.max(peak, Math.abs(sample));
              sum += sample * sample;
            }
            loudness = Math.max(loudness, Math.sqrt(sum / window));
          }
          const tail = data.slice(-Math.round(rate * 0.05)).reduce((m, s) => Math.max(m, Math.abs(s)), 0);
          results.push({ id: `${cue.id}/${variant.id}/${demo.id}`, peak, loudness, tail });
        }
      }
    }
    return results;
  });

  if (process.env.SOUND_LEVELS) console.table(levels.map((l) => ({ ...l, peak: l.peak.toFixed(2), loudness: l.loudness.toFixed(3) })));
  expect(levels.length).toBeGreaterThan(0);
  for (const { id, peak, tail } of levels) {
    expect(peak, `${id} is audible`).toBeGreaterThan(0.05);
    expect(peak, `${id} does not clip`).toBeLessThanOrEqual(1);
    expect(tail, `${id} ends in silence`).toBeLessThan(0.001);
  }
});

test('every Play button works without page errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/dev/sounds');

  const plays = page.getByRole('button', { name: /^Play / });
  const count = await plays.count();
  expect(count).toBeGreaterThan(10);
  for (let i = 0; i < count; i++) await plays.nth(i).click();
  await page.getByRole('button', { name: 'Stop' }).click();
  expect(errors).toEqual([]);
});

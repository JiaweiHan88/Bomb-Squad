import { describe, expect, it } from 'vitest';
import { MANUAL_MODULES } from '../../modules/index.js';
import { CHIME_MODULES, SOUND_CUES, chimeFrequency, morseHits, tickHits } from '../cues.js';

describe('sound cue catalogue', () => {
  it('has unique cues, each with uniquely named variants and at least one demo', () => {
    expect(new Set(SOUND_CUES.map((c) => c.id)).size).toBe(SOUND_CUES.length);
    for (const cue of SOUND_CUES) {
      expect(cue.variants.length, cue.id).toBeGreaterThan(0);
      expect(new Set(cue.variants.map((v) => v.id)).size, cue.id).toBe(cue.variants.length);
      expect(cue.demos.length, cue.id).toBeGreaterThan(0);
      expect(new Set(cue.demos.map((d) => d.id)).size, cue.id).toBe(cue.demos.length);
    }
  });

  it('gives every playable module its own solve pitch', () => {
    expect(CHIME_MODULES.map((m) => m.moduleId).sort()).toEqual(MANUAL_MODULES.map((m) => m.id).sort());
    const pitches = CHIME_MODULES.map((_, i) => chimeFrequency(i));
    expect(new Set(pitches).size).toBe(CHIME_MODULES.length);
  });

  it('ticks once per displayed second, so strikes shorten the gap', () => {
    const gap = (strikes: number) => tickHits(strikes, 1)[1]?.at;
    expect(gap(0)).toBeCloseTo(1);
    expect(gap(1)).toBeCloseTo(0.8);
    expect(gap(2)).toBeCloseTo(0.64);
  });

  it('spaces Morse with 1-unit symbol gaps and 3-unit letter gaps', () => {
    expect(morseHits('.- .').map((h) => [h.at / 0.25, h.note])).toEqual([[0, 1], [2, 3], [8, 1]]);
  });
});

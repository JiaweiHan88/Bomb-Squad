import { describe, expect, it } from 'vitest';
import { CHAPTER_IDS, EDGEWORK_CHAPTER_ID } from '@bomb-squad/shared';
import { buildRoundManualChapters, withReferenceChapters } from '../roundManual.js';

describe('round manual', () => {
  it('is the 11 module chapters in registry order, then the casing appendix; no dev-demo', () => {
    const ids = buildRoundManualChapters('en').map((c) => c.chapterId);
    expect(ids).toEqual([...CHAPTER_IDS, EDGEWORK_CHAPTER_ID]);
  });

  it('keeps the same chapter order in every language (numbers survive a language switch)', () => {
    expect(buildRoundManualChapters('zh').map((c) => c.chapterId)).toEqual(
      buildRoundManualChapters('en').map((c) => c.chapterId),
    );
  });

  it('always unlocks the appendix for a restricted Expert, and leaves no restriction alone', () => {
    expect(withReferenceChapters(['wires', 'mazes'])).toEqual(['wires', 'mazes', EDGEWORK_CHAPTER_ID]);
    expect(withReferenceChapters([EDGEWORK_CHAPTER_ID])).toEqual([EDGEWORK_CHAPTER_ID]);
    expect(withReferenceChapters(null)).toBeNull();
  });
});

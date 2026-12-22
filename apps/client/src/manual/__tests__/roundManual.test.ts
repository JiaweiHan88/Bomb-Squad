import { describe, expect, it } from 'vitest';
import { CHAPTER_IDS, EDGEWORK_CHAPTER_ID } from '@bomb-squad/shared';
import { buildRoundManualChapters, withReferenceChapters } from '../roundManual.js';

describe('round manual', () => {
  it('is the 11 module chapters in registry order, then the casing appendix; no dev-demo', () => {
    const ids = buildRoundManualChapters('en').map((c) => c.chapterId);
    expect(ids).toEqual([...CHAPTER_IDS, EDGEWORK_CHAPTER_ID]);
  });

  it('keeps the same chapter order in every language (numbers survive a language switch)', () => {
    for (const locale of ['zh', 'ru'] as const) {
      expect(buildRoundManualChapters(locale).map((c) => c.chapterId)).toEqual(
        buildRoundManualChapters('en').map((c) => c.chapterId),
      );
    }
  });

  it('builds a fully Russian manual: every chapter title is in Russian', () => {
    const titles = buildRoundManualChapters('ru').map((c) => c.chapterTitle);
    expect(titles).toHaveLength(CHAPTER_IDS.length + 1);
    for (const title of titles) expect(title).toMatch(/[\u0400-\u04FF]/);
  });

  it('always unlocks the appendix for a restricted Expert, and leaves no restriction alone', () => {
    expect(withReferenceChapters(['wires', 'mazes'])).toEqual(['wires', 'mazes', EDGEWORK_CHAPTER_ID]);
    expect(withReferenceChapters([EDGEWORK_CHAPTER_ID])).toEqual([EDGEWORK_CHAPTER_ID]);
    expect(withReferenceChapters(null)).toBeNull();
  });
});

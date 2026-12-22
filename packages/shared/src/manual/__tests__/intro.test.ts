import { describe, expect, it } from '@jest/globals';
import type { ManualPage, ManualSection } from '../../types/index.js';
import { CHAPTER_IDS, TIER_DEFAULTS } from '../../modules/registry.js';
import { MAX_MODULE_COUNT, MIN_MODULE_COUNT, STRIKE_LIMIT } from '../../generation/index.js';
import { formatTimerDisplay } from '../../timer/index.js';
import { flattenManualSections } from '../sections.js';
import { REFERENCE_CHAPTER_IDS } from '../edgework.js';
import {
  INTRO_CHAPTER_ID,
  INTRO_FACTS,
  INTRO_LOCALES,
  getIntroPage,
  translatePath,
  sketchStrip,
} from '../intro.js';

/** Everything a section shows, as a shape: which parts exist and how many entries each has. */
function shapeOf(section: ManualSection): unknown {
  return {
    heading: section.heading !== undefined,
    content: section.content !== '',
    bullets: section.bullets?.length,
    figure: section.figure !== undefined,
    figurePlacement: section.figurePlacement,
    table: section.table && { headers: section.table.headers.length, rows: section.table.rows.map((r) => r.length) },
    columns: section.columns?.map(shapeOf),
  };
}

/** All prose on the page, sketch captions and labels included. */
function allText(page: ManualPage): string {
  return flattenManualSections(page.sections)
    .flatMap((s) => [
      s.heading ?? '',
      s.content,
      ...(s.bullets ?? []),
      s.figure?.label ?? '',
      ...(s.figure?.texts ?? []).map((t) => t.text),
      ...(s.table?.headers ?? []),
      ...(s.table?.rows.flat() ?? []),
    ])
    .join('\n');
}

describe('new-player introduction', () => {
  const en = getIntroPage('en');

  it('is its own page, never a manual chapter', () => {
    expect(en.chapterId).toBe(INTRO_CHAPTER_ID);
    expect(CHAPTER_IDS as readonly string[]).not.toContain(INTRO_CHAPTER_ID);
    expect(REFERENCE_CHAPTER_IDS as readonly string[]).not.toContain(INTRO_CHAPTER_ID);
  });

  it('has the same sections, in the same order and shape, in every language', () => {
    for (const locale of INTRO_LOCALES) {
      const page = getIntroPage(locale);
      expect(page.sections.map(shapeOf)).toEqual(en.sections.map(shapeOf));
      expect(page.chapterTitle).not.toBe('');
      for (const section of flattenManualSections(page.sections)) {
        for (const bullet of section.bullets ?? []) expect(bullet.trim()).not.toBe('');
        expect(section.figure?.label ?? 'none').not.toBe('');
      }
    }
  });

  it('translates every language (no English left in zh / ru prose)', () => {
    const zh = getIntroPage('zh');
    const ru = getIntroPage('ru');
    expect(zh.chapterTitle).not.toBe(en.chapterTitle);
    expect(ru.chapterTitle).not.toBe(en.chapterTitle);
    expect(allText(zh)).toMatch(/[\u4e00-\u9fff]/);
    expect(allText(ru)).toMatch(/[а-яё]/i);
    // Every section heading differs from its English counterpart.
    zh.sections.forEach((s, i) => s.heading && expect(s.heading).not.toBe(en.sections[i]!.heading));
    ru.sections.forEach((s, i) => s.heading && expect(s.heading).not.toBe(en.sections[i]!.heading));
  });

  it('falls back to English for a language it does not have', () => {
    expect(getIntroPage('de')).toEqual(en);
    expect(getIntroPage()).toEqual(en);
  });

  it('states the game facts from the constants the game uses', () => {
    expect(INTRO_FACTS).toEqual({
      strikeLimit: STRIKE_LIMIT,
      strikeLights: STRIKE_LIMIT - 1,
      minModules: MIN_MODULE_COUNT,
      maxModules: MAX_MODULE_COUNT,
      easyTimer: formatTimerDisplay(TIER_DEFAULTS.easy.timerMs),
    });
    for (const locale of INTRO_LOCALES) {
      const text = allText(getIntroPage(locale));
      expect(text).toContain(`${STRIKE_LIMIT}`);
      expect(text).toContain(`${MIN_MODULE_COUNT}`);
      expect(text).toContain(`${MAX_MODULE_COUNT}`);
      expect(text).toContain(formatTimerDisplay(TIER_DEFAULTS.easy.timerMs));
    }
    // The drawing has one strike light per survivable strike.
    const bomb = en.sections.find((s) => s.columns)!.columns![0]!.figure!;
    const strikeMarks = bomb.shapes.filter((s) => s.stroke === 'red' || s.stroke === 'shade');
    expect(strikeMarks.filter((s) => s.width === 0.9)).toHaveLength(STRIKE_LIMIT - 1);
  });

  it('numbers the four parts of the bomb drawing to match its legend', () => {
    for (const locale of INTRO_LOCALES) {
      const bombSection = getIntroPage(locale).sections.find((s) => s.columns)!;
      const figure = bombSection.columns![0]!.figure!;
      const legend = bombSection.columns![1]!.bullets!;
      const numbers = (figure.texts ?? []).map((t) => t.text).filter((t) => /^\d$/.test(t));
      expect(numbers).toEqual(['1', '2', '3', '4']);
      expect(legend.map((line) => line[0])).toEqual(['1', '2', '3', '4']);
    }
  });
});

describe('translatePath', () => {
  it('moves absolute commands and leaves relative ones alone', () => {
    expect(translatePath('M1,2h3v4H5V6Z', 10, 20)).toBe('M11,22h3v4H15V26Z');
    expect(translatePath('M0,0C1,2 3,4 5,6S7,8 9,10L1,1', 1, 1)).toBe('M1,1C2,3 4,5 6,7S8,9 10,11L2,2');
    expect(translatePath('m1,1l2,2', 5, 5)).toBe('M6,6l2,2');
  });

  it('moves only the end point of an arc, flags included without separators', () => {
    expect(translatePath('M0,0A5,5 0 0 1 10,10', 2, 3)).toBe('M2,3A5,5 0 0 1 12,13');
    expect(translatePath('M0,0A5,5 0 0110,10', 2, 3)).toBe('M2,3A5,5 0 0 1 12,13');
    expect(translatePath('M0,0a5,5 0 1 0 10,0', 2, 3)).toBe('M2,3a5,5 0 1 0 10,0');
  });

  it('sets drawings side by side', () => {
    const square = { label: 'sq', shapes: [{ d: 'M0,0H10' }], texts: [{ text: 'A', x: 5, y: 5, size: 3 }] };
    const strip = sketchStrip('two', [square, square], 10);
    expect(strip.width).toBe(210);
    expect(strip.shapes.map((s) => s.d)).toEqual(['M0,0H10', 'M110,0H120']);
    expect(strip.texts!.map((t) => t.x)).toEqual([5, 115]);
  });
});

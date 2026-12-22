import { describe, expect, it } from '@jest/globals';
import {
  LOCALES,
  getButtonManualPages,
  getComplicatedWiresManualPages,
  getEdgeworkManualPages,
  getKeypadsManualPages,
  getMazesManualPages,
  getMemoryManualPages,
  getMorseCodeManualPages,
  getPasswordsManualPages,
  getSimonSaysManualPages,
  getWhosOnFirstManualPages,
  getWireSequencesManualPages,
  getWiresManualPages,
  type Locale,
  type ManualPage,
} from '../../index.js';

/**
 * Every translated manual against the English source, generically: the page
 * trees must have the same shape, and each string either stays a bomb-side
 * token (whatever `zh` leaves in English, every language leaves) or is
 * translated. `zh` is the reference for what is translatable: a string it
 * changes, `ru` must change too, and any Latin word left in the Russian must
 * also be one the Chinese keeps (YOUR, SUBMIT, FRK, Parallel…) — so a stray
 * untranslated English phrase fails.
 */
const CHAPTERS: Record<string, (locale?: Locale) => ManualPage[]> = {
  wires: getWiresManualPages,
  'the-button': getButtonManualPages,
  keypads: getKeypadsManualPages,
  'simon-says': getSimonSaysManualPages,
  memory: getMemoryManualPages,
  'morse-code': getMorseCodeManualPages,
  'complicated-wires': getComplicatedWiresManualPages,
  'wire-sequences': getWireSequencesManualPages,
  'whos-on-first': getWhosOnFirstManualPages,
  passwords: getPasswordsManualPages,
  mazes: getMazesManualPages,
  edgework: getEdgeworkManualPages,
};

const CYRILLIC = /[\u0400-\u04FF]/;
const latinWords = (s: string): string[] => s.match(/[A-Za-z]+(?:'[A-Za-z]+)?/g) ?? [];

interface Mismatch {
  path: string;
  problem: string;
}

/** Walks en / zh / ru in step, collecting every way `ru` breaks parity. */
function compare(en: unknown, zh: unknown, ru: unknown, path: string, out: Mismatch[]): void {
  if (typeof en === 'string') {
    if (typeof ru !== 'string') return void out.push({ path, problem: `not a string: ${String(ru)}` });
    if (en === '') {
      if (ru !== '') out.push({ path, problem: `expected empty, got "${ru}"` });
      return;
    }
    if (ru.trim() === '') return void out.push({ path, problem: 'empty translation' });
    if (zh === en) {
      if (ru !== en) out.push({ path, problem: `bomb-side token changed: "${en}" → "${ru}"` });
      return;
    }
    if (ru === en) return void out.push({ path, problem: `untranslated: "${en}"` });
    if (!CYRILLIC.test(ru)) return void out.push({ path, problem: `no Russian text: "${ru}"` });
    const kept = new Set(latinWords(zh as string));
    const stray = latinWords(ru).filter((w) => !kept.has(w));
    if (stray.length > 0) out.push({ path, problem: `English left in "${ru}": ${stray.join(', ')}` });
    return;
  }
  if (Array.isArray(en)) {
    if (!Array.isArray(ru) || ru.length !== en.length) {
      return void out.push({ path, problem: `array length ${Array.isArray(ru) ? ru.length : 'n/a'} ≠ ${en.length}` });
    }
    en.forEach((v, i) => compare(v, (zh as unknown[])[i], ru[i], `${path}[${i}]`, out));
    return;
  }
  if (en !== null && typeof en === 'object') {
    if (ru === null || typeof ru !== 'object') return void out.push({ path, problem: 'not an object' });
    const enKeys = Object.keys(en).sort();
    const ruKeys = Object.keys(ru).sort();
    if (enKeys.join() !== ruKeys.join()) {
      return void out.push({ path, problem: `keys ${ruKeys.join()} ≠ ${enKeys.join()}` });
    }
    for (const k of enKeys) {
      compare(
        (en as Record<string, unknown>)[k],
        (zh as Record<string, unknown>)[k],
        (ru as Record<string, unknown>)[k],
        `${path}.${k}`,
        out,
      );
    }
    return;
  }
  if (ru !== en) out.push({ path, problem: `value ${String(ru)} ≠ ${String(en)}` });
}

describe('manual translations', () => {
  it('offers English, Chinese and Russian', () => {
    expect([...LOCALES]).toEqual(['en', 'zh', 'ru']);
  });

  it.each(Object.keys(CHAPTERS))('%s: zh mirrors the English page tree (the reference for ru)', (id) => {
    const get = CHAPTERS[id]!;
    // zh itself must have the same shape as en, or it cannot guide ru.
    const out: Mismatch[] = [];
    compare(get('en'), get('zh'), get('zh'), id, out);
    // Run as zh-vs-zh, every changed string is "translated" by definition;
    // only structural mismatches (and empty strings) can surface here.
    expect(out.filter((m) => !m.problem.startsWith('no Russian text') && !m.problem.startsWith('English left'))).toEqual(
      [],
    );
  });

  it.each(Object.keys(CHAPTERS))('%s: ru has the same structure, the same bomb-side tokens, and no English prose', (id) => {
    const get = CHAPTERS[id]!;
    const out: Mismatch[] = [];
    compare(get('en'), get('zh'), get('ru'), id, out);
    expect(out).toEqual([]);
  });

  it('the checker itself catches untranslated prose, stray English and changed bomb tokens', () => {
    const problems = (en: unknown, zh: unknown, ru: unknown): string[] => {
      const out: Mismatch[] = [];
      compare(en, zh, ru, 'x', out);
      return out.map((m) => m.problem);
    };
    expect(problems('Press SUBMIT', '按下 SUBMIT', 'Press SUBMIT')[0]).toMatch(/^untranslated/);
    expect(problems('Press SUBMIT', '按下 SUBMIT', 'Нажмите SUBMIT')).toEqual([]);
    expect(problems('Press SUBMIT', '按下 SUBMIT', 'Нажмите SUBMIT now')[0]).toMatch(/English left.*now/);
    expect(problems('YOUR', 'YOUR', 'ВАШ')[0]).toMatch(/^bomb-side token changed/);
    expect(problems(['a', 'b'], ['甲', '乙'], ['а'])[0]).toMatch(/^array length/);
    expect(problems('Wires', '接线', '')[0]).toBe('empty translation');
  });

  it('every chapter title differs per language, with the same chapter ids', () => {
    for (const get of Object.values(CHAPTERS)) {
      const [en, zh, ru] = (['en', 'zh', 'ru'] as const).map((l) => get(l));
      expect(ru!.map((p) => p.chapterId)).toEqual(en!.map((p) => p.chapterId));
      expect(new Set([en![0]!.chapterTitle, zh![0]!.chapterTitle, ru![0]!.chapterTitle]).size).toBe(3);
    }
  });
});

import type { Locale, ManualPage, ManualSection } from '../../types/index.js';
import { MORSE_CODE_MODULE_ID, MORSE_WORDS, formatMorseFrequency, type MorseWord } from './types.js';
import { MORSE_ALPHABET, MORSE_TABLE } from './solve.js';
import { morseCodeSketch } from './sketch.js';

/** Locale-keyed prose. Row values — morse codes, the literal words, and the
 *  response frequencies — are locale-invariant. */
const TEXT = {
  en: {
    title: 'Morse Code',
    sketch: 'Sketch of the Morse Code module',
    intro:
      'A light blinks one word in Morse code, over and over. Below it are a ' +
      'frequency readout between two arrow buttons, and a TX button.',
    points: [
      'A short flash is a dot. A long flash is a dash.',
      'A long gap separates letters. A very long gap comes before the word repeats.',
      'Decode the WHOLE word, then find it in the frequency table.',
      'Several words differ only in their first letter (slick / trick / brick / flick): use the very long gap to find where the word starts.',
      'Set that frequency with the arrow buttons and press TX.',
    ],
    alphabetHeading: 'International Morse Code',
    alphabetHeaders: ['Character', 'Code', 'Character', 'Code'],
    freqHeading: 'Word → Frequency',
    freqHeaders: ['If the word is', 'Respond at frequency'],
  },
  zh: {
    title: '摩尔斯电码 (Morse Code)',
    sketch: '摩尔斯电码模块示意图',
    intro: '一盏灯用摩尔斯电码反复闪出一个单词。下方是夹在两个箭头按钮之间的频率读数，以及一个 TX 按钮。',
    points: [
      '短闪为「点」，长闪为「划」。',
      '较长的间隔分隔字母；非常长的间隔之后单词重新开始。',
      '先解码「整个单词」，再在频率表中查找。',
      '有些单词只有开头字母不同（slick / trick / brick / flick）：利用那个非常长的间隔判断单词从哪里开始。',
      '用箭头按钮调到该频率，然后按下 TX。',
    ],
    alphabetHeading: '国际摩尔斯电码',
    alphabetHeaders: ['字符', '电码', '字符', '电码'],
    freqHeading: '单词 → 频率',
    freqHeaders: ['若单词为', '回复频率'],
  },
  ru: {
    title: 'Азбука Морзе (Morse Code)',
    sketch: 'Эскиз модуля «Азбука Морзе»',
    intro:
      'Лампочка снова и снова передаёт азбукой Морзе одно слово. Под ней — ' +
      'табло частоты между двумя кнопками-стрелками и кнопка TX.',
    points: [
      'Короткая вспышка — точка. Длинная — тире.',
      'Длинная пауза разделяет буквы. Очень длинная пауза — перед повтором слова.',
      'Расшифруйте слово ЦЕЛИКОМ, затем найдите его в таблице частот.',
      'Некоторые слова отличаются только первой буквой (slick / trick / brick / flick): по очень длинной паузе найдите, где слово начинается.',
      'Выставьте эту частоту кнопками-стрелками и нажмите TX.',
    ],
    alphabetHeading: 'Международная азбука Морзе',
    alphabetHeaders: ['Символ', 'Код', 'Символ', 'Код'],
    freqHeading: 'Слово → частота',
    freqHeaders: ['Если слово', 'Ответьте на частоте'],
  },
} as const;

/**
 * Structured manual content — NEVER raw HTML or untyped JSX (project rule). Both
 * tables render from the SAME constants the solver reads (MORSE_ALPHABET,
 * MORSE_TABLE): the Expert's manual and the code that judges TX cannot diverge.
 * Codes are authored as '.' / '-' text; the table's `morseColumns` tells the
 * viewer to draw them as dots and dashes.
 */

/**
 * Morse chart (A–Z, 0–9) rendered from MORSE_ALPHABET — never a 2nd copy. Laid
 * out in TWO side-by-side character/code column pairs (mirroring the printed
 * manual, docs/…v1.pdf p.12) so the 36 entries render as a compact 18-row block
 * instead of a tall single-column ribbon.
 */
function alphabetTable(headers: readonly string[], heading: string): ManualSection {
  // Explicit A–Z then 0–9 order (JS would otherwise list the digit keys first);
  // matches the printed manual's reading order.
  const chars = [...'abcdefghijklmnopqrstuvwxyz0123456789'];
  const half = Math.ceil(chars.length / 2); // 18
  const rows: string[][] = [];
  for (let r = 0; r < half; r++) {
    const lch = chars[r];
    const rch = chars[r + half];
    rows.push([
      lch.toUpperCase(),
      MORSE_ALPHABET[lch],
      rch ? rch.toUpperCase() : '',
      rch ? MORSE_ALPHABET[rch] : '',
    ]);
  }
  return {
    heading,
    content: '',
    table: {
      // Two side-by-side character/code PAIRS — a symmetric reference chart, not
      // an action/answer table. Opt the last column out of the viewer's
      // right-align rule (Story TD-9) so the 2nd Code column reads like the 1st
      // (left-aligned under its header) instead of hugging the right edge.
      headers: [...headers],
      rows,
      rightAlignLastColumn: false,
      // Both Code columns are drawn as dots and dashes by the viewer.
      morseColumns: [1, 3],
    },
  };
}

/** Word → frequency rows rendered from MORSE_TABLE via formatMorseFrequency. */
function frequencyTable(headers: readonly string[], heading: string): ManualSection {
  return {
    heading,
    content: '',
    table: {
      headers: [...headers],
      // MORSE_WORDS is in ascending-frequency order — render it as-is.
      rows: MORSE_WORDS.map((word: MorseWord) => [word, formatMorseFrequency(MORSE_TABLE[word])]),
    },
  };
}

export function getMorseCodeManualPages(locale: Locale = 'en'): ManualPage[] {
  const t = TEXT[locale];
  return [
    {
      chapterId: MORSE_CODE_MODULE_ID,
      chapterTitle: t.title,
      sketch: morseCodeSketch(t.sketch),
      sections: [
        {
          content: t.intro,
          bullets: [...t.points],
        },
        // Side by side: decode a letter on the left, find the word on the right.
        {
          content: '',
          columns: [alphabetTable(t.alphabetHeaders, t.alphabetHeading), frequencyTable(t.freqHeaders, t.freqHeading)],
        },
      ],
    },
  ];
}

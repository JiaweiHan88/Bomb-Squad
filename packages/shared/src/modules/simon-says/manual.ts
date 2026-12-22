import type { Locale, ManualPage, ManualSection } from '../../types/index.js';
import { SIMON_SAYS_MODULE_ID, SIMON_COLORS, type SimonColor } from './types.js';
import { SIMON_TABLES, type SimonStrikeRow } from './solve.js';
import { simonSaysSketch } from './sketch.js';

/** Locale-keyed prose. Translation-table cell values (colour names) are
 *  locale-invariant: the Defuser names flashes in English colour words. */
const TEXT = {
  en: {
    title: 'Simon Says',
    sketch: 'Sketch of the Simon Says module',
    intro:
      'Four coloured buttons in a diamond. They flash a sequence that grows ' +
      'by one flash each round.',
    points: [
      'For each flash, look up the colour to PRESS in the tables below, then press them in the same order.',
      'Use the first table if the serial number contains a vowel (A, E, I, O, U), otherwise the second.',
      'Use the row for the number of strikes on the bomb right now. The answers change with every strike.',
      'Three to five rounds disarm the module. A wrong press is a strike, and the sequence replays from the start.',
    ],
    tableAHeading: 'Serial number contains a vowel',
    tableBHeading: 'Serial number has no vowel',
    strikeLabels: { 0: 'No strikes', 1: '1 strike', 2: '2 strikes' },
    flashHeader: (color: string) => `${color} flash`,
    pressLabel: 'Press',
  },
  zh: {
    title: '西蒙说 (Simon Says)',
    sketch: '西蒙说模块示意图',
    intro: '四个彩色按钮排成菱形。它们闪出一段序列，每一轮多一次闪烁。',
    points: [
      '对每一次闪烁，在下面的表格中查出应当「按下」的颜色，然后按同样的顺序依次按下。',
      '序列号含有元音字母（A、E、I、O、U）用第一张表，否则用第二张表。',
      '读取对应炸弹当前失误次数的那一行。每多一次失误，答案都会改变。',
      '完成三到五轮即可拆除。按错会记一次失误(strike)，序列从头重放。',
    ],
    tableAHeading: '序列号含元音',
    tableBHeading: '序列号不含元音',
    strikeLabels: { 0: '0 次失误', 1: '1 次失误', 2: '2 次失误' },
    flashHeader: (color: string) => `${color} 闪烁`,
    pressLabel: '按下',
  },
  ru: {
    title: 'Саймон говорит (Simon Says)',
    sketch: 'Эскиз модуля «Саймон говорит»',
    intro:
      'Четыре цветные кнопки ромбом. Они вспыхивают последовательностью, ' +
      'которая с каждым раундом становится на одну вспышку длиннее.',
    points: [
      'Для каждой вспышки найдите в таблицах ниже цвет, который нужно НАЖАТЬ, и нажимайте кнопки в том же порядке.',
      'Если в серийном номере есть гласная (A, E, I, O, U), берите первую таблицу, иначе — вторую.',
      'Берите строку для текущего числа ошибок на бомбе. С каждой новой ошибкой ответы меняются.',
      'Модуль обезврежен после трёх–пяти раундов. Неверное нажатие — ошибка (strike), и последовательность проигрывается с начала.',
    ],
    tableAHeading: 'В серийном номере есть гласная',
    tableBHeading: 'В серийном номере нет гласных',
    strikeLabels: { 0: 'Нет ошибок', 1: '1 ошибка', 2: '2 ошибки' },
    flashHeader: (color: string) => `Вспышка ${color}`,
    pressLabel: 'Нажать',
  },
} as const;

const capitalize = (word: string): string => word[0].toUpperCase() + word.slice(1);

const STRIKE_ROWS: readonly SimonStrikeRow[] = [0, 1, 2];

/**
 * Structured manual content — NEVER raw HTML or untyped JSX (project rule). Both
 * translation tables render from SIMON_TABLES, the exact constant simonTranslate()
 * reads: the Expert's manual and the solver that judges the press cannot diverge.
 *
 * Each table is one matrix: a column per flashed colour (SIMON_COLORS order), a
 * row per strike count, the cell the colour to press.
 */
export function getSimonSaysManualPages(locale: Locale = 'en'): ManualPage[] {
  const t = TEXT[locale];

  const matrix = (heading: string, table: 'A' | 'B'): ManualSection => ({
    heading,
    content: '',
    table: {
      headers: [t.pressLabel, ...SIMON_COLORS.map((flash: SimonColor) => t.flashHeader(capitalize(flash)))],
      rows: STRIKE_ROWS.map((strikes) => [
        t.strikeLabels[strikes],
        ...SIMON_COLORS.map((flash: SimonColor) => capitalize(SIMON_TABLES[table][strikes][flash])),
      ]),
      evenColumns: true,
    },
  });

  return [
    {
      chapterId: SIMON_SAYS_MODULE_ID,
      chapterTitle: t.title,
      sketch: simonSaysSketch(t.sketch),
      sections: [
        {
          content: t.intro,
          bullets: [...t.points],
        },
        matrix(t.tableAHeading, 'A'),
        matrix(t.tableBHeading, 'B'),
      ],
    },
  ];
}

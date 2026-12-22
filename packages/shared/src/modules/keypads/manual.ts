import type { Locale, ManualPage, ManualSymbol } from '../../types/index.js';
import { KEYPADS_MODULE_ID, KEYPAD_COLUMNS, SYMBOLS_PER_COLUMN } from './types.js';
import { KEYPAD_SYMBOL_ART, KEYPAD_SYMBOL_STROKE, KEYPAD_SYMBOL_VIEWBOX } from './symbols.js';
import { keypadsSketch } from './sketch.js';

/** Locale-keyed prose. The drawn symbols are locale-invariant. */
const TEXT = {
  en: {
    title: 'Keypads',
    sketch: 'Sketch of the Keypads module',
    intro: 'Four keys in a square, each printed with a different symbol.',
    points: [
      'Exactly ONE column below contains all four of the symbols.',
      'Press the four keys in the order their symbols appear in that column, top to bottom.',
      'A press out of order is a strike. The correct presses so far are kept.',
    ],
    cols: ['Col 1', 'Col 2', 'Col 3', 'Col 4', 'Col 5', 'Col 6'],
  },
  zh: {
    title: '按键板 (Keypads)',
    sketch: '按键板模块示意图',
    intro: '四个按键排成方形，每个按键上印着一个不同的符号。',
    points: [
      '下表中「只有一列」同时包含这四个符号。',
      '按照四个符号在该列中从上到下出现的顺序，依次按下四个按键。',
      '顺序按错会记一次失误(strike)，已按对的部分会保留。',
    ],
    cols: ['第1列', '第2列', '第3列', '第4列', '第5列', '第6列'],
  },
  ru: {
    title: 'Клавиши (Keypads)',
    sketch: 'Эскиз модуля «Клавиши»',
    intro: 'Четыре клавиши квадратом, на каждой — свой символ.',
    points: [
      'Все четыре символа есть ровно в ОДНОМ столбце ниже.',
      'Нажмите четыре клавиши в том порядке, в каком их символы стоят в этом столбце, сверху вниз.',
      'Нажатие не по порядку — ошибка (strike). Уже сделанные верные нажатия сохраняются.',
    ],
    cols: ['Столбец 1', 'Столбец 2', 'Столбец 3', 'Столбец 4', 'Столбец 5', 'Столбец 6'],
  },
} as const;

/**
 * Structured manual content — NEVER raw HTML or untyped JSX (project rule). The
 * six-column reference table renders from the exact KEYPAD_COLUMNS constant the
 * solver reads, so the manual the Expert reads and the logic that judges a press
 * order cannot diverge. Each cell is the symbol's drawing from KEYPAD_SYMBOL_ART
 * — the same path data the bomb renders — and the manual test asserts the grid
 * reconstructs KEYPAD_COLUMNS exactly.
 */
export function getKeypadsManualPages(locale: Locale = 'en'): ManualPage[] {
  const t = TEXT[locale];
  // One grid row per top-to-bottom position; one column per reference column.
  const rows: ManualSymbol[][] = [];
  for (let r = 0; r < SYMBOLS_PER_COLUMN; r++) {
    rows.push(
      KEYPAD_COLUMNS.map((col) => {
        const art = KEYPAD_SYMBOL_ART[col[r]];
        return { label: art.label, strokes: art.strokes, fills: art.fills };
      }),
    );
  }

  return [
    {
      chapterId: KEYPADS_MODULE_ID,
      chapterTitle: t.title,
      sketch: keypadsSketch(t.sketch),
      sections: [
        {
          content: t.intro,
          bullets: [...t.points],
          symbolGrid: {
            headers: [...t.cols],
            rows,
            viewBox: KEYPAD_SYMBOL_VIEWBOX,
            strokeWidth: KEYPAD_SYMBOL_STROKE,
          },
        },
      ],
    },
  ];
}

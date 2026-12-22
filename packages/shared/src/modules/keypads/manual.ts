import type { Locale, ManualPage, ManualSymbol } from '../../types/index.js';
import { KEYPADS_MODULE_ID, KEYPAD_COLUMNS, SYMBOLS_PER_COLUMN } from './types.js';
import { KEYPAD_SYMBOL_ART, KEYPAD_SYMBOL_STROKE, KEYPAD_SYMBOL_VIEWBOX } from './symbols.js';

/** Locale-keyed prose. The drawn symbols are locale-invariant. */
const TEXT = {
  en: {
    title: 'Keypads',
    intro:
      'Find the ONE column below that contains all four symbols on your ' +
      'keypad, then press the four buttons in the order their symbols appear ' +
      'from top to bottom in that column. A press out of order records a ' +
      'strike; your correct presses so far are kept, so you can keep going.',
    cols: ['Col 1', 'Col 2', 'Col 3', 'Col 4', 'Col 5', 'Col 6'],
  },
  zh: {
    title: '按键板 (Keypads)',
    intro:
      '在下表中找到唯一同时包含你按键板上全部四个符号的那一列，然后按照这四个' +
      '符号在该列中从上到下出现的顺序依次按下四个按钮。顺序按错会记一次失误' +
      '(strike)，但已按对的部分会保留，可以继续完成。',
    cols: ['第1列', '第2列', '第3列', '第4列', '第5列', '第6列'],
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
      sections: [
        {
          content: t.intro,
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

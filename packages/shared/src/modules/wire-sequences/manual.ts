import type { Locale, ManualPage, ManualSection } from '../../types/index.js';
import {
  CUT_RULES,
  WIRE_SEQUENCES_MODULE_ID,
  WIRE_SEQ_COLORS,
  type WireSeqColor,
} from './types.js';

import { wireSequencesSketch } from './sketch.js';

const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th'];

/** Locale-keyed prose. Answer cells (connection letters), ordinals and colour
 *  names are locale-invariant literal tokens. */
const TEXT = {
  en: {
    title: 'Wire Sequences',
    sketch: 'Sketch of the Wire Sequences module',
    colorHeaders: { red: 'Red wire', blue: 'Blue wire', black: 'Black wire' },
    occurrenceHeader: 'Occurrence',
    tableHeading: 'Cut the wire if it is connected to',
    intro:
      'Wires run from the numbers 1 to 3 on the left to the letters A to C ' +
      'on the right. Four panels, shown one at a time; nine wires at most.',
    points: [
      'Wires can cross: follow each one to its letter.',
      'Work in number order, 1 to 3, panel by panel. The down button shows the next panel, the up button the previous one.',
      'A wire\'s occurrence is how many wires of its colour have appeared so far across ALL panels, itself included.',
      'Cut it only if its letter is listed below for that colour and occurrence. A severed wire cannot be un-cut.',
    ],
    warning:
      'Do not switch to the next panel until you are sure that you have cut ' +
      'all necessary wires on the current panel. Moving on too early is a strike.',
    or: (a: string, b: string) => `${a} or ${b}`,
    orList: (init: string[], last: string) => `${init.join(', ')} or ${last}`,
  },
  zh: {
    title: '线序 (Wire Sequences)',
    sketch: '线序模块示意图',
    colorHeaders: { red: '红线 Red', blue: '蓝线 Blue', black: '黑线 Black' },
    occurrenceHeader: '第几次出现',
    tableHeading: '当导线连接到以下字母时剪断',
    intro:
      '导线从左侧的数字 1 到 3 连到右侧的字母 A 到 C。共有四块线板，每次只显示一块；' +
      '导线合计最多九根。',
    points: [
      '导线可能交叉：沿着每根导线找到它连接的字母。',
      '按数字顺序处理，从 1 到 3，逐块线板进行。向下按钮显示下一块线板，向上按钮显示上一块。',
      '一根导线的「出现次数」是到目前为止在「所有」线板上该颜色已出现过的根数（包含它自己）。',
      '仅当它的字母列在下表对应颜色与出现次数的格中时才剪断。剪断的导线无法复原。',
    ],
    warning:
      '在确定已剪断当前线板上所有需要剪断的导线之前，不要切换到下一块线板。' +
      '过早切换会记一次失误。',
    or: (a: string, b: string) => `${a} 或 ${b}`,
    orList: (init: string[], last: string) => `${init.join('、')} 或 ${last}`,
  },
  ru: {
    title: 'Цепочки проводов (Wire Sequences)',
    sketch: 'Эскиз модуля «Цепочки проводов»',
    colorHeaders: { red: 'Красный (Red)', blue: 'Синий (Blue)', black: 'Чёрный (Black)' },
    occurrenceHeader: 'По счёту',
    tableHeading: 'Перережьте провод, если он подключён к',
    intro:
      'Провода идут от цифр 1–3 слева к буквам A–C справа. Четыре панели, ' +
      'видна только одна; всего не больше девяти проводов.',
    points: [
      'Провода могут перекрещиваться: проследите каждый до его буквы.',
      'Идите по порядку цифр, от 1 до 3, панель за панелью. Кнопка вниз показывает следующую панель, кнопка вверх — предыдущую.',
      'Номер провода по счёту — сколько проводов его цвета уже встретилось на ВСЕХ панелях, включая его самого.',
      'Перережьте провод, только если его буква указана ниже для этого цвета и номера по счёту. Перерезанный провод не восстановить.',
    ],
    warning:
      'Не переходите к следующей панели, пока не убедитесь, что перерезали на ' +
      'текущей все нужные провода. Слишком ранний переход — ошибка.',
    or: (a: string, b: string) => `${a} или ${b}`,
    orList: (init: string[], last: string) => `${init.join(', ')} или ${last}`,
  },
} as const;

/**
 * Structured manual content — NEVER raw HTML or untyped JSX (project rule). The
 * rule table renders from the exact CUT_RULES constant the reducer reads, so
 * the manual the Expert reads and the logic that judges a cut cannot diverge
 * (the manual test asserts the table reconstructs CUT_RULES exactly).
 *
 * The three colours sit side by side in ONE table — nine rows on screen at
 * once instead of three stacked tables to scroll between mid-count.
 */
export function getWireSequencesManualPages(locale: Locale = 'en'): ManualPage[] {
  const t = TEXT[locale];

  /** "A", "A or C", "A, B or C" — the manual's natural-language answer cell. */
  const formatLetters = (letters: ReadonlyArray<string>): string => {
    if (letters.length <= 1) return letters[0] ?? '';
    if (letters.length === 2) return t.or(letters[0], letters[1]);
    return t.orList(letters.slice(0, -1), letters[letters.length - 1]!);
  };

  // One table, a column per wire colour: the row is the occurrence, the cell
  // the letters that mean "cut". Every cell comes from CUT_RULES.
  const rulesSection: ManualSection = {
    heading: t.tableHeading,
    content: '',
    table: {
      headers: [t.occurrenceHeader, ...WIRE_SEQ_COLORS.map((color: WireSeqColor) => t.colorHeaders[color])],
      rows: ORDINALS.map((ordinal, i) => [
        ordinal,
        ...WIRE_SEQ_COLORS.map((color: WireSeqColor) => formatLetters(CUT_RULES[color][i] ?? [])),
      ]),
      evenColumns: true,
    },
  };

  return [
    {
      chapterId: WIRE_SEQUENCES_MODULE_ID,
      chapterTitle: t.title,
      sketch: wireSequencesSketch(t.sketch),
      sections: [
        {
          content: t.intro,
          bullets: [...t.points],
        },
        {
          content: t.warning,
        },
        rulesSection,
      ],
    },
  ];
}

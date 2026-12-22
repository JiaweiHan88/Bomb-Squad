import type { Locale, ManualPage, ManualSection } from '../../types/index.js';
import { WIRES_MODULE_ID } from './types.js';
import { WIRES_RULES } from './solve.js';
import { wiresSketch } from './sketch.js';

/** Locale-keyed prose. Rule-table row values (condition/action text, colour
 *  names) are locale-invariant — the Defuser reads them off the
 *  English bomb. */
const TEXT = {
  en: {
    title: 'Wires',
    countHeadings: { 3: 'Three wires', 4: 'Four wires', 5: 'Five wires', 6: 'Six wires' },
    ruleHeaders: ['#', 'Condition', 'Action'],
    sketch: 'Sketch of the Wires module',
    intro: 'Three to six coloured wires run across the module. Exactly one of them must be cut.',
    points: [
      'Count the wires, then use the table for that count. The rules differ for every count.',
      'Read the table top to bottom and apply the FIRST rule that matches.',
      'Wires are counted from the top, starting at 1.',
      'A severed wire cannot be un-cut.',
    ],
  },
  zh: {
    title: '接线 (Wires)',
    countHeadings: { 3: '三根线', 4: '四根线', 5: '五根线', 6: '六根线' },
    ruleHeaders: ['#', '条件', '操作'],
    sketch: '接线模块示意图',
    intro: '模块上横着三到六根彩色导线。只需剪断其中正确的一根。',
    points: [
      '先数清导线数量，再用对应数量的表格。不同数量的规则不同。',
      '从上到下阅读表格，套用「第一条」匹配的规则。',
      '导线从最上方开始编号，第一根为 1。',
      '剪断的导线无法复原。',
    ],
  },
  ru: {
    title: 'Провода (Wires)',
    countHeadings: { 3: 'Три провода', 4: 'Четыре провода', 5: 'Пять проводов', 6: 'Шесть проводов' },
    ruleHeaders: ['#', 'Условие', 'Действие'],
    sketch: 'Эскиз модуля «Провода»',
    intro: 'Поперёк модуля натянуто от трёх до шести цветных проводов. Перерезать нужно ровно один.',
    points: [
      'Сосчитайте провода и возьмите таблицу для этого числа. Для каждого числа правила свои.',
      'Читайте таблицу сверху вниз и выполните ПЕРВОЕ подходящее правило.',
      'Провода нумеруются сверху, начиная с 1.',
      'Перерезанный провод не восстановить.',
    ],
  },
} as const;

/**
 * Structured manual content — NEVER raw HTML or untyped JSX (project rule).
 * The rule tables are rendered from WIRES_RULES, the exact data solveWires()
 * evaluates: the manual the Expert reads and the solver that judges the cut
 * cannot diverge.
 */
export function getWiresManualPages(locale: Locale = 'en'): ManualPage[] {
  const t = TEXT[locale];
  const ruleSections: ManualSection[] = ([3, 4, 5, 6] as const).map((count) => ({
    heading: t.countHeadings[count],
    content: '',
    table: {
      headers: [...t.ruleHeaders],
      rows: WIRES_RULES[count].map((rule, i) => [String(i + 1), rule.conditionText, rule.actionText]),
    },
  }));

  return [
    {
      chapterId: WIRES_MODULE_ID,
      chapterTitle: t.title,
      sketch: wiresSketch(t.sketch),
      sections: [
        {
          content: t.intro,
          bullets: [...t.points],
        },
        ...ruleSections,
      ],
    },
  ];
}

import type { Locale, ManualPage } from '../../types/index.js';
import { BUTTON_MODULE_ID, STRIP_COLORS } from './types.js';
import { BUTTON_RULES, STRIP_RELEASE_DIGIT } from './solve.js';
import { buttonSketch } from './sketch.js';

/** Locale-keyed prose. Rule/strip row values (condition/action text, colour
 *  names, digits, letter labels) are locale-invariant. */
const TEXT = {
  en: {
    title: 'The Button',
    sketch: 'Sketch of The Button module',
    intro:
      'One large coloured button with a word printed on it, and a dark strip ' +
      'to its right. Either PRESS it and release at once, or HOLD it down.',
    points: [
      'Read the rules below top to bottom and apply the FIRST one that matches.',
      'Batteries and indicators are on the bomb casing: see the appendix.',
    ],
    ruleHeaders: ['#', 'Condition', 'Action'],
    releaseHeading: 'Releasing a held button',
    releaseBody:
      'While the button is held, the strip on the right lights up in a ' +
      'colour. Keep holding, and release when the countdown timer shows the ' +
      'digit for that colour in ANY position.',
    releasePoints: [
      'Holding means keeping the button down for at least half a second. Anything shorter counts as a press and release.',
      'Pressing when you should hold, holding when you should press, or releasing at the wrong moment is a strike.',
    ],
    releaseHeaders: ['Strip', 'Release when the timer shows'],
    releaseCell: (color: string, digit: number | string) =>
      [`${color} strip`, `a ${digit} in any position`] as const,
  },
  zh: {
    title: '按钮 (The Button)',
    sketch: '按钮模块示意图',
    intro:
      '一个印有单词的彩色大按钮，右侧有一条深色灯条。要么「按下并立即松开」，' +
      '要么「按住」不放。',
    points: [
      '从上到下阅读下面的规则，套用「第一条」匹配的规则。',
      '电池和指示灯在炸弹外壳上：见附录。',
    ],
    ruleHeaders: ['#', '条件', '操作'],
    releaseHeading: '松开按住的按钮',
    releaseBody:
      '按住按钮时，右侧的灯条会亮起某种颜色。继续按住，当倒计时的「任意一位」' +
      '出现该颜色对应的数字时松开。',
    releasePoints: [
      '「按住」指按下按钮至少半秒；更短的按压算作「按下并立即松开」。',
      '该按住时点按、该点按时按住，或在错误的时刻松开，都会记一次失误(strike)。',
    ],
    releaseHeaders: ['灯条', '当计时器出现以下数字时松开'],
    releaseCell: (color: string, digit: number | string) =>
      [`${color} 灯条`, `任意一位出现 ${digit}`] as const,
  },
  ru: {
    title: 'Кнопка (The Button)',
    sketch: 'Эскиз модуля «Кнопка»',
    intro:
      'Одна большая цветная кнопка с надписью и тёмная полоска справа от неё. ' +
      'Кнопку нужно либо НАЖАТЬ и сразу отпустить, либо УДЕРЖИВАТЬ.',
    points: [
      'Читайте правила ниже сверху вниз и выполните ПЕРВОЕ подходящее.',
      'Батарейки и индикаторы находятся на корпусе бомбы: см. приложение.',
    ],
    ruleHeaders: ['#', 'Условие', 'Действие'],
    releaseHeading: 'Как отпустить удерживаемую кнопку',
    releaseBody:
      'Пока кнопка удерживается, полоска справа светится каким-то цветом. ' +
      'Держите кнопку и отпустите, когда на таймере в ЛЮБОЙ позиции появится ' +
      'цифра для этого цвета.',
    releasePoints: [
      'Удерживать — значит не отпускать кнопку хотя бы полсекунды. Всё, что короче, считается нажатием.',
      'Нажать вместо удержания, удерживать вместо нажатия или отпустить не вовремя — ошибка (strike).',
    ],
    releaseHeaders: ['Полоска', 'Отпустите, когда на таймере'],
    releaseCell: (color: string, digit: number | string) =>
      [`Полоска ${color}`, `${digit} в любой позиции`] as const,
  },
} as const;

const capitalize = (word: string): string => word[0].toUpperCase() + word.slice(1);

/**
 * Structured manual content — NEVER raw HTML or untyped JSX (project rule).
 * Both tables render from the exact data the solver evaluates (BUTTON_RULES,
 * STRIP_RELEASE_DIGIT): the manual the Expert reads and the logic that judges
 * the interaction cannot diverge.
 */
export function getButtonManualPages(locale: Locale = 'en'): ManualPage[] {
  const t = TEXT[locale];
  return [
    {
      chapterId: BUTTON_MODULE_ID,
      chapterTitle: t.title,
      sketch: buttonSketch(t.sketch),
      sections: [
        {
          content: t.intro,
          bullets: [...t.points],
          table: {
            headers: [...t.ruleHeaders],
            rows: BUTTON_RULES.map((rule, i) => [String(i + 1), rule.conditionText, rule.actionText]),
          },
        },
        {
          heading: t.releaseHeading,
          content: t.releaseBody,
          bullets: [...t.releasePoints],
          table: {
            headers: [...t.releaseHeaders],
            rows: STRIP_COLORS.map((color) => [
              ...t.releaseCell(capitalize(color), STRIP_RELEASE_DIGIT[color]),
            ]),
          },
        },
      ],
    },
  ];
}

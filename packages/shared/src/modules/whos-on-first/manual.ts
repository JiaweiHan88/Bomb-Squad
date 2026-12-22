import type { Locale, ManualPage } from '../../types/index.js';
import { WHOS_ON_FIRST_MODULE_ID, DISPLAY_POSITIONS, DISPLAY_WORDS, LABEL_PRIORITIES, WOF_BUTTON_LABELS, POSITION_NAMES } from './types.js';

import { whosOnFirstSketch } from './sketch.js';

/** Locale-keyed prose. Row values — display words, button labels, priority-list
 *  words, position names — are the literal English tokens the Defuser reads off
 *  the bomb, so they stay identical across locales. */
const TEXT = {
  en: {
    title: "Who's on First",
    blank: '(blank)',
    sketch: "Sketch of the Who's on First module",
    intro: 'A display showing a word, above six buttons that each carry a word of their own.',
    points: [
      'Step 1: the display tells you which button to READ.',
      'Step 2: the word on that button tells you which button to PRESS.',
      'Three correct presses disarm the module. A wrong press is a strike and changes nothing.',
      'Many words sound alike (YOUR / YOU\'RE / UR): spell them out.',
    ],
    step1Heading: 'Step 1 — read the display',
    step1Body:
      'Find the word shown on the display below. The eye marks the button ' +
      'to READ: note the word printed on it and go to Step 2.',
    step2Heading: 'Step 2 — press a button',
    step2Body:
      'Find the word you just read in the left column. Press the FIRST word ' +
      'in its list that appears on any of the six buttons. Then repeat from ' +
      'Step 1 with the new display.',
    step2Headers: ['Label', 'Press the first of these that appears'],
  },
  zh: {
    title: "谁在前 (Who's on First)",
    blank: '(空白)',
    sketch: '谁在前模块示意图',
    intro: '显示屏上有一个单词，下方是六个各印着一个单词的按钮。',
    points: [
      '第 1 步：显示屏告诉你要「读取」哪个按钮。',
      '第 2 步：那个按钮上的单词告诉你要「按下」哪个按钮。',
      '按对三次即拆除该模块。按错会记一次失误(strike)，显示屏和按钮保持不变。',
      '很多单词读音相近（YOUR / YOU\'RE / UR）：请逐个字母拼读。',
    ],
    step1Heading: '第 1 步 — 读取显示屏',
    step1Body:
      '在下面找到显示屏上显示的单词。眼睛标出要「读取」的按钮：记下该按钮上印着的单词，' +
      '然后进入第 2 步。（位置名称保留英文，与弹体一致。）',
    step2Heading: '第 2 步 — 按下一个按钮',
    step2Body:
      '在左列找到刚才读到的单词。按下它的列表中「第一个」出现在六个按钮任意之一上的单词。' +
      '然后根据新的显示屏从第 1 步重复。',
    step2Headers: ['标签', '按下下列中最先出现的一个'],
  },
  ru: {
    title: "Кто первый (Who's on First)",
    blank: '(пусто)',
    sketch: 'Эскиз модуля «Кто первый»',
    intro: 'Экран со словом, под ним шесть кнопок, и на каждой — своё слово.',
    points: [
      'Шаг 1: экран указывает, какую кнопку ПРОЧИТАТЬ.',
      'Шаг 2: слово на этой кнопке указывает, какую кнопку НАЖАТЬ.',
      'Три верных нажатия обезвреживают модуль. Неверное нажатие — ошибка (strike), экран и кнопки не меняются.',
      'Многие слова звучат похоже (YOUR / YOU\'RE / UR): называйте их по буквам.',
    ],
    step1Heading: 'Шаг 1 — прочитайте экран',
    step1Body:
      'Найдите ниже слово, которое показывает экран. Глаз отмечает кнопку, ' +
      'которую нужно ПРОЧИТАТЬ: запомните слово на ней и переходите к шагу 2. ' +
      '(Названия позиций оставлены по-английски, как на бомбе.)',
    step2Heading: 'Шаг 2 — нажмите кнопку',
    step2Body:
      'Найдите прочитанное слово в левом столбце. Нажмите ПЕРВОЕ слово из его ' +
      'списка, которое есть на любой из шести кнопок. Затем начните снова ' +
      'с шага 1 — уже для нового экрана.',
    step2Headers: ['Надпись', 'Нажмите первое из этих слов, что есть на кнопках'],
  },
} as const;

/**
 * Structured manual content — NEVER raw HTML or untyped JSX (project rule). Both
 * steps render from the exact DISPLAY_POSITIONS / LABEL_PRIORITIES constants the
 * solver reads, so the manual the Expert reads and the logic that judges a press
 * cannot diverge (the manual test reconstructs both from the page data).
 *
 * Step 1: display word → the button position to READ (drawn as diagrams).
 * Step 2: the read label → the priority list (press the first list word present).
 */
export function getWhosOnFirstManualPages(locale: Locale = 'en'): ManualPage[] {
  const t = TEXT[locale];

  // Step 1 — one small button-layout diagram per display word, with the
  // button to read marked (the blank display is labelled '(blank)'). The
  // position is also named in words under each diagram.
  const step1Entries = DISPLAY_WORDS.map((word) => ({
    label: word === '' ? t.blank : word,
    cell: DISPLAY_POSITIONS[word],
    caption: POSITION_NAMES[DISPLAY_POSITIONS[word]],
  }));

  // Step 2 — one row per button label: [label, comma-joined priority list]. A
  // reference lookup read left to right, so the last column opts out of the
  // viewer's right-align rule (`rightAlignLastColumn: false`, Story TD-9). It
  // also opts OUT of colour-word emphasis: the words are the signal, never
  // their ink.
  const step2Rows: string[][] = WOF_BUTTON_LABELS.map((label) => [label, LABEL_PRIORITIES[label].join(', ')]);

  return [
    {
      chapterId: WHOS_ON_FIRST_MODULE_ID,
      chapterTitle: t.title,
      sketch: whosOnFirstSketch(t.sketch),
      sections: [
        {
          content: t.intro,
          bullets: [...t.points],
        },
        {
          heading: t.step1Heading,
          content: t.step1Body,
          positionGrid: { columns: 2, rows: 3, entries: step1Entries },
        },
        {
          heading: t.step2Heading,
          content: t.step2Body,
          table: {
            headers: [...t.step2Headers],
            rows: step2Rows,
            rightAlignLastColumn: false,
            emphasizeColorWords: false,
          },
        },
      ],
    },
  ];
}

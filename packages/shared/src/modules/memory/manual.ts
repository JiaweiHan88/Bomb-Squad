import type { Locale, ManualPage, ManualSection } from '../../types/index.js';
import { MEMORY_MODULE_ID, MEMORY_DIGITS, type MemoryDigit } from './types.js';
import { MEMORY_RULES, type MemoryInstruction, type MemoryStageRules } from './solve.js';
import { memoryPositionsFigure, memorySketch } from './sketch.js';

/** Locale-keyed prose. The Display digits (row values) are locale-invariant; the
 *  action sentences translate but keep their literal position/label tokens. */
const TEXT = {
  en: {
    title: 'Memory',
    sketch: 'Sketch of the Memory module',
    intro:
      'A display shows one large number. Below it is a row of four buttons, ' +
      'each printed with a number from 1 to 4.',
    points: [
      'There are five stages. Press the correct button to reach the next one; finish all five to disarm.',
      'POSITION is where a button sits, counted from the left. LABEL is the number printed on it. They are rarely the same.',
      'Later stages refer back to earlier presses, so note both the position and the label every time.',
      'A wrong press is a strike and sends the module back to stage 1.',
    ],
    figure: 'Four buttons labelled 3, 1, 2, 4 in positions 1 to 4, counted from the left',
    positionWord: 'position',
    labelWord: 'label',
    stage: (n: number) => `Stage ${n}`,
    displayHeaders: ['Display', 'Action'],
    remember: {
      1: 'Remember both the position and the label you pressed.',
      2: 'Remember both the position and the label you pressed.',
      3: 'Remember the label on the button you pressed.',
      4: 'Remember the label on the button you pressed.',
    } as Readonly<Record<number, string>>,
    instruction: (i: MemoryInstruction): string => {
      switch (i.kind) {
        case 'position':
          return `Press the button in position ${i.value}`;
        case 'label':
          return `Press the button labeled "${i.value}"`;
        case 'samePosition':
          return `Press the same position as stage ${i.stage}`;
        case 'sameLabel':
          return `Press the same label as stage ${i.stage}`;
      }
    },
  },
  zh: {
    title: '记忆 (Memory)',
    sketch: '记忆模块示意图',
    intro: '显示屏上有一个大数字。下方是一排四个按钮，每个按钮上印着 1 到 4 中的一个数字。',
    points: [
      '共有五个阶段。按下正确的按钮进入下一阶段；完成全部五个阶段即可拆除。',
      '「位置」是按钮所在的位置，从左数起。「标签」是按钮上印的数字。两者通常并不相同。',
      '后面的阶段会回溯到前面的按压，所以每次都要同时记下位置和标签。',
      '按错会记一次失误(strike)，并把模块重置回第 1 阶段。',
    ],
    figure: '四个按钮，标签依次为 3、1、2、4，位置从左数起为 1 到 4',
    positionWord: '位置',
    labelWord: '标签',
    stage: (n: number) => `第 ${n} 阶段`,
    displayHeaders: ['显示', '操作'],
    remember: {
      1: '记住你按下的位置和标签。',
      2: '记住你按下的位置和标签。',
      3: '记住你按下的那个按钮上的标签。',
      4: '记住你按下的那个按钮上的标签。',
    } as Readonly<Record<number, string>>,
    instruction: (i: MemoryInstruction): string => {
      switch (i.kind) {
        case 'position':
          return `按下位置 ${i.value} 的按钮`;
        case 'label':
          return `按下标签为 “${i.value}” 的按钮`;
        case 'samePosition':
          return `按下与第 ${i.stage} 阶段相同的位置`;
        case 'sameLabel':
          return `按下与第 ${i.stage} 阶段相同的标签`;
      }
    },
  },
  ru: {
    title: 'Память (Memory)',
    sketch: 'Эскиз модуля «Память»',
    intro: 'На экране — одна крупная цифра. Под ним ряд из четырёх кнопок, на каждой напечатана цифра от 1 до 4.',
    points: [
      'Этапов пять. Нажмите верную кнопку, чтобы перейти к следующему; после пятого модуль обезврежен.',
      'ПОЗИЦИЯ — место кнопки, считая слева. НАДПИСЬ — цифра, напечатанная на ней. Они редко совпадают.',
      'Поздние этапы ссылаются на прежние нажатия, поэтому каждый раз записывайте и позицию, и надпись.',
      'Неверное нажатие — ошибка (strike), и модуль возвращается к этапу 1.',
    ],
    figure: 'Четыре кнопки с надписями 3, 1, 2, 4 в позициях с 1 по 4, считая слева',
    positionWord: 'позиция',
    labelWord: 'надпись',
    stage: (n: number) => `Этап ${n}`,
    displayHeaders: ['Экран', 'Действие'],
    remember: {
      1: 'Запомните и позицию, и надпись нажатой кнопки.',
      2: 'Запомните и позицию, и надпись нажатой кнопки.',
      3: 'Запомните надпись на нажатой кнопке.',
      4: 'Запомните надпись на нажатой кнопке.',
    } as Readonly<Record<number, string>>,
    instruction: (i: MemoryInstruction): string => {
      switch (i.kind) {
        case 'position':
          return `Нажмите позицию ${i.value}`;
        case 'label':
          return `Нажмите надпись «${i.value}»`;
        case 'samePosition':
          return `Нажмите позицию как на этапе ${i.stage}`;
        case 'sameLabel':
          return `Нажмите надпись как на этапе ${i.stage}`;
      }
    },
  },
} as const;

/** Lays sections out two to a row (ManualSection.columns); an odd one out keeps a full row. */
function inPairs(sections: ManualSection[]): ManualSection[] {
  const rows: ManualSection[] = [];
  for (let i = 0; i < sections.length; i += 2) {
    const pair = sections.slice(i, i + 2);
    rows.push(pair.length === 2 ? { content: '', columns: pair } : pair[0]!);
  }
  return rows;
}

/**
 * Structured manual content — NEVER raw HTML or untyped JSX (project rule). All
 * five stage tables render from MEMORY_RULES, the exact constant solveMemory()
 * reads: the Expert's manual and the solver that judges the press cannot diverge.
 */
export function getMemoryManualPages(locale: Locale = 'en'): ManualPage[] {
  const t = TEXT[locale];

  /** One stage's Display → Action table, rendered from the rule data. */
  const stageSection = (stageNumber: number, rules: MemoryStageRules): ManualSection => ({
    heading: t.stage(stageNumber),
    content: t.remember[stageNumber] ?? '',
    table: {
      headers: [...t.displayHeaders],
      rows: MEMORY_DIGITS.map((display: MemoryDigit) => [String(display), t.instruction(rules[display])]),
    },
  });

  return [
    {
      chapterId: MEMORY_MODULE_ID,
      chapterTitle: t.title,
      sketch: memorySketch(t.sketch),
      sections: [
        {
          content: t.intro,
          bullets: [...t.points],
          figure: memoryPositionsFigure(t.figure, t.positionWord, t.labelWord),
        },
        // Two stages to a row, so a later stage and the earlier one it
        // refers back to are on screen together.
        ...inPairs(MEMORY_RULES.map((rules, i) => stageSection(i + 1, rules))),
      ],
    },
  ];
}

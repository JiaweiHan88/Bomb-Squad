import type { Locale, ManualPage } from '../types/index.js';
import {
  INDICATOR_LABELS,
  MAX_BATTERIES,
  MAX_INDICATORS,
  PORT_TYPES,
  SERIAL_LENGTH,
} from '../generation/bombContext.js';

/**
 * The manual's reference appendix for the bomb casing ("edgework"): where the
 * serial number, batteries, indicators and ports are on the chassis and how to
 * read them. Written in this game's own words for this game's own bomb.
 *
 * Not a module chapter: it is NOT in CHAPTER_IDS (Expert chapter allocation
 * only deals out module chapters). Every Expert gets it in addition to their
 * assigned chapters — see REFERENCE_CHAPTER_IDS.
 *
 * Counts and label lists come from the same constants generation draws from,
 * so the appendix cannot promise a label or range the bomb never produces.
 */
export const EDGEWORK_CHAPTER_ID = 'edgework';

/** Reference chapters: always available to every Expert, after the module chapters. */
export const REFERENCE_CHAPTER_IDS = [EDGEWORK_CHAPTER_ID] as const;

const TEXT = {
  en: {
    title: 'Appendix: Bomb Casing',
    intro:
      'Several modules depend on details printed on the bomb casing. Only the ' +
      'Defuser can see them, by turning the bomb to look at its ends, top and ' +
      'bottom. This appendix says where each detail is and how to read it.',
    serialHeading: 'Serial number',
    serialBody:
      `A cream sticker on the right end of the casing. It has ${SERIAL_LENGTH} ` +
      'characters, letters and digits, and the last character is always a ' +
      'digit. The letters O and Y never appear, so a round character is ' +
      'always the digit zero. Read it out one character at a time.',
    batteriesHeading: 'Batteries',
    batteriesBody:
      'A dark tray on the top face, toward the back. Count every brass cell in ' +
      `it: a bomb has from 0 to ${MAX_BATTERIES} batteries. No tray means no ` +
      'batteries.',
    indicatorsHeading: 'Indicators',
    indicatorsBody:
      'Dark chips on the top face, toward the front, each with a three-letter ' +
      'label and a small light. An indicator is LIT when its light glows warm ' +
      'white and UNLIT when the light is dark grey. A rule about a lit ' +
      'indicator ignores the same label when it is unlit. A bomb has from 0 ' +
      `to ${MAX_INDICATORS} indicators, each label at most once. Possible ` +
      'labels:',
    portsHeading: 'Ports',
    portsBody:
      'Dark plates on the bottom face, each printed with its port type. A bomb ' +
      `has from 0 to ${PORT_TYPES.length} ports, each type at most once. ` +
      'Possible types:',
    usesHeading: 'Which modules use the casing',
    usesHeaders: ['Detail', 'Used by'],
    uses: [
      ['Last digit of the serial number', 'Wires, Complicated Wires'],
      ['Vowel in the serial number', 'Simon Says'],
      ['Number of batteries', 'The Button, Complicated Wires'],
      ['Lit indicators', 'The Button'],
      ['Parallel port', 'Complicated Wires'],
    ],
  },
  zh: {
    title: '附录：炸弹外壳',
    intro:
      '有几个模块要用到印在炸弹外壳上的信息。只有拆弹手能看到它们：转动炸弹，' +
      '查看两端、顶面和底面。本附录说明每项信息在哪里、怎么读。',
    serialHeading: '序列号',
    serialBody:
      `外壳右端的一张米色贴纸。共 ${SERIAL_LENGTH} 个字符，由字母和数字组成，` +
      '最后一个字符一定是数字。字母 O 和 Y 不会出现，所以圆形字符一定是数字零。' +
      '请逐个字符读出。',
    batteriesHeading: '电池',
    batteriesBody:
      `顶面靠后的一个深色电池盒。逐个数出里面的黄铜电池：炸弹有 0 到 ${MAX_BATTERIES} 节电池。` +
      '没有电池盒就表示没有电池。',
    indicatorsHeading: '指示灯',
    indicatorsBody:
      '顶面靠前的深色小牌，每块有一个三字母标签和一盏小灯。灯发出暖白色光为「亮」，' +
      '灯为深灰色为「不亮」。规则中提到的亮灯指示灯，不包括同名但不亮的指示灯。' +
      `炸弹有 0 到 ${MAX_INDICATORS} 个指示灯，同一标签最多出现一次。可能的标签：`,
    portsHeading: '端口',
    portsBody:
      `底面的深色铭牌，每块印有端口类型。炸弹有 0 到 ${PORT_TYPES.length} 个端口，` +
      '同一类型最多出现一次。可能的类型：',
    usesHeading: '哪些模块用到外壳信息',
    usesHeaders: ['信息', '使用的模块'],
    uses: [
      ['序列号最后一位数字', '导线、复杂接线'],
      ['序列号中的元音字母', '西蒙说'],
      ['电池数量', '按钮、复杂接线'],
      ['亮着的指示灯', '按钮'],
      ['并行端口 (Parallel)', '复杂接线'],
    ],
  },
} as const;

/** Indicator labels laid out four to a row, so the list reads as a compact grid. */
function inRows(items: readonly string[], perRow: number): string[][] {
  const rows: string[][] = [];
  for (let i = 0; i < items.length; i += perRow) {
    const row = items.slice(i, i + perRow);
    while (row.length < perRow) row.push('');
    rows.push(row);
  }
  return rows;
}

/** Structured manual content — never raw HTML (project rule). */
export function getEdgeworkManualPages(locale: Locale = 'en'): ManualPage[] {
  const t = TEXT[locale];
  return [
    {
      chapterId: EDGEWORK_CHAPTER_ID,
      chapterTitle: t.title,
      sections: [
        { content: t.intro },
        { heading: t.serialHeading, content: t.serialBody },
        { heading: t.batteriesHeading, content: t.batteriesBody },
        {
          heading: t.indicatorsHeading,
          content: t.indicatorsBody,
          table: {
            headers: ['', '', '', ''],
            rows: inRows(INDICATOR_LABELS, 4),
            evenColumns: true,
            emphasizeColorWords: false,
          },
        },
        {
          heading: t.portsHeading,
          content: t.portsBody,
          table: {
            headers: ['', '', ''],
            rows: inRows(PORT_TYPES, 3),
            evenColumns: true,
            emphasizeColorWords: false,
          },
        },
        {
          heading: t.usesHeading,
          content: '',
          table: {
            headers: [...t.usesHeaders],
            rows: t.uses.map((row) => [...row]),
            rightAlignLastColumn: false,
          },
        },
      ],
    },
  ];
}

import type { Locale, ManualPage, PortType } from '../types/index.js';
import {
  INDICATOR_LABELS,
  MAX_BATTERIES,
  MAX_INDICATORS,
  PORT_TYPES,
  SERIAL_LENGTH,
} from '../generation/bombContext.js';
import { batteriesFigure, casingSketch, indicatorsFigure, serialFigure } from './casingSketch.js';

/**
 * The manual's reference appendix for the bomb casing ("edgework"): where the
 * serial number, batteries, indicators and ports are on the case and how to
 * read them. Written in this game's own words for this game's own bomb.
 *
 * Ports are identified by SHAPE: the bomb prints no port names, so the
 * appendix carries a picture chart (drawn by the client from the same art as
 * the 3D ports) with a description of each.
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
    sketch: 'Sketch of the bomb casing, seen from the front',
    serialFigure: 'A serial number sticker reading KT4NE5, with the final digit marked',
    batteriesFigure: 'Two battery holders: one holding two cells, one holding a single cell — three batteries',
    indicatorsFigure: 'Two indicators: FRK with its light on, CAR with its light off',
    lit: 'LIT',
    unlit: 'UNLIT',
    intro:
      'Several modules depend on details of the bomb casing. Only the Defuser ' +
      'can see them, by turning the bomb to look at its two ends and its top. ' +
      'This appendix says where each detail is and how to read it.',
    serialHeading: 'Serial number',
    serialBody:
      `A cream sticker at the top of the right end of the casing. It has ${SERIAL_LENGTH} ` +
      'characters, letters and digits, and the last character is always a ' +
      'digit. The letters O and Y never appear, so a round character is ' +
      'always the digit zero. Read it out one character at a time.',
    batteriesHeading: 'Batteries',
    batteriesBody:
      'Yellow cells clipped into black holders on the left end of the casing, ' +
      'up to two cells per holder. Count the cells, not the holders: a bomb ' +
      `has from 0 to ${MAX_BATTERIES} batteries. No holders means no batteries.`,
    indicatorsHeading: 'Indicators',
    indicatorsBody:
      'Dark blocks on the top of the casing, either side of the carry handle, ' +
      'each with a three-letter label and a small light. An indicator is LIT ' +
      'when its light glows warm white and UNLIT when the light is dark. A rule about a lit ' +
      'indicator ignores the same label when it is unlit. A bomb has from 0 ' +
      `to ${MAX_INDICATORS} indicators, each label at most once. Possible ` +
      'labels:',
    portsHeading: 'Ports',
    portsBody:
      'Steel plates on the right end of the casing, below the serial number. ' +
      'Nothing on the bomb names a port: the Defuser describes its shape and ' +
      'colour, and the Expert matches it to the chart below. A bomb has from ' +
      `0 to ${PORT_TYPES.length} ports, each type at most once.`,
    ports: {
      'DVI-D': 'Wide and white. Three rows of small square holes, with one flat slot beside them.',
      Parallel: 'The widest connector. Pink, with two long rows of round pins.',
      'PS/2': 'Small, round and purple. Six pin holes around a square block.',
      'RJ-45': 'A square socket with a stepped notch at the bottom and a row of gold contacts inside. On the bomb, two small lights sit in its top corners.',
      Serial: 'Short and teal. Two rows of gold pins, five over four.',
      'Stereo RCA': 'Two separate round jacks side by side: one white, one red.',
    },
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
    sketch: '炸弹外壳正面示意图',
    serialFigure: '序列号贴纸 KT4NE5，最后一位数字被标出',
    batteriesFigure: '两个电池座：一个装有两节电池，一个只装一节——共三节电池',
    indicatorsFigure: '两个指示灯：FRK 灯亮，CAR 灯不亮',
    lit: '亮',
    unlit: '不亮',
    intro:
      '有几个模块要用到炸弹外壳上的信息。只有拆弹手能看到它们：转动炸弹，' +
      '查看两端和顶面。本附录说明每项信息在哪里、怎么读。',
    serialHeading: '序列号',
    serialBody:
      `外壳右端上方的一张米色贴纸。共 ${SERIAL_LENGTH} 个字符，由字母和数字组成，` +
      '最后一个字符一定是数字。字母 O 和 Y 不会出现，所以圆形字符一定是数字零。' +
      '请逐个字符读出。',
    batteriesHeading: '电池',
    batteriesBody:
      '外壳左端的黑色电池座里卡着黄色电池，每个电池座最多两节。数电池，不要数电池座：' +
      `炸弹有 0 到 ${MAX_BATTERIES} 节电池。没有电池座就表示没有电池。`,
    indicatorsHeading: '指示灯',
    indicatorsBody:
      '外壳顶面、提手两侧的深色小块，每块有一个三字母标签和一盏小灯。灯发出暖白色光为「亮」，' +
      '灯是暗的为「不亮」。规则中提到的亮灯指示灯，不包括同名但不亮的指示灯。' +
      `炸弹有 0 到 ${MAX_INDICATORS} 个指示灯，同一标签最多出现一次。可能的标签：`,
    portsHeading: '端口',
    portsBody:
      '外壳右端、序列号下方的钢制面板。炸弹上不会写出端口的名称：由拆弹手描述形状和颜色，' +
      `专家对照下面的图表辨认。炸弹有 0 到 ${PORT_TYPES.length} 个端口，同一类型最多出现一次。`,
    ports: {
      'DVI-D': '宽，白色。三排小方孔，旁边有一条扁平的槽。',
      Parallel: '最宽的接口。粉红色，有两长排圆针。',
      'PS/2': '小，圆形，紫色。六个针孔围着一个方块。',
      'RJ-45': '方形插口，底部有阶梯形缺口，里面有一排金色触点。在炸弹上，插口上方两角各有一盏小灯。',
      Serial: '短，青色。两排金色针脚，上五下四。',
      'Stereo RCA': '并排的两个独立圆形插孔：一白一红。',
    },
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
  ru: {
    title: 'Приложение: корпус бомбы',
    sketch: 'Эскиз корпуса бомбы, вид спереди',
    serialFigure: 'Наклейка с серийным номером KT4NE5, последняя цифра выделена',
    batteriesFigure: 'Два держателя: в одном две батарейки, в другом одна — всего три батарейки',
    indicatorsFigure: 'Два индикатора: у FRK лампочка горит, у CAR не горит',
    lit: 'ГОРИТ',
    unlit: 'НЕ ГОРИТ',
    intro:
      'Несколько модулей зависят от деталей корпуса бомбы. Видит их только ' +
      'сапёр: для этого он поворачивает бомбу и осматривает оба торца и верх. ' +
      'Здесь указано, где искать каждую деталь и как её читать.',
    serialHeading: 'Серийный номер',
    serialBody:
      `Кремовая наклейка вверху правого торца корпуса. В номере ${SERIAL_LENGTH} ` +
      'символов — буквы и цифры, последний символ всегда цифра. Букв O и Y ' +
      'в номере не бывает, поэтому круглый символ — всегда цифра ноль. ' +
      'Читайте номер по одному символу.',
    batteriesHeading: 'Батарейки',
    batteriesBody:
      'Жёлтые батарейки в чёрных держателях на левом торце корпуса, не больше ' +
      'двух в держателе. Считайте батарейки, а не держатели: на бомбе ' +
      `от 0 до ${MAX_BATTERIES} батареек. Нет держателей — нет и батареек.`,
    indicatorsHeading: 'Индикаторы',
    indicatorsBody:
      'Тёмные плашки на верху корпуса, по обе стороны от ручки; на каждой — ' +
      'трёхбуквенная надпись и маленькая лампочка. Индикатор ГОРИТ, если ' +
      'лампочка светится тёплым белым светом, и НЕ ГОРИТ, если она тёмная. ' +
      'Правило о горящем индикаторе не касается индикатора с той же надписью, ' +
      `который не горит. На бомбе от 0 до ${MAX_INDICATORS} индикаторов, каждая ` +
      'надпись — не больше одного раза. Возможные надписи:',
    portsHeading: 'Порты',
    portsBody:
      'Стальные пластины на правом торце корпуса, под серийным номером. ' +
      'Названий портов на бомбе нет: сапёр описывает форму и цвет, а эксперт ' +
      `находит порт в таблице ниже. На бомбе от 0 до ${PORT_TYPES.length} ` +
      'портов, каждого типа — не больше одного.',
    ports: {
      'DVI-D': 'Широкий, белый. Три ряда мелких квадратных отверстий и плоская прорезь сбоку.',
      Parallel: 'Самый широкий разъём. Розовый, с двумя длинными рядами круглых штырьков.',
      'PS/2': 'Маленький, круглый, фиолетовый. Шесть отверстий вокруг квадратного выступа.',
      'RJ-45': 'Квадратное гнездо со ступенчатым вырезом снизу и рядом золотых контактов внутри. На бомбе в его верхних углах горят две маленькие лампочки.',
      Serial: 'Короткий, бирюзовый. Два ряда золотых штырьков: пять над четырьмя.',
      'Stereo RCA': 'Два отдельных круглых гнезда рядом: белое и красное.',
    },
    usesHeading: 'Каким модулям нужен корпус',
    usesHeaders: ['Деталь', 'Где нужна'],
    uses: [
      ['Последняя цифра серийного номера', 'Провода, Сложные провода'],
      ['Гласная в серийном номере', 'Саймон говорит'],
      ['Число батареек', 'Кнопка, Сложные провода'],
      ['Горящие индикаторы', 'Кнопка'],
      ['Параллельный порт (Parallel)', 'Сложные провода'],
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
      sketch: casingSketch(t.sketch),
      sections: [
        { content: t.intro },
        {
          heading: t.serialHeading,
          content: t.serialBody,
          figure: serialFigure(t.serialFigure, 'KT4NE5'),
          figurePlacement: 'beside',
        },
        {
          heading: t.batteriesHeading,
          content: t.batteriesBody,
          figure: batteriesFigure(t.batteriesFigure),
          figurePlacement: 'beside',
        },
        {
          heading: t.indicatorsHeading,
          content: t.indicatorsBody,
          figure: indicatorsFigure(t.indicatorsFigure, t.lit, t.unlit),
          figurePlacement: 'beside',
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
          ports: {
            entries: PORT_TYPES.map((port) => ({ port, description: (t.ports as Record<PortType, string>)[port] })),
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

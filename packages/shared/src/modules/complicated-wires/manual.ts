import type { Locale, ManualPage, ManualVenn, ManualVennSet } from '../../types/index.js';
import { COMPLICATED_WIRES_MODULE_ID, type WireAttributes } from './types.js';
import { codeForAttributes } from './solve.js';
import { CW_VENN_ELLIPSES, CW_VENN_HEIGHT, CW_VENN_REGION_POINTS, CW_VENN_WIDTH } from './venn.js';

/** Locale-keyed prose. The cut-code LETTERS (C/D/S/P/B) printed in the Venn
 *  regions are locale-invariant; only names and descriptions translate. */
const TEXT = {
  en: {
    title: 'Complicated Wires',
    intro:
      'The module shows three to six wires, each carrying any combination of ' +
      'four attributes: a red stripe, a blue stripe, a white star, and a lit ' +
      'LED. Evaluate each wire INDEPENDENTLY: read its four attributes, find ' +
      'the region of the Venn diagram below where exactly those attributes ' +
      'overlap, and apply the cut code printed there. Cut every wire that ' +
      'should be cut; leave the rest. A severed wire cannot be un-cut.',
    codesHeading: 'Cut codes',
    codesBody:
      'Each region of the Venn diagram holds one code. S, P and B depend on the ' +
      "bomb's edgework (serial number, ports, batteries), which the Defuser " +
      'reads off the bomb face.',
    codesHeaders: ['Code', 'Rule'],
    codeRules: [
      'Cut the wire',
      'Do not cut the wire',
      'Cut only if the last digit of the serial number is even',
      'Cut only if the bomb has a Parallel port',
      'Cut only if the bomb has two or more batteries',
    ],
    vennHeading: 'Venn diagram',
    vennBody:
      'Each outline holds the wires that have one attribute: red stripe (solid ' +
      'red line), blue stripe (dashed blue line), star (dotted black line), lit ' +
      'LED (dash-dot yellow line). A wire sits inside the outline of every ' +
      'attribute it has and outside all the others; a wire with none of the ' +
      'four sits in the frame, outside every outline.',
    setNames: { redStripe: 'Red stripe', blueStripe: 'Blue stripe', star: 'Star', led: 'LED' },
    noAttributes: 'No attributes',
    vennDescription:
      'Venn diagram of the four wire attributes, with a cut code in each of its 16 regions',
  },
  zh: {
    title: '复杂接线 (Complicated Wires)',
    intro:
      '模块上有三到六根导线，每根可带有四种属性的任意组合：红色条纹、蓝色条纹、' +
      '白色星标、以及点亮的 LED。逐根「独立」判断：读出它的四个属性，在下面的' +
      '维恩图中找到恰好是这些属性重叠的区域，套用其中印的剪断代码。应剪断的全部剪断，其余保留。' +
      '剪断的导线无法复原。',
    codesHeading: '剪断代码',
    codesBody:
      '维恩图的每个区域给出一个代码。S、P、B 取决于炸弹的边缘信息（序列号、端口、' +
      '电池），由拆弹手从弹体表面读取。',
    codesHeaders: ['代码', '规则'],
    codeRules: [
      '剪断该导线',
      '不要剪断该导线',
      '仅当序列号最后一位为偶数时剪断',
      '仅当炸弹有并行端口(Parallel)时剪断',
      '仅当炸弹有两个或以上电池时剪断',
    ],
    vennHeading: '维恩图',
    vennBody:
      '每个轮廓包含带有某一属性的导线：红色条纹（红色实线）、蓝色条纹（蓝色虚线）、' +
      '星标（黑色点线）、点亮的 LED（黄色点划线）。导线位于它具有的每个属性的轮廓之内、' +
      '其余轮廓之外；四种属性都没有的导线位于所有轮廓之外的方框中。',
    setNames: { redStripe: '红条纹', blueStripe: '蓝条纹', star: '星标', led: 'LED' },
    noAttributes: '无任何属性',
    vennDescription: '四种导线属性的维恩图，16 个区域中各印有一个剪断代码',
  },
} as const;

/** The five cut-code LETTERS — locale-invariant, referenced by the truth table. */
const CODE_LETTERS = ['C', 'D', 'S', 'P', 'B'] as const;

type AttrKey = keyof WireAttributes;
const ATTR_ORDER: readonly AttrKey[] = ['redStripe', 'blueStripe', 'star', 'led'];

/**
 * How each attribute's outline is drawn and where its name is printed: at the
 * end of a leader line running from the ellipse tip out past the frame. Line
 * style and name, not colour alone, tell the outlines apart.
 */
const SET_STYLE: Readonly<
  Record<AttrKey, Omit<ManualVennSet, 'label' | 'cx' | 'cy' | 'rx' | 'ry' | 'rotation'>>
> = {
  redStripe: { line: 'solid', color: 'red', leaderX: 24.3, leaderY: 287.9, labelX: -10, labelY: 317.6, labelAnchor: 'end' },
  blueStripe: { line: 'dashed', color: 'blue', leaderX: 369.1, leaderY: 74.4, labelX: 450, labelY: 4.3, labelAnchor: 'start' },
  star: { line: 'dotted', color: 'black', leaderX: 70.9, leaderY: 74.4, labelX: -10, labelY: 4.3, labelAnchor: 'end' },
  led: { line: 'dash-dot', color: 'yellow', leaderX: 415.7, leaderY: 287.9, labelX: 450, labelY: 317.6, labelAnchor: 'start' },
};

/**
 * The Venn diagram as manual data. Each region's letter comes from
 * `codeForAttributes` — the very lookup the solver uses — so the Expert's
 * diagram and the judge of the cut cannot diverge.
 */
export function getComplicatedWiresVenn(locale: Locale = 'en'): ManualVenn {
  const t = TEXT[locale];
  return {
    width: CW_VENN_WIDTH,
    height: CW_VENN_HEIGHT,
    description: t.vennDescription,
    sets: ATTR_ORDER.map((key) => ({ label: t.setNames[key], ...CW_VENN_ELLIPSES[key], ...SET_STYLE[key] })),
    regions: CW_VENN_REGION_POINTS.map(({ attrs, x, y }) => {
      const code = codeForAttributes(attrs);
      const present = ATTR_ORDER.filter((key) => attrs[key]).map((key) => t.setNames[key]);
      return {
        members: ATTR_ORDER.map((key) => attrs[key]),
        text: code,
        x,
        y,
        alt: `${present.length > 0 ? present.join(' + ') : t.noAttributes}: ${code}`,
      };
    }),
  };
}

/**
 * Structured manual content — NEVER raw HTML or untyped JSX (project rule).
 * The cut codes are drawn as a Venn diagram (getComplicatedWiresVenn) built
 * from the solver's own lookup; the PageRenderer draws it as SVG and also
 * lists every region as text for screen readers.
 */
export function getComplicatedWiresManualPages(locale: Locale = 'en'): ManualPage[] {
  const t = TEXT[locale];
  return [
    {
      chapterId: COMPLICATED_WIRES_MODULE_ID,
      chapterTitle: t.title,
      sections: [
        {
          content: t.intro,
        },
        {
          heading: t.codesHeading,
          content: t.codesBody,
          table: {
            headers: [...t.codesHeaders],
            rows: CODE_LETTERS.map((letter, i) => [letter, t.codeRules[i]!]),
          },
        },
        {
          heading: t.vennHeading,
          content: t.vennBody,
          venn: getComplicatedWiresVenn(locale),
        },
      ],
    },
  ];
}

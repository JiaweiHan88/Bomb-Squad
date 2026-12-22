import type { Locale, ManualMaze, ManualPage } from '../../types/index.js';
import { GRID_SIZE, MAZES_MODULE_ID, MAZE_LAYOUTS } from './types.js';
import { mazesSketch } from './sketch.js';

/** Locale-keyed prose. The maze layouts (walls + markers) are locale-invariant. */
const TEXT = {
  en: {
    title: 'Mazes',
    sketch: 'Sketch of the Mazes module',
    intro:
      'A dark grid of dots with two green rings, a white light and a red ' +
      'triangle. An arrow button sits on each side of the grid.',
    points: [
      'Find the maze below whose two circles sit where the green rings are on the module.',
      'Guide the white light to the red triangle with the arrow buttons.',
      'The lines are walls. They are printed here but invisible on the bomb.',
      'Moving into a wall, or off the edge of the grid, is a strike. The light stays where it is.',
    ],
    gridHeading: 'The nine mazes',
  },
  zh: {
    title: '迷宫 (Mazes)',
    sketch: '迷宫模块示意图',
    intro: '一块深色的点阵，上面有两个绿色圆环、一个白色光点和一个红色三角。点阵四边各有一个方向按钮。',
    points: [
      '在下面找到两个圆圈位置与模块上绿色圆环一致的那张迷宫。',
      '用方向按钮把白色光点引到红色三角。',
      '线条就是墙。它们画在手册上，但在弹体上是看不见的。',
      '撞墙或移出网格边缘都会记一次失误(strike)，光点保持原位。',
    ],
    gridHeading: '九张迷宫',
  },
  ru: {
    title: 'Лабиринты (Mazes)',
    sketch: 'Эскиз модуля «Лабиринты»',
    intro:
      'Тёмная сетка из точек с двумя зелёными кольцами, белым огоньком и ' +
      'красным треугольником. С каждой стороны сетки — кнопка-стрелка.',
    points: [
      'Найдите ниже лабиринт, у которого два кружка стоят там же, где зелёные кольца на модуле.',
      'Кнопками-стрелками проведите белый огонёк к красному треугольнику.',
      'Линии — это стены. Здесь они нарисованы, а на бомбе их не видно.',
      'Шаг в стену или за край сетки — ошибка (strike). Огонёк остаётся на месте.',
    ],
    gridHeading: 'Девять лабиринтов',
  },
} as const;

/**
 * Structured manual content — NEVER raw HTML or untyped JSX (project rule). The
 * 9 mazes render from the exact MAZE_LAYOUTS constant the reducer reads (same
 * walls + markers), so the manual the Expert reads and the logic that judges a
 * move cannot diverge (the manual test asserts the emitted mazes reconstruct
 * MAZE_LAYOUTS exactly).
 *
 * The manual shows the STATIC layout only — walls + markers. It does NOT show a
 * start/target: those are per-instance (seeded) and live on the bomb, not the
 * manual. The Expert matches the on-bomb markers to one of these 9 mazes, then
 * reads the walls to guide the Defuser's white light to the red triangle.
 */
export function getMazesManualPages(locale: Locale = 'en'): ManualPage[] {
  const t = TEXT[locale];
  const mazes: ManualMaze[] = MAZE_LAYOUTS.map((layout) => ({
    size: GRID_SIZE,
    markers: layout.markers,
    walls: layout.walls,
  }));

  return [
    {
      chapterId: MAZES_MODULE_ID,
      chapterTitle: t.title,
      sketch: mazesSketch(t.sketch),
      sections: [
        {
          content: t.intro,
          bullets: [...t.points],
        },
        {
          heading: t.gridHeading,
          content: '',
          mazes,
        },
      ],
    },
  ];
}

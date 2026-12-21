import type { SymbolId } from './types.js';

/**
 * The Keypads symbol artwork — 27 ORIGINAL line-drawn symbols designed for this
 * game (not traced from any other manual or font). One drawing per symbol id,
 * used by BOTH sides of the asymmetry: the manual renders it as SVG and the
 * bomb builds three.js geometry from the very same path data, so what the
 * Defuser sees and what the Expert reads cannot drift apart.
 *
 * Coordinates are on a KEYPAD_SYMBOL_VIEWBOX × KEYPAD_SYMBOL_VIEWBOX square,
 * y pointing DOWN (SVG convention). `strokes` are drawn as lines of
 * KEYPAD_SYMBOL_STROKE width with round caps/joins; `fills` are solid shapes
 * (dots, arrowheads, the crescent). Plain SVG path data only (M/L/H/V/A/C/Q/Z)
 * so any SVG renderer — and three's SVGLoader — can draw it.
 *
 * `label` is a short plain-English name: the accessible name in the manual and
 * a common vocabulary for tests. The manual deliberately does NOT print it —
 * describing the shapes to each other is the module's challenge.
 */
export interface KeypadSymbolArt {
  readonly label: string;
  readonly strokes: readonly string[];
  readonly fills: readonly string[];
}

/** Side of the square the path data is drawn on. */
export const KEYPAD_SYMBOL_VIEWBOX = 100;
/** Line width of every stroke, in viewBox units. */
export const KEYPAD_SYMBOL_STROKE = 7;

/** A closed circle outline (two half-arcs) as path data. */
const ring = (cx: number, cy: number, r: number): string =>
  `M${cx - r},${cy} A${r},${r} 0 1 0 ${cx + r},${cy} A${r},${r} 0 1 0 ${cx - r},${cy} Z`;

/** A solid dot — same outline as `ring`, used as a fill. */
const dot = ring;

export const KEYPAD_SYMBOL_ART: Readonly<Record<SymbolId, KeypadSymbolArt>> = {
  magnifier: {
    label: 'magnifier',
    strokes: [ring(42, 42, 22), 'M58,58 L82,82'],
    fills: [],
  },
  crown: {
    label: 'crown',
    strokes: ['M18,76 L18,30 L36,52 L50,24 L64,52 L82,30 L82,76 Z'],
    fills: [],
  },
  twig: {
    label: 'twig',
    strokes: ['M50,88 L50,14', 'M50,60 L26,38', 'M50,40 L72,22'],
    fills: [],
  },
  stairs: {
    label: 'stairs',
    strokes: ['M16,84 L16,66 L38,66 L38,46 L60,46 L60,26 L84,26'],
    fills: [],
  },
  ladder: {
    label: 'ladder',
    strokes: ['M32,14 L32,86', 'M68,14 L68,86', 'M32,32 L68,32', 'M32,50 L68,50', 'M32,68 L68,68'],
    fills: [],
  },
  hook: {
    label: 'hook',
    strokes: ['M22,18 L78,18', 'M58,18 L58,64 A18,18 0 0 1 22,64'],
    fills: [],
  },
  moon: {
    label: 'crescent moon and dot',
    strokes: [],
    fills: ['M60,16 A34,34 0 0 0 60,84 A44,44 0 0 1 60,16 Z', dot(78, 50, 7)],
  },
  comb: {
    label: 'comb',
    strokes: ['M16,28 L84,28', 'M24,28 L24,78', 'M41,28 L41,78', 'M59,28 L59,78', 'M76,28 L76,78'],
    fills: [],
  },
  spiral: {
    label: 'square spiral',
    strokes: ['M50,52 L62,52 L62,38 L36,38 L36,66 L76,66 L76,24 L22,24 L22,82'],
    fills: [],
  },
  sun: {
    label: 'sun',
    strokes: [
      ring(50, 50, 15),
      'M76,50 L87,50',
      'M68.4,68.4 L76.2,76.2',
      'M50,76 L50,87',
      'M31.6,68.4 L23.8,76.2',
      'M24,50 L13,50',
      'M31.6,31.6 L23.8,23.8',
      'M50,24 L50,13',
      'M68.4,31.6 L76.2,23.8',
    ],
    fills: [],
  },
  return: {
    label: 'circular arrow',
    strokes: ['M74.2,38 A28,28 0 1 1 43,24.8'],
    fills: ['M58,22 L44.6,33.7 L41.4,15.9 Z'],
  },
  target: {
    label: 'circle with a cross',
    strokes: [ring(50, 50, 32), 'M50,26 L50,74', 'M26,50 L74,50'],
    fills: [],
  },
  horseshoe: {
    label: 'horseshoe',
    strokes: ['M30,84 L30,44 A20,20 0 0 1 70,44 L70,84', 'M18,84 L38,84', 'M62,84 L82,84'],
    fills: [],
  },
  chain: {
    label: 'two linked rings',
    strokes: [ring(37, 50, 21), ring(63, 50, 21)],
    fills: [],
  },
  wave: {
    label: 'wave over a line',
    strokes: ['M12,44 C24,18 38,18 50,44 C62,70 76,70 88,44', 'M20,80 L80,80'],
    fills: [],
  },
  key: {
    label: 'key',
    strokes: [ring(50, 26, 13), 'M50,39 L50,86', 'M50,70 L66,70', 'M50,82 L62,82'],
    fills: [],
  },
  flag: {
    label: 'flag',
    strokes: ['M28,88 L28,14', 'M28,16 L76,31 L28,46'],
    fills: [],
  },
  window: {
    label: 'window with four panes',
    strokes: ['M20,20 L80,20 L80,80 L20,80 Z', 'M50,20 L50,80', 'M20,50 L80,50'],
    fills: [],
  },
  eye: {
    label: 'eye',
    strokes: ['M12,50 Q50,12 88,50 Q50,88 12,50 Z'],
    fills: [dot(50, 50, 10)],
  },
  anchor: {
    label: 'anchor',
    strokes: [ring(50, 20, 8), 'M50,28 L50,88', 'M34,42 L66,42', 'M22,60 A28,28 0 0 0 78,60'],
    fills: [],
  },
  'box-dot': {
    label: 'square with a dot in the corner',
    strokes: ['M20,20 L80,20 L80,80 L20,80 Z'],
    fills: [dot(64, 36, 8)],
  },
  hourglass: {
    label: 'hourglass',
    strokes: ['M24,14 L76,14 L24,86 L76,86 Z'],
    fills: [],
  },
  diamond: {
    label: 'diamond with a dot',
    strokes: ['M50,14 L84,50 L50,86 L16,50 Z'],
    fills: [dot(50, 50, 8)],
  },
  chevrons: {
    label: 'double chevron',
    strokes: ['M22,22 L48,50 L22,78', 'M52,22 L78,50 L52,78'],
    fills: [],
  },
  house: {
    label: 'house',
    strokes: ['M18,46 L50,16 L82,46 L82,84 L18,84 Z', 'M42,84 L42,62 L58,62 L58,84'],
    fills: [],
  },
  'split-triangle': {
    label: 'triangle crossed by a line',
    strokes: ['M50,18 L82,80 L18,80 Z', 'M8,56 L92,56'],
    fills: [],
  },
  cup: {
    label: 'cup',
    strokes: ['M24,18 L76,18', 'M24,18 C24,62 76,62 76,18', 'M50,51 L50,80', 'M32,82 L68,82'],
    fills: [],
  },
};

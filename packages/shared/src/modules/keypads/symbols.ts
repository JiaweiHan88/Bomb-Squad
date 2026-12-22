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
  'forked-stem': { label: 'forked stem with a crossbar', strokes: ['M50,88 L50,50', 'M50,50 C50,30 30,34 26,14', 'M50,50 C50,30 70,34 74,14', 'M36,72 L64,72'], fills: [] },
  'zigzag-dot': { label: 'zigzag with a dot', strokes: ['M16,78 L36,22 L58,78 L78,22'], fills: [dot(84, 80, 7)] },
  'double-arc': { label: 'two arches over a stem', strokes: ['M16,66 A34,34 0 0 1 84,66', 'M34,66 A16,16 0 0 1 66,66', 'M50,50 L50,88'], fills: [] },
  'eye-slit': { label: 'almond with a vertical slit', strokes: ['M12,50 Q50,12 88,50 Q50,88 12,50 Z', 'M50,32 L50,68'], fills: [] },
  coil: { label: 'coil', strokes: ['M44,50 A8,8 0 0 1 60,50 A20,20 0 0 1 20,50 A32,32 0 0 1 84,50'], fills: [] },
  'down-triangle-dot': { label: 'downward triangle with a dot', strokes: ['M16,22 L84,22 L50,84 Z'], fills: [dot(50, 44, 7)] },
  'split-ring': { label: 'ring cut by a line, dot above', strokes: [ring(50, 58, 24), 'M12,58 L88,58'], fills: [dot(50, 16, 7)] },
  'stepped-hook': { label: 'stepped line with a hook', strokes: ['M18,22 L48,22 L48,50 L80,50 L80,80 L58,80'], fills: [] },
  'slant-bars': { label: 'three slanted bars on a base', strokes: ['M22,68 L38,18', 'M44,68 L60,18', 'M66,68 L82,18', 'M14,84 L86,84'], fills: [] },
  'ringed-stem': { label: 'stem through two rings', strokes: [ring(50, 31, 14), ring(50, 69, 14), 'M50,8 L50,92'], fills: [] },
  'brackets-dot': { label: 'dot between square brackets', strokes: ['M38,16 L20,16 L20,84 L38,84', 'M62,16 L80,16 L80,84 L62,84'], fills: [dot(50, 50, 9)] },
  'tent-curl': { label: 'peak with a curled foot', strokes: ['M14,82 L48,18 L76,72 Q84,88 64,86'], fills: [] },
  'linked-loops': { label: 'two loops on a vertical line', strokes: [ring(32, 50, 18), ring(68, 50, 18), 'M50,14 L50,86'], fills: [] },
  'half-disc-bars': { label: 'half disc with two bars', strokes: ['M46,16 A34,34 0 0 1 46,84 Z', 'M12,38 L46,38', 'M12,62 L46,62'], fills: [] },
  'x-dots': { label: 'cross with dots either side', strokes: ['M30,20 L70,80', 'M70,20 L30,80'], fills: [dot(13, 50, 7), dot(87, 50, 7)] },
  'angle-arc': { label: 'angle marked with an arc', strokes: ['M16,82 L86,82', 'M16,82 L66,18', 'M50,82 A34,34 0 0 0 36.9,55.2'], fills: [] },
  'nested-corners': { label: 'two nested corners', strokes: ['M20,16 L20,82 L84,82', 'M40,16 L40,62 L84,62'], fills: [] },
  'wave-dots': { label: 'wave with two dots', strokes: ['M10,50 C24,20 36,20 50,50 C64,80 76,80 90,50'], fills: [dot(30, 74, 7), dot(70, 26, 7)] },
  'diamond-stem': { label: 'small diamond on a crossed stem', strokes: ['M50,12 L66,30 L50,48 L34,30 Z', 'M50,48 L50,88', 'M30,70 L70,70'], fills: [] },
  'hex-bar': { label: 'hexagon with a bar', strokes: ['M84,50 L67,79.4 L33,79.4 L16,50 L33,20.6 L67,20.6 Z', 'M50,34 L50,66'], fills: [] },
  'struck-s': { label: 'S curve struck through', strokes: ['M72,22 C46,6 18,30 48,48 C78,66 56,94 28,78', 'M16,50 L84,50'], fills: [] },
  'twin-wedges': { label: 'two wedges meeting at a point', strokes: ['M14,22 L50,50 L14,78 Z', 'M86,22 L50,50 L86,78 Z'], fills: [] },
  asterisk: { label: 'six-pointed asterisk', strokes: ['M50,12 L50,88', 'M17,31 L83,69', 'M17,69 L83,31'], fills: [] },
  'three-rings': { label: 'three small rings', strokes: [ring(50, 28, 14), ring(29, 66, 14), ring(71, 66, 14)], fills: [] },
  'back-hooks': { label: 'two hooks back to back', strokes: ['M42,14 L42,60 A15,15 0 0 1 12,60', 'M58,14 L58,60 A15,15 0 0 0 88,60'], fills: [] },
  'crescent-bar': { label: 'bowl-shaped crescent under a bar', strokes: ['M50,12 L50,42', 'M30,24 L70,24'], fills: ['M14,42 A36,36 0 0 0 86,42 A44,44 0 0 1 14,42 Z'] },
  'corner-ticks-dot': { label: 'dot framed by four corners', strokes: ['M16,38 L16,16 L38,16', 'M62,16 L84,16 L84,38', 'M84,62 L84,84 L62,84', 'M38,84 L16,84 L16,62'], fills: [dot(50, 50, 10)] },
};

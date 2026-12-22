import type { ManualSketch, ManualSketchShape } from '../../types/index.js';
import { moduleFrame, skDiamond } from '../../manual/sketch.js';
import type { SimonColor } from './types.js';

/** Where each coloured button sits in the diamond, as offsets from its centre. */
const SIMON_LAYOUT: ReadonlyArray<{ color: SimonColor; dx: number; dy: number }> = [
  { color: 'blue', dx: 0, dy: -1 },
  { color: 'red', dx: -1, dy: 0 },
  { color: 'yellow', dx: 1, dy: 0 },
  { color: 'green', dx: 0, dy: 1 },
];

function diamond(cx: number, cy: number, offset: number, half: number): ManualSketchShape[] {
  return SIMON_LAYOUT.map(({ color, dx, dy }) => ({
    d: skDiamond(cx + dx * offset, cy + dy * offset, half),
    fill: color,
    stroke: 'ink',
    width: 1.6,
  }));
}

/** Simon Says: four coloured buttons arranged as a diamond. */
export function simonSaysSketch(label: string): ManualSketch {
  return { label, shapes: [...moduleFrame(), ...diamond(46, 55, 19, 17.5)] };
}

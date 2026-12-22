import type { ManualSketch, ManualSketchShape } from '../../types/index.js';
import { moduleFrame, skArrow, skCircle, skKey, skPoly, skRect } from '../../manual/sketch.js';

/** Mazes: a dark grid of dots with two green rings, a white light and a red triangle, an arrow button on each side. */
export function mazesSketch(label: string): ManualSketch {
  const at = (i: number): number => 30.5 + i * 7.8;
  let dots = '';
  for (let row = 0; row < 6; row++) for (let col = 0; col < 6; col++) dots += skCircle(at(col), at(row), 0.9);
  const shapes: ManualSketchShape[] = [
    ...moduleFrame(),
    { d: skRect(24, 24, 52, 52, 2), fill: 'ink' },
    { d: dots, fill: 'shade' },
    { d: skCircle(at(1), at(1), 3.2) + skCircle(at(0), at(4), 3.2), stroke: 'green', width: 1.7 },
    { d: skCircle(at(3), at(0), 2.7), fill: 'paper' },
    { d: skPoly([at(2), at(5) - 3], [at(2) + 3.2, at(5) + 2.2], [at(2) - 3.2, at(5) + 2.2]), fill: 'red' },
    skKey(43, 9, 14, 10),
    { d: skArrow(50, 14, 2.8, 'up'), fill: 'ink' },
    skKey(43, 81, 14, 10),
    { d: skArrow(50, 86, 2.8, 'down'), fill: 'ink' },
    skKey(9, 43, 10, 14),
    { d: skArrow(14, 50, 2.8, 'left'), fill: 'ink' },
    skKey(81, 43, 10, 14),
    { d: skArrow(86, 50, 2.8, 'right'), fill: 'ink' },
  ];
  return { label, shapes };
}

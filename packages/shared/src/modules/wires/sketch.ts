import type { ManualSketch, ManualSketchShape } from '../../types/index.js';
import { moduleFrame, skCircle, skRect, skWireAcross } from '../../manual/sketch.js';

/** Wires as the Defuser sees it: coloured wires strung left to right between two rows of terminals. */
export function wiresSketch(label: string): ManualSketch {
  const colors = ['blue', 'yellow', 'black', 'red', 'yellow'] as const;
  const shapes: ManualSketchShape[] = [...moduleFrame(), { d: skRect(25, 24, 46, 65, 1.5), fill: 'shade' }];
  colors.forEach((color, i) => {
    const y = 30 + i * 13;
    shapes.push({ d: skWireAcross(17, 79, y), stroke: color, width: 3.2 });
    shapes.push({ d: skCircle(17, y, 2.6) + skCircle(79, y, 2.6), fill: 'white', stroke: 'ink', width: 1.2 });
  });
  return { label, shapes };
}

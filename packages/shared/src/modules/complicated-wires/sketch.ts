import type { ManualSketch, ManualSketchShape } from '../../types/index.js';
import { moduleFrame, skCircle, skRect, skStar, skWireDown } from '../../manual/sketch.js';

type WireInk = 'red' | 'blue' | 'white';

/** Complicated Wires: a row of lights, striped wires running top to bottom, and a row of star boxes. */
export function complicatedWiresSketch(label: string): ManualSketch {
  // Every wire is striped on the bomb: white with red, white with blue, or red with blue.
  const wires: ReadonlyArray<{ base: WireInk; stripe?: WireInk; led: boolean; star: boolean }> = [
    { base: 'white', stripe: 'red', led: false, star: false },
    { base: 'white', stripe: 'red', led: true, star: false },
    { base: 'red', stripe: 'blue', led: false, star: false },
    { base: 'white', stripe: 'blue', led: true, star: true },
    { base: 'white', stripe: 'blue', led: true, star: true },
    { base: 'white', led: false, star: false },
  ];
  const shapes: ManualSketchShape[] = [...moduleFrame()];
  wires.forEach((wire, i) => {
    const x = 17 + i * 11;
    const path = skWireDown(x, 27, 73);
    shapes.push({ d: skCircle(x, 19, 3.1), fill: wire.led ? 'yellow' : 'white', stroke: 'ink', width: 1.2 });
    shapes.push({ d: path, stroke: 'ink', width: 4.8 });
    shapes.push({ d: path, stroke: wire.base, width: 3.2 });
    if (wire.stripe !== undefined) shapes.push({ d: path, stroke: wire.stripe, width: 3.2, dash: [3, 3.4] });
    shapes.push({ d: skRect(x - 4.6, 78, 9.2, 9.2, 1), fill: 'white', stroke: 'ink', width: 1.2 });
    if (wire.star) shapes.push({ d: skStar(x, 82.9, 3.6), fill: 'ink' });
  });
  return { label, shapes };
}

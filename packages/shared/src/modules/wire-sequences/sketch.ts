import type { ManualSketch, ManualSketchShape } from '../../types/index.js';
import { moduleFrame, skArrow, skCircle, skKey, skRect } from '../../manual/sketch.js';

/** Wire Sequences: wires crossing from numbers 1-3 to letters A-C, panel lights above, up/down buttons below. */
export function wireSequencesSketch(label: string): ManualSketch {
  const rows = [34, 50, 66];
  const shapes: ManualSketchShape[] = [...moduleFrame(), { d: skRect(33, 26, 34, 48, 1.5), fill: 'shade' }];
  for (let i = 0; i < 4; i++) {
    shapes.push({ d: skRect(24 + i * 8.5, 12.5, 6, 4.4, 1), fill: i === 0 ? 'green' : 'shade', stroke: 'ink', width: 0.9 });
  }
  const wire = (from: number, to: number, ink: 'red' | 'blue' | 'black'): ManualSketchShape => ({
    d: `M27,${rows[from]}C46,${rows[from]} 54,${rows[to]} 73,${rows[to]}`,
    stroke: ink,
    width: 3,
  });
  shapes.push(wire(0, 2, 'black'), wire(1, 0, 'red'), wire(2, 1, 'blue'));
  for (const y of rows) {
    shapes.push({ d: skCircle(27, y, 2.5) + skCircle(73, y, 2.5), fill: 'white', stroke: 'ink', width: 1.2 });
  }
  shapes.push(skKey(35, 79.5, 13, 10.5), { d: skArrow(41.5, 84.6, 3, 'up'), fill: 'ink' });
  shapes.push(skKey(52, 79.5, 13, 10.5), { d: skArrow(58.5, 85, 3, 'down'), fill: 'ink' });
  return {
    label,
    shapes,
    texts: [
      ...rows.map((y, i) => ({ text: String(i + 1), x: 17, y: y + 3.4, size: 9.5, anchor: 'middle' as const })),
      ...rows.map((y, i) => ({ text: 'ABC'[i]!, x: 83, y: y + 3.4, size: 9.5, anchor: 'middle' as const })),
    ],
  };
}

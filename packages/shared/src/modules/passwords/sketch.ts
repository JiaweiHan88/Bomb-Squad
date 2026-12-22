import type { ManualSketch, ManualSketchShape } from '../../types/index.js';
import { moduleFrame, skArrow, skKey, skRect } from '../../manual/sketch.js';

/** Passwords: five letters in a display, an up and a down arrow for each, and a SUBMIT button. */
export function passwordsSketch(label: string): ManualSketch {
  const letters = ['D', 'M', 'D', 'T', 'L'];
  const shapes: ManualSketchShape[] = [...moduleFrame(), { d: skRect(11, 36.5, 78, 26, 2), fill: 'ink' }];
  letters.forEach((_, i) => {
    const x = 14 + i * 15;
    shapes.push(skKey(x, 24, 12, 9), { d: skArrow(x + 6, 28.4, 2.6, 'up'), fill: 'ink' });
    shapes.push(skKey(x, 66, 12, 9), { d: skArrow(x + 6, 70.7, 2.6, 'down'), fill: 'ink' });
  });
  shapes.push(skKey(29, 79.5, 42, 11.5));
  return {
    label,
    shapes,
    texts: [
      ...letters.map((text, i) => ({ text, x: 20 + i * 15, y: 55, size: 15, ink: 'paper' as const, anchor: 'middle' as const })),
      { text: 'SUBMIT', x: 50, y: 87.8, size: 6.6, anchor: 'middle' as const },
    ],
  };
}

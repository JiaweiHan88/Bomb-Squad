import type { ManualSketch, ManualSketchShape } from '../../types/index.js';
import { moduleFrame, skCircle, skRect } from '../../manual/sketch.js';

/** The Button: one big round button with a printed word, and the release strip to its right. */
export function buttonSketch(label: string): ManualSketch {
  const shapes: ManualSketchShape[] = [
    ...moduleFrame(),
    { d: skCircle(42, 56, 29), fill: 'shade', stroke: 'ink', width: 1.8 },
    { d: skCircle(42, 56, 23.5), fill: 'blue', stroke: 'ink', width: 1.6 },
    { d: skRect(79.5, 34, 8.5, 46, 1.5), fill: 'shade', stroke: 'ink', width: 1.6 },
  ];
  return { label, shapes, texts: [{ text: 'PRESS', x: 42, y: 59.4, size: 9.5, ink: 'paper', anchor: 'middle' }] };
}

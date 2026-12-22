import type { ManualSketch, ManualSketchShape } from '../../types/index.js';
import { moduleFrame, skArrow, skCircle, skKey, skLine, skRect } from '../../manual/sketch.js';

/** Morse Code: a blinking light, a tuning scale, a frequency readout between two arrows, and TX. */
export function morseCodeSketch(label: string): ManualSketch {
  let ticks = '';
  for (let x = 36; x <= 68; x += 4) ticks += skLine([x, 20.5], [x, 25.5]);
  const shapes: ManualSketchShape[] = [
    ...moduleFrame(),
    { d: skCircle(19, 23, 6), fill: 'yellow', stroke: 'ink', width: 1.6 },
    { d: skRect(32, 18, 40, 10, 1), fill: 'white', stroke: 'ink', width: 1.3 },
    { d: ticks, stroke: 'ink', width: 0.8 },
    { d: skLine([58, 17], [58, 29]), stroke: 'red', width: 1.8 },
    skKey(11, 40, 13, 20),
    { d: skArrow(17, 50, 3.6, 'left'), fill: 'ink' },
    skKey(76, 40, 13, 20),
    { d: skArrow(83, 50, 3.6, 'right'), fill: 'ink' },
    { d: skRect(27, 40, 46, 20, 1.5), fill: 'ink' },
    { d: skRect(33, 68, 34, 18, 2), fill: 'red', stroke: 'ink', width: 1.4 },
  ];
  return {
    label,
    shapes,
    texts: [
      { text: '3.505', x: 50, y: 54.2, size: 11.5, ink: 'paper', anchor: 'middle' },
      { text: 'TX', x: 50, y: 81.2, size: 10.5, ink: 'paper', anchor: 'middle' },
    ],
  };
}

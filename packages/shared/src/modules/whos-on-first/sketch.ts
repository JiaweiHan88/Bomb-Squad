import type { ManualSketch, ManualSketchShape, ManualSketchText } from '../../types/index.js';
import { moduleFrame, skKey, skRect } from '../../manual/sketch.js';

/** Who's on First: a word display over six word buttons (two columns of three), stage lights at the side. */
export function whosOnFirstSketch(label: string): ManualSketch {
  const words = ['YES', 'WHAT?', 'UH HUH', 'YOU', 'SURE', 'UR'];
  const shapes: ManualSketchShape[] = [...moduleFrame(), { d: skRect(13, 13, 57, 16, 2), fill: 'ink' }];
  const texts: ManualSketchText[] = [{ text: 'DISPLAY', x: 41.5, y: 24, size: 7.6, ink: 'paper', anchor: 'middle' }];
  words.forEach((word, i) => {
    const x = 13 + (i % 2) * 29.5;
    const y = 35 + Math.floor(i / 2) * 18.5;
    shapes.push(skKey(x, y, 27.5, 15.5));
    texts.push({ text: word, x: x + 13.75, y: y + 9.9, size: 5.6, anchor: 'middle' });
  });
  for (let i = 0; i < 3; i++) {
    shapes.push({ d: skRect(77.5, 42 + i * 14, 10, 6, 1), fill: i === 2 ? 'green' : 'shade', stroke: 'ink', width: 0.9 });
  }
  return { label, shapes, texts };
}

import type { ManualSketch, ManualSketchShape } from '../../types/index.js';
import { moduleFrame, skKey, skLine, skRect } from '../../manual/sketch.js';

/** Memory: one large display digit, four numbered buttons in a row, and five stage lights. */
export function memorySketch(label: string): ManualSketch {
  const labels = ['3', '1', '2', '4'];
  const shapes: ManualSketchShape[] = [...moduleFrame(), { d: skRect(14, 13, 56, 41, 2), fill: 'ink' }];
  for (let i = 0; i < 5; i++) {
    shapes.push({ d: skRect(78, 28 + i * 8.6, 9.5, 5, 1), fill: i === 4 ? 'green' : 'shade', stroke: 'ink', width: 0.9 });
  }
  labels.forEach((_, i) => shapes.push(skKey(13 + i * 15.2, 60, 13.4, 28)));
  return {
    label,
    shapes,
    texts: [
      { text: '4', x: 42, y: 46, size: 35, ink: 'paper', anchor: 'middle' },
      ...labels.map((text, i) => ({ text, x: 19.7 + i * 15.2, y: 78.6, size: 13, anchor: 'middle' as const })),
    ],
  };
}

/**
 * Position versus label, the distinction the whole module turns on: the same
 * four buttons with the position of each written underneath.
 */
export function memoryPositionsFigure(label: string, positionWord: string, labelWord: string): ManualSketch {
  const labels = ['3', '1', '2', '4'];
  const keyX = (i: number): number => 92 + i * 30;
  const shapes: ManualSketchShape[] = labels.map((_, i) => skKey(keyX(i), 8, 25, 44, 2));
  // Brackets tying each caption to its row.
  shapes.push({ d: skLine([84, 22], [80, 22], [80, 38], [84, 38]), stroke: 'ink', width: 1 });
  shapes.push({ d: skLine([84, 62], [80, 62], [80, 76], [84, 76]), stroke: 'ink', width: 1 });
  for (let i = 0; i < labels.length; i++) {
    shapes.push({ d: skLine([keyX(i) + 12.5, 54], [keyX(i) + 12.5, 60]), stroke: 'ink', width: 1 });
  }
  return {
    label,
    width: 300,
    height: 84,
    shapes,
    texts: [
      ...labels.map((text, i) => ({ text, x: keyX(i) + 12.5, y: 38, size: 22, anchor: 'middle' as const })),
      ...labels.map((_, i) => ({ text: String(i + 1), x: keyX(i) + 12.5, y: 74, size: 13, ink: 'red' as const, anchor: 'middle' as const })),
      { text: labelWord, x: 76, y: 34, size: 11, anchor: 'end' as const },
      { text: positionWord, x: 76, y: 73, size: 11, ink: 'red' as const, anchor: 'end' as const },
    ],
  };
}

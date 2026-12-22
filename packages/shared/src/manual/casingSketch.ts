import type { ManualSketch, ManualSketchShape } from '../types/index.js';
import { skCircle, skLine, skRect } from './sketch.js';

/**
 * The bomb itself, seen from the front: a carry case with a handle, the
 * countdown timer in the first bay and modules in the rest. The picture for
 * the casing appendix — not a module, so it has no module frame.
 */
export function casingSketch(label: string): ManualSketch {
  const shapes: ManualSketchShape[] = [
    // Carry handle.
    { d: 'M30,30V15H70V30', stroke: 'ink', width: 4 },
    { d: skRect(37, 10.5, 26, 8, 2.5), fill: 'ink' },
    // Case body with its corner guards.
    { d: skRect(6, 28, 88, 62, 5), fill: 'yellow', stroke: 'ink', width: 3 },
    { d: skRect(4, 26, 13, 13, 2) + skRect(83, 26, 13, 13, 2) + skRect(4, 79, 13, 13, 2) + skRect(83, 79, 13, 13, 2), fill: 'ink' },
  ];
  // Six bays, three across and two down.
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 3; col++) {
      const x = 15.5 + col * 23.5;
      const y = 34 + row * 26;
      const timer = row === 0 && col === 0;
      shapes.push({ d: skRect(x, y, 21.5, 23, 1.5), fill: timer ? 'ink' : 'white', stroke: 'ink', width: 1.3 });
      if (!timer) shapes.push({ d: skCircle(x + 17.6, y + 3.9, 1.5), fill: 'white', stroke: 'ink', width: 0.9 });
    }
  }
  return {
    label,
    shapes,
    texts: [{ text: '5:00', x: 26.25, y: 48.4, size: 7.4, ink: 'red', anchor: 'middle' }],
  };
}

/** The serial-number sticker, with its last character — always a digit — picked out. */
export function serialFigure(label: string, serial: string): ManualSketch {
  const chars = [...serial];
  const step = 17;
  const x0 = 80 - ((chars.length - 1) * step) / 2;
  const lastX = x0 + (chars.length - 1) * step;
  return {
    label,
    width: 160,
    height: 70,
    shapes: [
      { d: skRect(12, 10, 136, 44, 3), fill: 'white', stroke: 'ink', width: 1.6 },
      { d: skRect(lastX - 8, 20, 16, 27, 2), stroke: 'red', width: 1.8 },
    ],
    texts: chars.map((text, i) => ({ text, x: x0 + i * step, y: 41, size: 20, anchor: 'middle' as const })),
  };
}

/** Battery holders: two cells in one, a single cell in the other — count cells, not holders. */
export function batteriesFigure(label: string): ManualSketch {
  const shapes: ManualSketchShape[] = [];
  const cell = (x: number, y: number): void => {
    shapes.push({ d: skRect(x, y, 44, 14, 3), fill: 'yellow', stroke: 'ink', width: 1.4 });
    shapes.push({ d: skRect(x + 44, y + 4, 3.5, 6, 1), fill: 'ink' });
  };
  shapes.push({ d: skRect(8, 12, 64, 46, 4), fill: 'black', stroke: 'ink', width: 1.6 });
  cell(16, 18);
  cell(16, 38);
  shapes.push({ d: skRect(88, 12, 64, 46, 4), fill: 'black', stroke: 'ink', width: 1.6 });
  cell(96, 18);
  shapes.push({ d: skRect(96, 38, 44, 14, 3), stroke: 'shade', width: 1.2, dash: [3, 3] });
  return { label, width: 160, height: 70, shapes };
}

/** Two indicators side by side: one with its light on, one with it off. */
export function indicatorsFigure(label: string, lit: string, unlit: string): ManualSketch {
  const block = (x: number, on: boolean): ManualSketchShape[] => [
    { d: skRect(x, 10, 68, 30, 3), fill: 'black', stroke: 'ink', width: 1.6 },
    { d: skCircle(x + 14, 25, 7), fill: on ? 'white' : 'ink', stroke: on ? 'yellow' : 'shade', width: on ? 2.4 : 1.2 },
    ...(on
      ? [
          {
            d:
              skLine([x + 14, 13], [x + 14, 15.5]) +
              skLine([x + 14, 34.5], [x + 14, 37]) +
              skLine([x + 2.5, 25], [x + 5, 25]) +
              skLine([x + 23, 25], [x + 25.5, 25]),
            stroke: 'yellow' as const,
            width: 1.4,
          },
        ]
      : []),
  ];
  return {
    label,
    width: 160,
    height: 70,
    shapes: [...block(8, true), ...block(84, false)],
    texts: [
      { text: 'FRK', x: 52, y: 30.5, size: 14, ink: 'paper', anchor: 'middle' },
      { text: 'CAR', x: 128, y: 30.5, size: 14, ink: 'paper', anchor: 'middle' },
      { text: lit, x: 42, y: 58, size: 11, anchor: 'middle' },
      { text: unlit, x: 118, y: 58, size: 11, anchor: 'middle' },
    ],
  };
}

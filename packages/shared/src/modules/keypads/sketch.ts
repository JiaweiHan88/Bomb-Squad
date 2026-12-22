import type { ManualSketch, ManualSketchShape } from '../../types/index.js';
import { moduleFrame, skCircle, skKey, skLine, skRect } from '../../manual/sketch.js';

/** Keypads: four cream keys in a square, each with a small light bar above a strange symbol. */
export function keypadsSketch(label: string): ManualSketch {
  const shapes: ManualSketchShape[] = [...moduleFrame()];
  const glyph = (d: string): ManualSketchShape => ({ d, stroke: 'ink', width: 1.9 });
  const keys: ReadonlyArray<readonly [number, number]> = [
    [17, 27],
    [50, 27],
    [17, 60],
    [50, 60],
  ];
  for (const [x, y] of keys) {
    shapes.push(skKey(x, y, 29, 29, 2));
    shapes.push({ d: skRect(x + 9.5, y + 3.2, 10, 2.2), fill: 'ink' });
  }
  const c = (i: number): readonly [number, number] => [keys[i]![0] + 14.5, keys[i]![1] + 17.5];
  // A trident with a cross-bar.
  const [ax, ay] = c(0);
  shapes.push(
    glyph(
      `M${ax},${ay - 7}V${ay + 8}M${ax - 6},${ay - 7}Q${ax - 6},${ay + 1} ${ax},${ay + 1}Q${ax + 6},${ay + 1} ${ax + 6},${ay - 7}` +
        skLine([ax - 3.5, ay + 5], [ax + 3.5, ay + 5]),
    ),
  );
  // A spiral.
  const [bx, by] = c(1);
  shapes.push(
    glyph(
      `M${bx + 1},${by + 1}a2.4,2.4 0 1 0 -3,-3a5.4,5.4 0 1 1 8,6.5a8,8 0 0 1 -12.5,1`,
    ),
  );
  // A zigzag with a full stop.
  const [nx, ny] = c(2);
  shapes.push(glyph(skLine([nx - 8, ny + 7], [nx - 4, ny - 7], [nx + 2, ny + 7], [nx + 5, ny - 5])));
  shapes.push({ d: skCircle(nx + 8.2, ny + 6.4, 1.2), fill: 'ink' });
  // A ring on a bar with a dot above.
  const [ox, oy] = c(3);
  shapes.push(glyph(skCircle(ox, oy + 2, 5) + skLine([ox - 8.5, oy + 2], [ox + 8.5, oy + 2])));
  shapes.push({ d: skCircle(ox, oy - 6.6, 1.3), fill: 'ink' });
  return { label, shapes };
}

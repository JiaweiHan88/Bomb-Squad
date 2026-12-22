import type { ManualSketchShape } from '../types/index.js';

/**
 * Path builders for manual sketches (ManualSketch). A sketch is plain data —
 * SVG path strings on a 100 × 100 square, y down — so these only save the
 * arithmetic of writing rectangles, circles and wires by hand. They draw
 * nothing themselves: the client's viewer turns the data into ink.
 */

const n = (v: number): string => String(Math.round(v * 100) / 100);

export type SketchPoint = readonly [number, number];

/** Rectangle, optionally with rounded corners of radius `r`. */
export function skRect(x: number, y: number, w: number, h: number, r = 0): string {
  if (r <= 0) return `M${n(x)},${n(y)}h${n(w)}v${n(h)}h${n(-w)}Z`;
  return (
    `M${n(x + r)},${n(y)}h${n(w - 2 * r)}a${n(r)},${n(r)} 0 0 1 ${n(r)},${n(r)}` +
    `v${n(h - 2 * r)}a${n(r)},${n(r)} 0 0 1 ${n(-r)},${n(r)}` +
    `h${n(2 * r - w)}a${n(r)},${n(r)} 0 0 1 ${n(-r)},${n(-r)}` +
    `v${n(2 * r - h)}a${n(r)},${n(r)} 0 0 1 ${n(r)},${n(-r)}Z`
  );
}

export function skCircle(cx: number, cy: number, r: number): string {
  return `M${n(cx - r)},${n(cy)}a${n(r)},${n(r)} 0 1 0 ${n(2 * r)},0a${n(r)},${n(r)} 0 1 0 ${n(-2 * r)},0Z`;
}

/** Open polyline through the points. */
export function skLine(...points: SketchPoint[]): string {
  return points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${n(x)},${n(y)}`).join('');
}

/** Closed polygon through the points. */
export function skPoly(...points: SketchPoint[]): string {
  return `${skLine(...points)}Z`;
}

/** A square standing on its corner, `half` from centre to each corner. */
export function skDiamond(cx: number, cy: number, half: number): string {
  return skPoly([cx, cy - half], [cx + half, cy], [cx, cy + half], [cx - half, cy]);
}

/** A five-pointed star of outer radius `r`. */
export function skStar(cx: number, cy: number, r: number): string {
  const points: SketchPoint[] = [];
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? r : r * 0.42;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    points.push([cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)]);
  }
  return skPoly(...points);
}

/** A triangle pointing `direction`, fitted in a box of half-size `half` about the centre. */
export function skArrow(cx: number, cy: number, half: number, direction: 'up' | 'down' | 'left' | 'right'): string {
  switch (direction) {
    case 'up':
      return skPoly([cx, cy - half], [cx + half, cy + half * 0.8], [cx - half, cy + half * 0.8]);
    case 'down':
      return skPoly([cx, cy + half], [cx + half, cy - half * 0.8], [cx - half, cy - half * 0.8]);
    case 'left':
      return skPoly([cx - half, cy], [cx + half * 0.8, cy - half], [cx + half * 0.8, cy + half]);
    case 'right':
      return skPoly([cx + half, cy], [cx - half * 0.8, cy - half], [cx - half * 0.8, cy + half]);
  }
}

/** A slack wire from (x1, y) to (x2, y): a gentle S along the horizontal. */
export function skWireAcross(x1: number, x2: number, y: number, sag = 2.4): string {
  const third = (x2 - x1) / 3;
  return (
    `M${n(x1)},${n(y)}C${n(x1 + third * 0.6)},${n(y - sag)} ${n(x1 + third)},${n(y + sag)} ${n((x1 + x2) / 2)},${n(y)}` +
    `S${n(x2 - third * 0.6)},${n(y - sag)} ${n(x2)},${n(y)}`
  );
}

/** A slack wire from (x, y1) down to (x, y2). */
export function skWireDown(x: number, y1: number, y2: number, sag = 2.6): string {
  const third = (y2 - y1) / 3;
  return (
    `M${n(x)},${n(y1)}C${n(x - sag)},${n(y1 + third * 0.6)} ${n(x + sag)},${n(y1 + third)} ${n(x)},${n((y1 + y2) / 2)}` +
    `S${n(x - sag)},${n(y2 - third * 0.6)} ${n(x)},${n(y2)}`
  );
}

/**
 * The housing every module shares: a square plate with the status light in
 * its top-right corner. Module sketches start from this and keep clear of the
 * light (centre 84.5, 15.5), so the eleven drawings read as one family.
 */
export function moduleFrame(): ManualSketchShape[] {
  return [
    { d: skRect(3, 3, 94, 94, 7), fill: 'paper', stroke: 'ink', width: 3 },
    { d: skCircle(84.5, 15.5, 4.2), fill: 'paper', stroke: 'ink', width: 1.6 },
  ];
}

/** A raised key or button face: cream with an ink outline. */
export function skKey(x: number, y: number, w: number, h: number, r = 1.5): ManualSketchShape {
  return { d: skRect(x, y, w, h, r), fill: 'white', stroke: 'ink', width: 1.4 };
}

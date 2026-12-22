import type { WireAttributes } from './types.js';

/**
 * Geometry of the Complicated Wires manual Venn diagram — this game's own
 * layout (four rotated ellipses, one per wire attribute), not a copy of the
 * classic manual's drawing. Every one of the 2^4 attribute combinations has a
 * region; `CW_VENN_REGION_POINTS` is where that region's cut code is printed.
 *
 * Coordinates are on a CW_VENN_WIDTH × CW_VENN_HEIGHT frame, y DOWN; the frame
 * itself is the "no attributes" region. Rotation is clockwise degrees about the
 * centre. A test proves each point sits inside exactly its own sets with room
 * for a letter, so the drawing cannot put a code in the wrong region.
 *
 * Layout found by a numeric search that maximised the smallest region's room
 * (every region keeps ≥ 22 units clear around its label point).
 */
export const CW_VENN_WIDTH = 440;
export const CW_VENN_HEIGHT = 360;

export interface CwVennEllipse {
  readonly cx: number;
  readonly cy: number;
  readonly rx: number;
  readonly ry: number;
  readonly rotation: number;
}

export const CW_VENN_ELLIPSES: Readonly<Record<keyof WireAttributes, CwVennEllipse>> = {
  redStripe: { cx: 173.4, cy: 158.7, rx: 197.3, ry: 79.1, rotation: -40.9 },
  blueStripe: { cx: 220, cy: 203.6, rx: 197.3, ry: 79.1, rotation: -40.9 },
  star: { cx: 220, cy: 203.6, rx: 197.3, ry: 79.1, rotation: 40.9 },
  led: { cx: 266.6, cy: 158.7, rx: 197.3, ry: 79.1, rotation: 40.9 },
};

/** Label point of each of the 16 regions (one per attribute combination). */
export const CW_VENN_REGION_POINTS: ReadonlyArray<{ attrs: WireAttributes; x: number; y: number }> = [
  { attrs: { redStripe: false, blueStripe: false, star: false, led: false }, x: 33, y: 147 },
  { attrs: { redStripe: false, blueStripe: false, star: false, led: true }, x: 367, y: 204 },
  { attrs: { redStripe: false, blueStripe: false, star: true, led: false }, x: 275, y: 296 },
  { attrs: { redStripe: false, blueStripe: false, star: true, led: true }, x: 322, y: 252 },
  { attrs: { redStripe: false, blueStripe: true, star: false, led: false }, x: 165, y: 296 },
  { attrs: { redStripe: false, blueStripe: true, star: false, led: true }, x: 322, y: 155 },
  { attrs: { redStripe: false, blueStripe: true, star: true, led: false }, x: 220, y: 263 },
  { attrs: { redStripe: false, blueStripe: true, star: true, led: true }, x: 271, y: 220 },
  { attrs: { redStripe: true, blueStripe: false, star: false, led: false }, x: 73, y: 204 },
  { attrs: { redStripe: true, blueStripe: false, star: false, led: true }, x: 220, y: 71 },
  { attrs: { redStripe: true, blueStripe: false, star: true, led: false }, x: 118, y: 155 },
  { attrs: { redStripe: true, blueStripe: false, star: true, led: true }, x: 165, y: 112 },
  { attrs: { redStripe: true, blueStripe: true, star: false, led: false }, x: 118, y: 252 },
  { attrs: { redStripe: true, blueStripe: true, star: false, led: true }, x: 275, y: 112 },
  { attrs: { redStripe: true, blueStripe: true, star: true, led: false }, x: 169, y: 220 },
  { attrs: { redStripe: true, blueStripe: true, star: true, led: true }, x: 220, y: 160 },
];

/** Is (x, y) strictly inside the ellipse? Exported for tests and tooling. */
export function insideCwVennEllipse(e: CwVennEllipse, x: number, y: number): boolean {
  const t = (e.rotation * Math.PI) / 180;
  const dx = x - e.cx;
  const dy = y - e.cy;
  const u = dx * Math.cos(t) + dy * Math.sin(t);
  const v = -dx * Math.sin(t) + dy * Math.cos(t);
  return (u / e.rx) ** 2 + (v / e.ry) ** 2 < 1;
}

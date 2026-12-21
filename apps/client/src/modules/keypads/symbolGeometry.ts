import { BufferGeometry, ShapeGeometry } from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  KEYPAD_SYMBOL_ART,
  KEYPAD_SYMBOL_STROKE,
  KEYPAD_SYMBOL_VIEWBOX,
  type SymbolId,
} from '@bomb-squad/shared';

/**
 * Keypads symbol → flat three.js geometry, built from the SAME path data the
 * manual draws (KEYPAD_SYMBOL_ART), so the bomb and the manual cannot drift.
 * three's SVGLoader parses the paths; strokes become ribbon geometry
 * (pointsToStroke, honouring width/caps/joins) and fills become shapes.
 *
 * The result is centred on the origin, 1 unit across (the viewBox square),
 * y UP. The y-flip reverses triangle winding, so render with a DoubleSide
 * material. Geometry is built once per symbol and cached for the session.
 */

/** Curve sampling per segment — enough that the rings read as circles up close. */
const CURVE_DIVISIONS = 24;

/** The symbol as a standalone SVG document (the input SVGLoader parses). */
export function symbolSvg(id: SymbolId): string {
  const art = KEYPAD_SYMBOL_ART[id];
  const v = KEYPAD_SYMBOL_VIEWBOX;
  const strokes = art.strokes
    .map(
      (d) =>
        `<path d="${d}" fill="none" stroke="#000" stroke-width="${KEYPAD_SYMBOL_STROKE}" stroke-linecap="round" stroke-linejoin="round"/>`,
    )
    .join('');
  const fills = art.fills.map((d) => `<path d="${d}" fill="#000" stroke="none"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${v} ${v}">${strokes}${fills}</svg>`;
}

/** Build (uncached) the merged geometry for one symbol. */
export function buildSymbolGeometry(id: SymbolId): BufferGeometry {
  const { paths } = new SVGLoader().parse(symbolSvg(id));
  const parts: BufferGeometry[] = [];
  for (const path of paths) {
    const style = path.userData?.style as { fill?: string; stroke?: string } | undefined;
    if (style?.fill !== undefined && style.fill !== 'none') {
      for (const shape of SVGLoader.createShapes(path)) parts.push(new ShapeGeometry(shape, CURVE_DIVISIONS));
    }
    if (style?.stroke !== undefined && style.stroke !== 'none') {
      for (const sub of path.subPaths) {
        const stroke = SVGLoader.pointsToStroke(sub.getPoints(CURVE_DIVISIONS), path.userData!.style);
        if (stroke) parts.push(stroke);
      }
    }
  }
  // mergeGeometries needs every part indexed or none: flatten them all.
  const flat = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  const merged = mergeGeometries(flat);
  for (const g of new Set([...parts, ...flat])) g.dispose();
  if (!merged) throw new Error(`keypads: could not build geometry for symbol "${id}"`);
  // viewBox square (y down) → unit square centred on the origin, y up.
  const half = KEYPAD_SYMBOL_VIEWBOX / 2;
  merged.translate(-half, -half, 0);
  merged.scale(1 / KEYPAD_SYMBOL_VIEWBOX, -1 / KEYPAD_SYMBOL_VIEWBOX, 1);
  merged.computeBoundingBox();
  return merged;
}

const cache = new Map<SymbolId, BufferGeometry>();

/** The cached geometry for `id` (shared by every keycap showing that symbol). */
export function symbolGeometry(id: SymbolId): BufferGeometry {
  let g = cache.get(id);
  if (!g) {
    g = buildSymbolGeometry(id);
    cache.set(id, g);
  }
  return g;
}

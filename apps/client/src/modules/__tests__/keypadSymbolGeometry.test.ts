import { describe, expect, it } from 'vitest';
import { KEYPAD_SYMBOLS } from '@bomb-squad/shared';
import { buildSymbolGeometry, symbolGeometry, symbolSvg } from '../keypads/symbolGeometry.js';

/**
 * The bomb draws each Keypads symbol as flat geometry built from the shared
 * path data (no font). Every symbol must parse and produce visible geometry
 * that fits the keycap's unit square, centred, y up.
 */
describe('keypad symbol geometry', () => {
  it.each(KEYPAD_SYMBOLS)('%s builds non-empty geometry inside the unit square', (id) => {
    const g = buildSymbolGeometry(id);
    expect(g.getAttribute('position').count).toBeGreaterThan(0);
    const box = g.boundingBox!;
    // Strokes are half a line-width wider than the path; still inside ±0.5.
    for (const v of [box.min.x, box.min.y, box.max.x, box.max.y]) {
      expect(Math.abs(v)).toBeLessThanOrEqual(0.5 + 1e-6);
    }
    // Drawn across a good part of the square (not collapsed to a point).
    expect(box.max.x - box.min.x).toBeGreaterThan(0.3);
    expect(box.max.y - box.min.y).toBeGreaterThan(0.3);
    g.dispose();
  });

  it('flips y: a symbol drawn near the TOP of the SVG square sits at +y', () => {
    // down-triangle-dot: flat edge at SVG y 22, point at y 84 — so once flipped
    // the point reaches further DOWN (-y) than the edge reaches up (+y).
    const g = buildSymbolGeometry('down-triangle-dot');
    expect(g.boundingBox!.min.y).toBeLessThan(-0.36);
    expect(g.boundingBox!.max.y).toBeLessThan(0.33);
    g.dispose();
  });

  it('emits strokes unfilled and fills solid in the parsed SVG', () => {
    const svg = symbolSvg('wave-dots');
    expect(svg).toContain('fill="none" stroke="#000"');
    expect(svg).toContain('fill="#000" stroke="none"');
  });

  it('caches one geometry per symbol', () => {
    expect(symbolGeometry('angle-arc')).toBe(symbolGeometry('angle-arc'));
  });
});

import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { getKeypadsManualPages, KEYPAD_COLUMNS, KEYPAD_SYMBOL_ART } from '@bomb-squad/shared';
import type { ManualPage } from '@bomb-squad/shared';
import PageRenderer from '../PageRenderer.js';

/**
 * PageRenderer's symbol-grid branch: the Keypads reference columns render as
 * drawn SVG symbols (no font glyphs), each with its accessible name, in the
 * column order the solver uses.
 */
describe('PageRenderer symbol-grid branch', () => {
  it('draws the Keypads columns as 6 × 7 labelled SVG symbols', () => {
    const { container } = render(<PageRenderer page={getKeypadsManualPages()[0]} />);
    const grid = container.querySelector('[data-testid="symbol-grid"]')!;
    expect(grid).not.toBeNull();
    expect(grid.querySelectorAll('th')).toHaveLength(6);
    const rows = grid.querySelectorAll('tbody tr');
    expect(rows).toHaveLength(7);
    // Column 1 top-to-bottom, read back from the accessible names.
    const col0 = Array.from(rows).map((tr) => tr.querySelector('svg')!.getAttribute('aria-label'));
    expect(col0).toEqual(KEYPAD_COLUMNS[0].map((id) => KEYPAD_SYMBOL_ART[id].label));
    // 6 × 7 symbols in the grid (the page's module sketch is a separate drawing).
    expect(grid.querySelectorAll('svg[role="img"]')).toHaveLength(42);
  });

  it('draws strokes unfilled and fills solid, from the section data', () => {
    const page: ManualPage = {
      chapterId: 'keypads',
      chapterTitle: 'Keypads',
      sections: [
        {
          content: '',
          symbolGrid: {
            headers: ['A'],
            rows: [[{ label: 'dot on a line', strokes: ['M10,50 L90,50'], fills: ['M45,20 L55,20 L55,30 Z'] }]],
            viewBox: 100,
            strokeWidth: 7,
          },
        },
      ],
    };
    const { container } = render(<PageRenderer page={page} />);
    const paths = container.querySelectorAll('svg path');
    expect(paths).toHaveLength(2);
    expect(paths[0].getAttribute('fill')).toBe('none');
    expect(paths[0].getAttribute('stroke-width')).toBe('7');
    expect(paths[1].getAttribute('fill')).not.toBe('none');
    expect(container.querySelector('svg title')?.textContent).toBe('dot on a line');
  });
});

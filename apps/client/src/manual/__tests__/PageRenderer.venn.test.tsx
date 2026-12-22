import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { getComplicatedWiresManualPages, getComplicatedWiresVenn } from '@bomb-squad/shared';
import PageRenderer from '../PageRenderer.js';
import { MANUAL_COLOR_INKS } from '../colorWords.js';
import { vennLabelLines } from '../VennDiagram.js';

/**
 * PageRenderer's Venn branch: the Complicated Wires cut codes render as a drawn
 * diagram (four styled outlines + 16 region letters), not a table, and every
 * region is also listed as text for screen readers.
 */
describe('PageRenderer Venn branch', () => {
  const venn = getComplicatedWiresVenn();

  it('draws four outlines and a letter in each of the 16 regions', () => {
    const { container } = render(<PageRenderer page={getComplicatedWiresManualPages()[0]!} />);
    const figure = container.querySelector('[data-testid="venn"]')!;
    expect(figure).not.toBeNull();
    expect(figure.querySelector('svg[role="img"]')!.getAttribute('aria-label')).toBe(venn.description);
    expect(figure.querySelectorAll('ellipse')).toHaveLength(4);
    const letters = Array.from(figure.querySelectorAll('svg > text')).map((t) => t.textContent);
    expect(letters).toEqual(venn.regions.map((r) => r.text));
    // The truth table is gone: the only table left is the 5-row cut-code legend.
    expect(container.querySelectorAll('table')).toHaveLength(1);
  });

  it('styles each outline by its own line style and colour, and names it', () => {
    const { container } = render(<PageRenderer page={getComplicatedWiresManualPages()[0]!} />);
    const groups = container.querySelectorAll('[data-venn-set]');
    expect(groups).toHaveLength(4);
    const dashes = Array.from(groups).map((g) => g.querySelector('ellipse')!.getAttribute('stroke-dasharray'));
    expect(dashes[0]).toBeNull(); // red stripe: solid
    expect(new Set(dashes).size).toBe(4);
    groups.forEach((g, i) => {
      expect(g.querySelector('ellipse')!.getAttribute('stroke')).toBe(MANUAL_COLOR_INKS[venn.sets[i]!.color]);
      expect(g.querySelector('text')!.textContent).toBe(venn.sets[i]!.label);
    });
  });

  it('lists every region as text for screen readers', () => {
    const { container } = render(<PageRenderer page={getComplicatedWiresManualPages()[0]!} />);
    const items = Array.from(container.querySelectorAll('[data-testid="venn"] ul.sr-only li')).map(
      (li) => li.textContent,
    );
    expect(items).toEqual(venn.regions.map((r) => r.alt));
    expect(items).toContain('Red stripe + Star: C');
  });
});

describe('vennLabelLines', () => {
  it('keeps short and space-free names on one line', () => {
    expect(vennLabelLines('Red stripe')).toEqual(['Red stripe']);
    expect(vennLabelLines('Blue stripe')).toEqual(['Blue stripe']);
    expect(vennLabelLines('红条纹')).toEqual(['红条纹']);
    expect(vennLabelLines('LED')).toEqual(['LED']);
  });

  it('splits a long name at the space nearest its middle', () => {
    expect(vennLabelLines('Красная полоса')).toEqual(['Красная', 'полоса']);
    expect(vennLabelLines('Синяя полоса')).toEqual(['Синяя', 'полоса']);
  });
});

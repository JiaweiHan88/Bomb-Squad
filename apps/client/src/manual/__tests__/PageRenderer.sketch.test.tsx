import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ManualPage, ManualSketch } from '@bomb-squad/shared';
import {
  CHAPTER_IDS,
  getMorseCodeManualPages,
  getWhosOnFirstManualPages,
  DISPLAY_POSITIONS,
  POSITION_NAMES,
} from '@bomb-squad/shared';
import PageRenderer from '../PageRenderer.js';
import { buildChapters } from '../chapters.js';
import { buildRoundManualChapters } from '../roundManual.js';

/**
 * The picture side of the manual: the module sketch beside a chapter's opening
 * text, bullet points, the Who's on First button diagrams, Morse code drawn as
 * dots and dashes, and sections laid side by side. PageRenderer stays a generic
 * renderer — every assertion here is about data in → marks out.
 */

const SKETCH: ManualSketch = {
  label: 'Sketch of a test module',
  shapes: [
    { d: 'M3,3h94v94h-94Z', fill: 'paper', stroke: 'ink', width: 3 },
    { d: 'M10,50L90,50', stroke: 'red', width: 3, dash: [3, 3] },
  ],
  texts: [{ text: 'TX', x: 50, y: 80, size: 10, ink: 'paper', anchor: 'middle' }],
};

const page = (overrides: Partial<ManualPage>): ManualPage => ({
  chapterId: 'test',
  chapterTitle: 'Test',
  sections: [{ content: 'Intro.' }],
  ...overrides,
});

describe('module sketch', () => {
  it('draws the page sketch once, beside the first section, with its accessible name', () => {
    const { container } = render(
      <PageRenderer page={page({ sketch: SKETCH, sections: [{ content: 'Intro.' }, { heading: 'Rules', content: 'More.' }] })} />,
    );
    const sketches = container.querySelectorAll('[data-testid="manual-sketch"]');
    expect(sketches).toHaveLength(1);
    const svg = sketches[0]!;
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-label')).toBe('Sketch of a test module');
    // It sits in the first section, not after the rules.
    expect(container.querySelector('section')!.contains(svg)).toBe(true);
    expect(svg.querySelectorAll('path')).toHaveLength(2);
    expect(svg.querySelector('path[stroke-dasharray]')!.getAttribute('stroke-dasharray')).toBe('3 3');
    expect(svg.querySelector('text')!.textContent).toBe('TX');
  });

  it('renders no sketch for a page without one', () => {
    const { container } = render(<PageRenderer page={page({})} />);
    expect(container.querySelector('[data-testid="manual-sketch"]')).toBeNull();
  });

  it('every chapter of a real round carries a sketch for the chapter list', () => {
    const chapters = buildRoundManualChapters('en');
    expect(chapters.length).toBeGreaterThanOrEqual(CHAPTER_IDS.length);
    for (const chapter of chapters) {
      expect(chapter.sketch, chapter.chapterId).toBeDefined();
      expect(chapter.sketch!.shapes.length, chapter.chapterId).toBeGreaterThan(1);
    }
  });

  it('a chapter takes the first sketch any of its pages carries', () => {
    const chapters = buildChapters([
      page({ chapterId: 'a' }),
      page({ chapterId: 'a', sketch: SKETCH }),
      page({ chapterId: 'b' }),
    ]);
    expect(chapters[0]!.sketch).toBe(SKETCH);
    expect(chapters[1]!.sketch).toBeUndefined();
  });
});

describe('bullets and side-by-side sections', () => {
  it('lists bullet points under the section text, tinting colour words', () => {
    const { container } = render(
      <PageRenderer page={page({ sections: [{ content: 'Intro.', bullets: ['Cut the red wire.', 'Then stop.'] }] })} />,
    );
    const items = container.querySelectorAll('li');
    expect([...items].map((li) => li.textContent)).toEqual(['Cut the red wire.', 'Then stop.']);
    expect((items[0]!.querySelector('span.font-semibold') as HTMLElement).textContent).toBe('red');
  });

  it('renders column sections inside their parent, in order', () => {
    const { container } = render(
      <PageRenderer
        page={page({
          sections: [
            {
              content: '',
              columns: [
                { heading: 'Left', content: 'l' },
                { heading: 'Right', content: 'r' },
              ],
            },
          ],
        })}
      />,
    );
    expect([...container.querySelectorAll('h2')].map((h) => h.textContent)).toEqual(['Left', 'Right']);
    // Nested: both column sections live inside the one top-level section.
    expect(container.querySelectorAll('section section')).toHaveLength(2);
  });
});

describe("Who's on First button diagrams", () => {
  it('draws one diagram per display word, named with the position to read', () => {
    const { container } = render(<PageRenderer page={getWhosOnFirstManualPages()[0]!} />);
    const grid = container.querySelector('[data-testid="position-grid"]')!;
    const diagrams = grid.querySelectorAll('svg[role="img"]');
    expect(diagrams).toHaveLength(Object.keys(DISPLAY_POSITIONS).length);
    const names = [...diagrams].map((svg) => svg.getAttribute('aria-label'));
    expect(names).toContain(`YES: ${POSITION_NAMES[DISPLAY_POSITIONS.YES!]}`);
    expect(names).toContain(`(blank): ${POSITION_NAMES[DISPLAY_POSITIONS['']!]}`);
  });
});

describe('Morse code cells', () => {
  it('draws the chart codes as dots and dashes and keeps the text for screen readers', () => {
    const { container } = render(<PageRenderer page={getMorseCodeManualPages()[0]!} />);
    const codes = container.querySelectorAll('[data-testid="morse-code"]');
    expect(codes).toHaveLength(36); // A–Z and 0–9
    // "A" is dot dash: two marks, the dash wider than the dot.
    const a = codes[0]!;
    expect(a.querySelector('.sr-only')!.textContent).toBe('.-');
    const [dot, dash] = [...a.querySelectorAll('rect')].map((r) => Number(r.getAttribute('width')));
    expect(dash).toBeGreaterThan(dot!);
  });

  it('leaves ordinary tables alone', () => {
    const { container } = render(
      <PageRenderer page={page({ sections: [{ content: '', table: { headers: ['A', 'B'], rows: [['-', '.']] } }] })} />,
    );
    expect(container.querySelector('[data-testid="morse-code"]')).toBeNull();
  });
});

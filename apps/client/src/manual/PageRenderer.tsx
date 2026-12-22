import type { ReactNode } from 'react';
import type { ManualMaze, ManualPage, ManualSection, ManualTable } from '@bomb-squad/shared';
import { splitColorWords, MANUAL_COLOR_INKS } from './colorWords.js';
import { MazeDiagram } from './MazeDiagram.js';
import { SymbolGridView } from './SymbolGrid.js';
import { VennDiagram } from './VennDiagram.js';
import { PortChart } from './PortChart.js';
import { SketchView } from './Sketch.js';
import { PositionGridView } from './PositionGrid.js';

/**
 * Generic structured-data renderer: one ManualPage → paper-styled React (AC4).
 * Rendering only — zero knowledge of any specific module. All literal values
 * are mockup-derived on-cream inks (`4. Expert Manual.html`); the page surface
 * itself (cream bg / manual ink / serif) is owned by the sheet in ManualViewer.
 */

function EmphasizedText({ text }: { text: string }) {
  const runs = splitColorWords(text);
  return (
    <>
      {runs.map((run, i) =>
        run.colorWord === undefined ? (
          <span key={i}>{run.text}</span>
        ) : (
          <span key={i} className="font-semibold" style={{ color: MANUAL_COLOR_INKS[run.colorWord] }}>
            {run.text}
          </span>
        ),
      )}
    </>
  );
}

/**
 * A Morse code cell drawn as dots and dashes. The '.'/'-' text stays in the
 * DOM (visually hidden) for screen readers, search and copy.
 */
function MorseCode({ code }: { code: string }) {
  const marks = [...code];
  const dot = 6;
  const dash = 17;
  const gap = 4.5;
  let x = 0;
  const drawn = marks.map((mark, i) => {
    const w = mark === '-' ? dash : dot;
    const rect = <rect key={i} x={x} y={0} width={w} height={dot} rx={mark === '-' ? 1.5 : dot / 2} fill="#211A12" />;
    x += w + gap;
    return rect;
  });
  const width = Math.max(x - gap, 0);
  return (
    <span className="inline-flex items-center" data-testid="morse-code">
      <svg width={width} height={dot} viewBox={`0 0 ${width} ${dot}`} aria-hidden className="block">
        {drawn}
      </svg>
      <span className="sr-only">{code}</span>
    </span>
  );
}

const isMorse = (cell: string): boolean => /^[.-]+$/.test(cell);

function TableView({ table }: { table: ManualTable }) {
  const hasHeaders = table.headers.some((h) => h.trim() !== '');
  // Presentation metadata (Story TD-9), both default-on so metadata-free tables
  // render exactly as before: the last column right-aligns as the answer column
  // unless opted out, and colour words are tinted unless opted out.
  const rightAlignLast = table.rightAlignLastColumn !== false;
  const emphasize = table.emphasizeColorWords !== false;
  // Even-grid layout (Story TD-9): full width, equal fixed columns, centred
  // headers + cells — the matrix/truth-table look. Overrides the answer-column
  // right-align. Default is the normal auto-width layout.
  const evenColumns = table.evenColumns === true;
  return (
    <table
      className={`w-full border-collapse font-manual text-[15px] ${evenColumns ? 'table-fixed' : ''}`}
    >
      {hasHeaders && (
        <thead>
          <tr>
            {table.headers.map((header, i) => (
              <th
                key={i}
                className={`border-b-2 px-1 pb-1.5 font-mono text-[11px] font-bold uppercase tracking-[0.1em] ${
                  // Even grid → centre every header over its equal column.
                  // Otherwise mirror the body <td> horizontal rhythm (px-1 +
                  // pr-3.5, or a right-aligned last column) so the header aligns
                  // with its column instead of hanging left.
                  evenColumns
                    ? 'text-center'
                    : rightAlignLast && i === table.headers.length - 1
                      ? 'text-right'
                      : 'pr-3.5 text-left'
                }`}
                style={{ borderColor: '#211A12', color: '#8A7A5E' }}
              >
                {emphasize ? <EmphasizedText text={header} /> : header}
              </th>
            ))}
          </tr>
        </thead>
      )}
      <tbody>
        {table.rows.map((row, r) => (
          <tr key={r}>
            {row.map((cell, c) => (
              <td
                key={c}
                className={`border-b px-1 py-1.5 align-top leading-snug ${
                  evenColumns
                    ? 'text-center'
                    : rightAlignLast && c === row.length - 1
                      ? 'whitespace-nowrap text-right font-semibold'
                      : 'pr-3.5'
                }`}
                style={{ borderColor: '#D8CBAC', color: '#2A2118' }}
              >
                {table.morseColumns?.includes(c) === true && isMorse(cell) ? (
                  <MorseCode code={cell} />
                ) : emphasize ? (
                  <EmphasizedText text={cell} />
                ) : (
                  cell
                )}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** A fixed 3-column grid of maze diagrams (the 9 mazes render as a 3×3 block). */
function MazeGridView({ mazes }: { mazes: ManualMaze[] }) {
  return (
    <div className="grid w-fit grid-cols-3 gap-4">
      {mazes.map((maze, i) => (
        <MazeDiagram key={i} maze={maze} />
      ))}
    </div>
  );
}

function SectionView({ section, aside }: { section: ManualSection; aside?: ReactNode }) {
  const text = (
    <>
      {section.heading !== undefined && (
        <h2 className="mb-2 font-manual text-[20px] font-bold">{section.heading}</h2>
      )}
      {section.content !== '' && (
        <p className="mb-3 max-w-[66ch] font-manual text-[17px] leading-[1.55]" style={{ color: '#2A2118' }}>
          <EmphasizedText text={section.content} />
        </p>
      )}
      {section.bullets !== undefined && (
        <ul
          className="mb-3 max-w-[66ch] list-disc space-y-1 pl-5 font-manual text-[17px] leading-[1.45] marker:text-[#8A7A5E]"
          style={{ color: '#2A2118' }}
        >
          {section.bullets.map((bullet, i) => (
            <li key={i}>
              <EmphasizedText text={bullet} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
  // A small drawing set beside its section's text (the casing appendix).
  const besideFigure =
    section.figure !== undefined && section.figurePlacement === 'beside' ? (
      <figure className="mb-3 hidden flex-none @[560px]:block">
        <SketchView sketch={section.figure} size={92} />
      </figure>
    ) : undefined;
  const side = aside ?? besideFigure;
  return (
    <section className="mb-5">
      {side === undefined ? (
        text
      ) : (
        // Text with a picture beside it — the text keeps its reading measure,
        // the picture takes the free margin. In a narrow pane (the spectator
        // lounge) the picture is dropped rather than squeezing the text.
        <div className="flex items-start justify-between gap-8">
          <div className="min-w-0 flex-1">{text}</div>
          {side}
        </div>
      )}
      {section.figure !== undefined && besideFigure === undefined && (
        <figure className="mb-3 flex justify-center">
          <SketchView sketch={section.figure} size={150} className="h-auto max-w-full" />
        </figure>
      )}
      {section.positionGrid !== undefined && <PositionGridView grid={section.positionGrid} />}
      {section.table !== undefined && <TableView table={section.table} />}
      {section.maze !== undefined && (
        <div className="mb-3">
          <MazeDiagram maze={section.maze} />
        </div>
      )}
      {section.mazes !== undefined && <MazeGridView mazes={section.mazes} />}
      {section.symbolGrid !== undefined && <SymbolGridView grid={section.symbolGrid} />}
      {section.venn !== undefined && <VennDiagram venn={section.venn} />}
      {section.ports !== undefined && <PortChart chart={section.ports} />}
      {section.columns !== undefined && (
        <div className="flex flex-col items-stretch @[640px]:flex-row @[640px]:items-start @[640px]:gap-10">
          {section.columns.map((column, i) => (
            <div key={i} className="min-w-0" style={{ flex: `${section.columnWeights?.[i] ?? 1} 1 0%` }}>
              <SectionView section={column} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default function PageRenderer({ page }: { page: ManualPage }) {
  // The page's sketch sits beside its first section: "this is the thing you
  // are being told about" before any rule is read.
  const sketch =
    page.sketch === undefined ? undefined : (
      <figure
        className="mb-3 hidden flex-none rounded-sm p-1 @[560px]:block"
        style={{ backgroundColor: 'rgba(33,26,18,0.04)' }}
      >
        <SketchView sketch={page.sketch} size={148} />
      </figure>
    );
  return (
    // A size container: the layout answers to the width of the sheet it is on
    // (the Expert's desk or a spectator's card), not to the browser window.
    <div className="@container">
      {page.sections.map((section, i) => (
        <SectionView key={i} section={section} aside={i === 0 ? sketch : undefined} />
      ))}
    </div>
  );
}

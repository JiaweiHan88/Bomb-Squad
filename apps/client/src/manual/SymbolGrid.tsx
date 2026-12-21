import type { ManualSymbol, ManualSymbolGrid } from '@bomb-squad/shared';

/**
 * Renders a ManualSymbolGrid — the Keypads reference columns — as a table of
 * inline SVG drawings. Rendering only, no game logic: every path comes from the
 * module's structured data (the same path data the bomb draws), so the manual
 * and the bomb cannot diverge. Each symbol carries its accessible name (role
 * img + <title>) but the name is NOT printed: describing the shapes is the
 * module's challenge. On-cream mockup inks match the paper manual palette.
 */

const INK = '#2A2118'; // manual body ink
const SYMBOL_PX = 40;

export function SymbolDrawing({
  symbol,
  viewBox,
  strokeWidth,
  size = SYMBOL_PX,
}: {
  symbol: ManualSymbol;
  viewBox: number;
  strokeWidth: number;
  size?: number;
}) {
  return (
    <svg width={size} height={size} viewBox={`0 0 ${viewBox} ${viewBox}`} role="img" aria-label={symbol.label}>
      <title>{symbol.label}</title>
      {symbol.strokes.map((d, i) => (
        <path
          key={`s${i}`}
          d={d}
          fill="none"
          stroke={INK}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      {symbol.fills.map((d, i) => (
        <path key={`f${i}`} d={d} fill={INK} />
      ))}
    </svg>
  );
}

export function SymbolGridView({ grid }: { grid: ManualSymbolGrid }) {
  return (
    <table className="table-fixed border-collapse font-manual" data-testid="symbol-grid">
      <thead>
        <tr>
          {grid.headers.map((header, i) => (
            <th
              key={i}
              className="border-b-2 px-2 pb-1.5 text-center font-mono text-[11px] font-bold uppercase tracking-[0.1em]"
              style={{ borderColor: '#211A12', color: '#8A7A5E' }}
            >
              {header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {grid.rows.map((row, r) => (
          <tr key={r}>
            {row.map((symbol, c) => (
              <td key={c} className="border-b px-2 py-1.5 text-center" style={{ borderColor: '#D8CBAC' }}>
                <span className="inline-block align-middle">
                  <SymbolDrawing symbol={symbol} viewBox={grid.viewBox} strokeWidth={grid.strokeWidth} />
                </span>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

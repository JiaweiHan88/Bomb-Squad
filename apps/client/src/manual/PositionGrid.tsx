import type { ManualPositionGrid } from '@bomb-squad/shared';

/**
 * Renders a ManualPositionGrid (Who's on First, step 1): one small card per
 * display word, showing the button layout with the button to read marked.
 * The Expert finds the word, glances at the picture, and says the position —
 * which is also printed under the picture, so the picture never stands alone.
 * Rendering only. On-cream inks match the paper manual palette.
 */

const INK = '#211A12';
const RULE = '#B9AA86';

function Eye({ cx, cy }: { cx: number; cy: number }) {
  return (
    <g>
      <path
        d={`M${cx - 7},${cy}Q${cx},${cy - 6.5} ${cx + 7},${cy}Q${cx},${cy + 6.5} ${cx - 7},${cy}Z`}
        fill="#FBF7EA"
        stroke={INK}
        strokeWidth={1.3}
      />
      <circle cx={cx} cy={cy} r={2.4} fill={INK} />
    </g>
  );
}

export function PositionGridView({ grid }: { grid: ManualPositionGrid }) {
  const cellW = 30;
  const cellH = 17;
  const width = grid.columns * cellW;
  const height = grid.rows * cellH;
  return (
    <ul
      className="mb-3 grid list-none grid-cols-4 gap-x-3 gap-y-3.5 p-0 @[560px]:grid-cols-5 @[760px]:grid-cols-7"
      data-testid="position-grid"
    >
      {grid.entries.map((entry) => {
        const markCol = entry.cell % grid.columns;
        const markRow = Math.floor(entry.cell / grid.columns);
        return (
          <li key={entry.label} className="flex flex-col items-stretch">
            {/* The display word, white on black like the module's own display. */}
            <div
              className="truncate px-1 py-0.5 text-center font-mono text-[12px] font-bold leading-tight"
              style={{ backgroundColor: INK, color: '#F2E8D0' }}
            >
              {entry.label}
            </div>
            <svg
              viewBox={`-1 -1 ${width + 2} ${height + 2}`}
              role="img"
              aria-label={`${entry.label}: ${entry.caption}`}
              className="block w-full"
            >
              <rect x={0} y={0} width={width} height={height} fill="none" stroke={INK} strokeWidth={1.4} />
              {Array.from({ length: grid.columns - 1 }, (_, c) => (
                <line key={`c${c}`} x1={(c + 1) * cellW} y1={0} x2={(c + 1) * cellW} y2={height} stroke={RULE} strokeWidth={1} />
              ))}
              {Array.from({ length: grid.rows - 1 }, (_, r) => (
                <line key={`r${r}`} x1={0} y1={(r + 1) * cellH} x2={width} y2={(r + 1) * cellH} stroke={RULE} strokeWidth={1} />
              ))}
              <rect x={markCol * cellW} y={markRow * cellH} width={cellW} height={cellH} fill="#E2D3AE" stroke={INK} strokeWidth={1.4} />
              <Eye cx={markCol * cellW + cellW / 2} cy={markRow * cellH + cellH / 2} />
            </svg>
            <div className="mt-0.5 text-center font-manual text-[12.5px] leading-tight" style={{ color: '#5A4F3E' }}>
              {entry.caption}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

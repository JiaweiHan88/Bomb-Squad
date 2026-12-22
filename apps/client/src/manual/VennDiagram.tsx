import type { ManualVenn, ManualVennSet } from '@bomb-squad/shared';
import { MANUAL_COLOR_INKS } from './colorWords.js';

/**
 * Renders a ManualVenn (the Complicated Wires attribute diagram) as inline
 * SVG. Rendering only, no game logic: outlines, region letters and names all
 * come from the module's structured data. Outlines differ by line style and
 * printed name as well as colour; every region is also listed as text for
 * screen readers (visually hidden), so the figure never depends on sight or
 * colour alone. On-cream inks match the paper manual palette.
 */

const INK = '#2A2118'; // manual body ink
const LINE = 3;
/** Horizontal room either side of the frame for the set names. */
const SIDE = 110;
const TOP_BOTTOM = 16;

/** Dash patterns sized to the 3-unit line; ~0 dashes + round caps draw dots. */
const DASH: Readonly<Record<ManualVennSet['line'], string | undefined>> = {
  solid: undefined,
  dashed: '14 8',
  dotted: '0.1 8',
  'dash-dot': '14 7 0.1 7',
};

/** Longest set name (in characters) printed on one line beside the frame. */
const LABEL_LINE_CHARS = 11;

/**
 * A set name too long for the side margin (Russian "Красная полоса") is split
 * at the space nearest its middle and printed on two lines; short names stay on
 * one. Names without a space (Chinese) are never split.
 */
export function vennLabelLines(label: string): string[] {
  if (label.length <= LABEL_LINE_CHARS || !label.includes(' ')) return [label];
  const mid = label.length / 2;
  let cut = -1;
  for (let i = 0; i < label.length; i++) {
    if (label[i] === ' ' && (cut < 0 || Math.abs(i - mid) < Math.abs(cut - mid))) cut = i;
  }
  return [label.slice(0, cut), label.slice(cut + 1)];
}

export function VennDiagram({ venn }: { venn: ManualVenn }) {
  const { width, height } = venn;
  return (
    <figure className="mb-3" data-testid="venn">
      <svg
        viewBox={`${-SIDE} ${-TOP_BOTTOM} ${width + 2 * SIDE} ${height + 2 * TOP_BOTTOM}`}
        className="w-full max-w-[640px]"
        role="img"
        aria-label={venn.description}
      >
        <title>{venn.description}</title>
        <rect x={0} y={0} width={width} height={height} fill="none" stroke={INK} strokeWidth={1.5} />
        {venn.sets.map((set, i) => {
          const ink = MANUAL_COLOR_INKS[set.color] ?? INK;
          return (
            <g key={i} data-venn-set={i}>
              <ellipse
                cx={set.cx}
                cy={set.cy}
                rx={set.rx}
                ry={set.ry}
                transform={`rotate(${set.rotation} ${set.cx} ${set.cy})`}
                fill="none"
                stroke={ink}
                strokeWidth={LINE}
                strokeDasharray={DASH[set.line]}
                strokeLinecap="round"
              />
              <line
                x1={set.leaderX}
                y1={set.leaderY}
                x2={set.labelX}
                y2={set.labelY}
                stroke={ink}
                strokeWidth={1.25}
              />
              <text
                x={set.labelX + (set.labelAnchor === 'end' ? -4 : 4)}
                y={set.labelY}
                textAnchor={set.labelAnchor}
                dominantBaseline="central"
                fontFamily="var(--font-manual, Georgia, serif)"
                fontSize={15}
                fontWeight={700}
                fill={ink}
              >
                {vennLabelLines(set.label).map((line, k, lines) => (
                  <tspan
                    key={k}
                    x={set.labelX + (set.labelAnchor === 'end' ? -4 : 4)}
                    // Lines are centred on the leader's end point.
                    dy={k === 0 ? `${-0.55 * (lines.length - 1)}em` : '1.1em'}
                  >
                    {line}
                  </tspan>
                ))}
              </text>
            </g>
          );
        })}
        {venn.regions.map((region, i) => (
          <text
            key={i}
            x={region.x}
            y={region.y}
            textAnchor="middle"
            dominantBaseline="central"
            fontFamily="var(--font-manual, Georgia, serif)"
            fontSize={24}
            fontWeight={700}
            fill={INK}
            aria-hidden="true"
          >
            {region.text}
          </text>
        ))}
      </svg>
      <ul className="sr-only">
        {venn.regions.map((region, i) => (
          <li key={i}>{region.alt}</li>
        ))}
      </ul>
    </figure>
  );
}

import type { ManualSketch, ManualSketchInk } from '@bomb-squad/shared';

/**
 * Draws a ManualSketch — the line drawing of a module the Defuser describes —
 * as inline SVG. Rendering only: every path and label comes from the module's
 * structured data. The same drawing is used at three sizes (beside a chapter's
 * opening text, as a labelled figure, and as a thumbnail in the chapter list),
 * so strokes scale with the drawing rather than staying hairline.
 */

/** On-cream inks. Greens and yellows are deeper than the bomb's so they hold on paper. */
const SKETCH_INKS: Readonly<Record<ManualSketchInk, string>> = {
  ink: '#211A12',
  paper: '#F2E8D0',
  shade: '#D2C4A2',
  red: '#C2331F',
  blue: '#2A66C8',
  yellow: '#D9A91C',
  green: '#3C9A55',
  white: '#FBF7EA',
  black: '#2B2622',
};

const DEFAULT_SIZE = 100;
const DEFAULT_STROKE = 1.6;

export function SketchView({
  sketch,
  size,
  className,
  decorative = false,
}: {
  sketch: ManualSketch;
  /** Rendered height in CSS pixels; the width follows the drawing's proportions. */
  size: number;
  className?: string;
  /** A thumbnail beside its own printed title needs no second accessible name. */
  decorative?: boolean;
}) {
  const width = sketch.width ?? DEFAULT_SIZE;
  const height = sketch.height ?? DEFAULT_SIZE;
  return (
    <svg
      className={className}
      width={(size * width) / height}
      height={size}
      viewBox={`0 0 ${width} ${height}`}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : sketch.label}
      aria-hidden={decorative || undefined}
      data-testid="manual-sketch"
    >
      {!decorative && <title>{sketch.label}</title>}
      {sketch.shapes.map((shape, i) => (
        <path
          key={i}
          d={shape.d}
          fill={shape.fill === undefined ? 'none' : SKETCH_INKS[shape.fill]}
          stroke={shape.stroke === undefined ? 'none' : SKETCH_INKS[shape.stroke]}
          strokeWidth={shape.stroke === undefined ? undefined : (shape.width ?? DEFAULT_STROKE)}
          strokeDasharray={shape.dash?.join(' ')}
          strokeLinecap={shape.dash === undefined ? 'round' : 'butt'}
          strokeLinejoin="round"
        />
      ))}
      {sketch.texts?.map((text, i) => (
        <text
          key={`t${i}`}
          x={text.x}
          y={text.y}
          fontSize={text.size}
          textAnchor={text.anchor ?? 'start'}
          fill={SKETCH_INKS[text.ink ?? 'ink']}
          className="font-mono font-bold"
        >
          {text.text}
        </text>
      ))}
    </svg>
  );
}

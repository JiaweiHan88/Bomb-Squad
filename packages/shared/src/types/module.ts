import type { BombContext, PortType } from './bomb.js';
import type { Reducer } from './reducer.js';

/**
 * Supported manual languages. `'en'` is the authoritative source (all on-bomb
 * literal tokens live in English); `'zh'` (Simplified Chinese) and `'ru'`
 * (Russian) translate the PROSE only — table row values (words, symbols, labels
 * the Defuser reads off the bomb) stay identical across locales so
 * Defuser↔Expert communication holds.
 */
export const LOCALES = ['en', 'zh', 'ru'] as const;
export type Locale = (typeof LOCALES)[number];

export interface ManualTable {
  headers: string[];
  rows: string[][];
  /**
   * Presentation (additive, Story TD-9): right-align the LAST column — header
   * and cells — as the module's "action/answer" column. Default (undefined) is
   * `true`: load-bearing for wires/the-button/passwords, whose final column IS
   * the answer, so existing tables render exactly as before. Set `false` for
   * symmetric reference grids (Keypads, Who's on First) so the last real column
   * stays left-aligned under its header — instead of faking a trailing empty
   * spacer column to absorb the right-align rule.
   */
  rightAlignLastColumn?: boolean;
  /**
   * Presentation (additive, Story TD-9): opt this table out of colour-word
   * emphasis (the `MANUAL_COLOR_INKS` tint the viewer applies to RED/BLUE/…).
   * Default (undefined) is `true` — tables keep the tint. Set `false` where
   * colour must NOT be a cue: the Who's on First spelling-discrimination cluster
   * (RED vs READ/REED/LEED — colourblind floor), where tinting only `RED` is a
   * false signal. Opts out this table's tint only; other tables keep theirs.
   */
  emphasizeColorWords?: boolean;
  /**
   * Presentation (additive, Story TD-9): render as an EVEN GRID — full width
   * with equal (fixed-layout) columns and centre-aligned headers + cells.
   * Default (undefined) is `false` — the normal auto-width layout where an
   * answer column right-aligns to the sheet edge. Set `true` for matrix/truth
   * tables (single-glyph ✓/— cells under wide headers, e.g. Complicated Wires)
   * so the columns fill the width in an even lattice instead of the auto layout
   * bunching them all against the left. Overrides `rightAlignLastColumn`.
   */
  evenColumns?: boolean;
  /**
   * Presentation (additive): the 0-based columns whose cells are Morse code
   * written as '.' and '-' characters. The viewer DRAWS those cells as dots and
   * dashes (hard to tell apart as punctuation in a serif face); the data stays
   * plain text, so search, tests and screen readers still read the code.
   */
  morseColumns?: readonly number[];
}

/** A grid cell coordinate (x = column, y = row; origin top-left). */
export interface Cell {
  readonly x: number;
  readonly y: number;
}

/**
 * A structured maze for the manual — the first non-table structured manual
 * content (Story 6.4). A maze cannot be a text table, so `ManualSection.maze`
 * carries the data (size + walls + markers) and the shared PageRenderer draws
 * it (modules author data, never markup). `walls` uses the same canonical
 * blocked-edge encoding (`"x1,y1|x2,y2"` keys) as the module's MAZE_LAYOUTS, so
 * the manual the Expert reads and the logic that judges a move cannot diverge.
 */
export interface ManualMaze {
  /** Grid dimension (6 → a 6×6 lattice). */
  size: number;
  /** The circular markers that identify this maze. */
  markers: readonly Cell[];
  /** Canonical blocked-edge keys between adjacent cells. */
  walls: readonly string[];
}

/**
 * A drawn symbol for the manual (Keypads): plain SVG path data on a
 * `viewBox` × `viewBox` square, y down. `strokes` are lines of `strokeWidth`
 * with round caps/joins; `fills` are solid shapes. `label` is the accessible
 * name (screen readers, tooltips) — not printed on the page.
 */
export interface ManualSymbol {
  label: string;
  strokes: readonly string[];
  fills: readonly string[];
}

/**
 * A table whose cells are drawn symbols (Story 6.1 + classic-alignment pass):
 * the Keypads reference columns. Modules author data, never markup — the
 * shared PageRenderer draws each symbol as an inline SVG.
 */
export interface ManualSymbolGrid {
  headers: string[];
  /** `rows[r][c]` — the symbol at row r of column c. */
  rows: ManualSymbol[][];
  viewBox: number;
  strokeWidth: number;
}

/**
 * One set of a manual Venn diagram (Complicated Wires): an ellipse outline on
 * the diagram's coordinate space (y down) plus its printed name. Sets are told
 * apart by line style AND name as well as colour, so the diagram never relies
 * on colour alone.
 */
export interface ManualVennSet {
  label: string;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  /** Clockwise rotation in degrees about (cx, cy). */
  rotation: number;
  line: 'solid' | 'dashed' | 'dotted' | 'dash-dot';
  /** Ink colour word — a key of the manual's colour-word inks (red, blue, black, yellow). */
  color: 'red' | 'blue' | 'black' | 'yellow';
  /** Where the name is printed (outside the frame) … */
  labelX: number;
  labelY: number;
  labelAnchor: 'start' | 'end';
  /** … and the point on the outline its leader line starts from. */
  leaderX: number;
  leaderY: number;
}

/** One region of a manual Venn diagram: the text printed in it and where. */
export interface ManualVennRegion {
  /** `members[i]` — is this region inside set i? */
  members: readonly boolean[];
  text: string;
  x: number;
  y: number;
  /** Plain-language reading of the region for screen readers, e.g. "Red stripe + Star: C". */
  alt: string;
}

/**
 * A Venn diagram drawn by the shared PageRenderer (Complicated Wires). The
 * frame `width` × `height` is the "none of the sets" area; set names sit in a
 * margin outside it. Modules author data, never markup.
 */
export interface ManualVenn {
  width: number;
  height: number;
  sets: readonly ManualVennSet[];
  regions: readonly ManualVennRegion[];
  /** Accessible name of the whole figure. */
  description: string;
}

/**
 * A picture chart of the casing's ports (the casing appendix). Ports carry no
 * printed name on the bomb, so each entry pairs the client's drawing of the
 * port — the same art as the 3D model — with its name and a description.
 */
export interface ManualPortChart {
  entries: ReadonlyArray<{ port: PortType; description: string }>;
}

/**
 * Ink of a sketch mark. `ink` / `paper` / `shade` are the page's own line,
 * background and mid-tone; the colour names are the manual's on-cream tints
 * (a blue button, a red wire). Resolved to actual colours by the viewer.
 */
export type ManualSketchInk =
  | 'ink'
  | 'paper'
  | 'shade'
  | 'red'
  | 'blue'
  | 'yellow'
  | 'green'
  | 'white'
  | 'black';

/** One drawn mark of a sketch: SVG path data, y down. No fill / stroke unless named. */
export interface ManualSketchShape {
  d: string;
  fill?: ManualSketchInk;
  stroke?: ManualSketchInk;
  /** Stroke width in sketch units (default 1.6). */
  width?: number;
  /** Stroke dash pattern in sketch units (a striped wire, a leader line). */
  dash?: readonly number[];
}

/** A short printed label inside a sketch (a button caption, a callout). */
export interface ManualSketchText {
  text: string;
  x: number;
  y: number;
  /** Cap height-ish font size in sketch units. */
  size: number;
  ink?: ManualSketchInk;
  anchor?: 'start' | 'middle' | 'end';
}

/**
 * A small line drawing of what the Defuser sees — the picture an Expert
 * matches a spoken description against to find the right page. Modules author
 * the drawing as data (paths on a `width` × `height` space, default 100 × 100);
 * the shared viewer draws it. Never markup, same rule as the rest of the manual.
 */
export interface ManualSketch {
  /** Accessible name of the drawing. */
  label: string;
  width?: number;
  height?: number;
  shapes: readonly ManualSketchShape[];
  texts?: readonly ManualSketchText[];
}

/**
 * A set of small button-layout diagrams (Who's on First, step 1): every entry
 * is a `columns` × `rows` grid of buttons with ONE of them marked. `cell` is
 * the marked button, counted left to right, top to bottom, from 0. `caption`
 * names the same position in words, so the diagram never stands alone.
 */
export interface ManualPositionGrid {
  columns: number;
  rows: number;
  entries: ReadonlyArray<{ label: string; cell: number; caption: string }>;
}

export interface ManualSection {
  heading?: string;
  /** Plain text content or a structured description for rendering. */
  content: string;
  /** Additive: short points listed under `content` (the "how it works" list). */
  bullets?: readonly string[];
  /** Additive: a labelled drawing placed under the section's text (e.g. position versus label). */
  figure?: ManualSketch;
  /** Where `figure` goes: under the text (default), or to its right for a small drawing. */
  figurePlacement?: 'below' | 'beside';
  /** Additive: button-layout diagrams, one per entry (Who's on First, step 1). */
  positionGrid?: ManualPositionGrid;
  table?: ManualTable;
  /** Additive (Story 6.4): a single structured maze rendered by PageRenderer. */
  maze?: ManualMaze;
  /** Additive (Story 6.4): a grid of structured mazes (the 9-up mazes page). */
  mazes?: ManualMaze[];
  /** Additive: a table of drawn symbols (the Keypads reference columns). */
  symbolGrid?: ManualSymbolGrid;
  /** Additive: a Venn diagram (the Complicated Wires attribute diagram). */
  venn?: ManualVenn;
  /** Additive: the port identification chart (the casing appendix). */
  ports?: ManualPortChart;
  /**
   * Additive: sections laid out SIDE BY SIDE under this one, left to right —
   * for two lookups that are used together (decode a letter, then find the
   * word) and would otherwise sit a scroll apart.
   */
  columns?: readonly ManualSection[];
  /** Relative widths of `columns` (default: equal), e.g. [3, 2] for a diagram beside its legend. */
  columnWeights?: readonly number[];
}

/** Structured manual content. NOT raw HTML or untyped JSX. */
export interface ManualPage {
  chapterId: string;
  chapterTitle: string;
  /**
   * Additive: a sketch of the thing this chapter is about, as the Defuser sees
   * it. Shown beside the chapter's opening text and, small, in the chapter
   * list — it is how an Expert finds the page for "four coloured squares".
   */
  sketch?: ManualSketch;
  sections: ManualSection[];
}

export interface ModuleState<S> {
  /** Module identifier in kebab-case, e.g. "wires", "simon-says". */
  moduleId: string;
  /**
   * 'struck' is transient — the bomb reducer rolls it up into a team strike and
   * resets status back to 'armed'. Reducers return 'struck' to signal a wrong
   * interaction; they never hold that status permanently.
   */
  status: 'armed' | 'solved' | 'struck';
  data: S;
}

export interface IModule<S = unknown, A = unknown> {
  /** Module identifier in kebab-case, e.g. "wires", "simon-says". */
  readonly id: string;

  /** Pure, seeded. The ONLY place randomness is allowed in a module. */
  generate(seed: number, ctx: BombContext): S;

  /** Pure reducer for this module's actions. */
  reduce: Reducer<ModuleState<S>, A>;

  /**
   * Returns structured manual content. NOT raw HTML or untyped JSX.
   * `locale` selects the language of the PROSE (default `'en'`); table row
   * values are locale-invariant literal tokens.
   */
  getManualPages(locale?: Locale): ManualPage[];

  /** Optional needy-module lifecycle hook (V2). Default: no-op. */
  onTick?(state: ModuleState<S>, now: number): ModuleState<S>;
}

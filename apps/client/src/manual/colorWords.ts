/**
 * Color-word emphasis for manual content (mockup `4. Expert Manual.html` `.w`
 * classes). Colorblind floor: the WORD is the signal — tinting recognised
 * color words is decoration layered on top of the text, never a replacement
 * for it. Inks are the mockup's on-cream tints (no design token covers
 * content-ink tints; cream/led tokens are reserved for other meanings).
 */

export const MANUAL_COLOR_INKS: Readonly<Record<string, string>> = {
  red: '#B3261A',
  blue: '#1E5FC2',
  white: '#7A6F58',
  yellow: '#9A7A10',
  black: '#1A1410',
};

export interface TextRun {
  text: string;
  /** Lowercase color-word key into MANUAL_COLOR_INKS, when this run is one. */
  colorWord?: string;
}

/**
 * Russian colour adjectives, keyed to the same inks. Russian inflects them for
 * gender, number and case (красный / красная / красные / красного / красным…),
 * so each is a stem plus the full set of adjective endings — every form is
 * tinted, and nothing that merely starts with the stem (белок, черновик) is.
 * ё and е are both accepted (жёлтый / желтый).
 */
const HARD_ENDINGS = 'ый|ая|ое|ые|ого|ой|ую|ым|ыми|ых|ому|ом';
const SOFT_ENDINGS = 'ий|яя|ее|ие|его|ей|юю|им|ими|их|ему|ем';
const RU_COLOR_STEMS: ReadonlyArray<readonly [string, string, string]> = [
  ['красн', HARD_ENDINGS, 'red'],
  ['син', SOFT_ENDINGS, 'blue'],
  ['бел', HARD_ENDINGS, 'white'],
  ['ж[её]лт', HARD_ENDINGS, 'yellow'],
  ['ч[её]рн', HARD_ENDINGS, 'black'],
];

const EN_COLORS = ['red', 'blue', 'white', 'yellow', 'black'];

// Whole words only. `\b` is ASCII-only in JS, so word edges are explicit
// Unicode-letter lookarounds that work for Latin and Cyrillic alike.
const COLOR_WORD_RE = new RegExp(
  `(?<![\\p{L}\\p{N}_])(?:(${EN_COLORS.join('|')})|${RU_COLOR_STEMS.map(([stem, endings]) => `(${stem}(?:${endings}))`).join('|')})(?![\\p{L}\\p{N}_])`,
  'giu',
);

/** The ink key a match belongs to: the English word, or the colour of the Russian stem that matched. */
function colorKey(match: RegExpMatchArray): string {
  if (match[1] !== undefined) return match[1].toLowerCase();
  const i = RU_COLOR_STEMS.findIndex((_, k) => match[k + 2] !== undefined);
  return RU_COLOR_STEMS[i]![2];
}

/** Pure: splits text into runs, tagging whole color words (case-insensitive; English and Russian). */
export function splitColorWords(text: string): TextRun[] {
  const runs: TextRun[] = [];
  let last = 0;
  for (const match of text.matchAll(COLOR_WORD_RE)) {
    const start = match.index;
    if (start > last) runs.push({ text: text.slice(last, start) });
    runs.push({ text: match[0], colorWord: colorKey(match) });
    last = start + match[0].length;
  }
  if (last < text.length || runs.length === 0) runs.push({ text: text.slice(last) });
  return runs;
}

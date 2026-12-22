import { describe, expect, it } from '@jest/globals';
import type { ModuleState } from '../../../types/index.js';
import {
  WHOS_ON_FIRST_MODULE_ID,
  BUTTON_COUNT,
  DISPLAY_POSITIONS,
  DISPLAY_WORDS,
  LABEL_PRIORITIES,
  WOF_BUTTON_LABELS,
  POSITION_NAMES,
  WOF_STAGE_COUNT,
  LABEL_FAMILIES,
  isWhosOnFirstAction,
  type WhosOnFirstBoard,
  type WhosOnFirstState,
  type WhosOnFirstAction,
} from '../types.js';
import { generateWhosOnFirst } from '../generate.js';
import { readPosition, readLabel, solutionIndex, isCorrectPress, currentBoard } from '../solve.js';
import { whosOnFirstReducer } from '../reducer.js';
import { getWhosOnFirstManualPages } from '../manual.js';

/** The two canonical 14-word label families (Step-2). */
const FAMILY_A = ['READY', 'FIRST', 'NO', 'BLANK', 'NOTHING', 'YES', 'WHAT', 'UHHH', 'LEFT', 'RIGHT', 'MIDDLE', 'OKAY', 'WAIT', 'PRESS'];
const FAMILY_B = ['YOU', 'YOU ARE', 'YOUR', "YOU'RE", 'UR', 'U', 'UH HUH', 'UH UH', 'WHAT?', 'DONE', 'NEXT', 'HOLD', 'SURE', 'LIKE'];

/** Deep-frozen armed envelope (immutability gate). */
const armed = (data: WhosOnFirstState): ModuleState<WhosOnFirstState> => {
  for (const b of data.boards) {
    Object.freeze(b.labels);
    Object.freeze(b);
  }
  Object.freeze(data.boards);
  Object.freeze(data);
  return Object.freeze({ moduleId: WHOS_ON_FIRST_MODULE_ID, status: 'armed', data });
};

/** Which family (0 = A, 1 = B) a label belongs to. */
const familyOf = (label: string): string[] => (FAMILY_A.includes(label) ? FAMILY_A : FAMILY_B);

const press = (buttonIndex: number): WhosOnFirstAction => ({ type: 'PRESS', buttonIndex });

describe('DISPLAY_POSITIONS — Step-1 table integrity (AC1, AC3)', () => {
  it('has exactly 28 display words', () => {
    expect(Object.keys(DISPLAY_POSITIONS)).toHaveLength(28);
    expect(DISPLAY_WORDS).toHaveLength(28);
  });

  it('every position is a valid button index 0..5', () => {
    for (const word of DISPLAY_WORDS) {
      const pos = DISPLAY_POSITIONS[word];
      expect(Number.isInteger(pos)).toBe(true);
      expect(pos).toBeGreaterThanOrEqual(0);
      expect(pos).toBeLessThan(BUTTON_COUNT);
    }
  });

  it('includes the blank display and the known canonical entries', () => {
    expect(DISPLAY_POSITIONS['']).toBe(4); // blank → bottom-left
    expect(DISPLAY_POSITIONS.YES).toBe(2); // middle-left
    expect(DISPLAY_POSITIONS.UR).toBe(0); // top-left
    expect(DISPLAY_POSITIONS.BLANK).toBe(3); // middle-right
    expect(DISPLAY_POSITIONS.DISPLAY).toBe(5); // bottom-right
  });
});

describe('LABEL_PRIORITIES — Step-2 table integrity (AC1, AC3)', () => {
  it('has exactly 28 button labels', () => {
    expect(Object.keys(LABEL_PRIORITIES)).toHaveLength(28);
    expect(WOF_BUTTON_LABELS).toHaveLength(28);
  });

  it('the two families are exactly the 28 labels and are disjoint', () => {
    expect(new Set([...FAMILY_A, ...FAMILY_B]).size).toBe(28);
    expect(new Set(WOF_BUTTON_LABELS)).toEqual(new Set([...FAMILY_A, ...FAMILY_B]));
    for (const a of FAMILY_A) expect(FAMILY_B).not.toContain(a);
  });

  it('every list is a 14-word permutation of its own family (no cross-family words, no dupes)', () => {
    for (const label of WOF_BUTTON_LABELS) {
      const list = LABEL_PRIORITIES[label];
      const family = FAMILY_A.includes(label) ? FAMILY_A : FAMILY_B;
      expect(list).toHaveLength(14);
      expect(new Set(list).size).toBe(14); // no duplicates
      expect(new Set(list)).toEqual(new Set(family)); // exactly the family
    }
  });

  it('every list contains its own label (guarantees a solution always exists)', () => {
    for (const label of WOF_BUTTON_LABELS) {
      expect(LABEL_PRIORITIES[label]).toContain(label);
    }
  });

  it('LABEL_FAMILIES derives exactly the two families, in table key order', () => {
    expect(LABEL_FAMILIES).toEqual([FAMILY_A, FAMILY_B]);
  });
});

describe('generateWhosOnFirst — three stages, determinism + structural solvability (AC1)', () => {
  it('is deterministic: the same seed produces deep-equal state', () => {
    expect(generateWhosOnFirst(42)).toEqual(generateWhosOnFirst(42));
  });

  it('starts at stage 1 with WOF_STAGE_COUNT (3) boards', () => {
    expect(WOF_STAGE_COUNT).toBe(3);
    for (const seed of [0, 1, 7, 99]) {
      const s = generateWhosOnFirst(seed);
      expect(s.stage).toBe(1);
      expect(s.boards).toHaveLength(WOF_STAGE_COUNT);
    }
  });

  it('is seed-sensitive: a 64-seed sweep yields many distinct instances', () => {
    const states = new Set<string>();
    for (let seed = 0; seed < 64; seed++) states.add(JSON.stringify(generateWhosOnFirst(seed)));
    expect(states.size).toBeGreaterThanOrEqual(62);
  });

  it('every board has a known display and six distinct labels from ONE family', () => {
    const displaySet = new Set<string>(DISPLAY_WORDS);
    for (let seed = 0; seed < 300; seed++) {
      for (const b of generateWhosOnFirst(seed).boards) {
        expect(displaySet.has(b.display)).toBe(true);
        expect(b.labels).toHaveLength(BUTTON_COUNT);
        expect(new Set(b.labels).size).toBe(BUTTON_COUNT); // distinct
        const family = familyOf(b.labels[0]);
        for (const l of b.labels) expect(family).toContain(l);
      }
    }
  });

  it('both families and many display words are used across a sweep (no stuck draw)', () => {
    const families = new Set<string[]>();
    const displays = new Set<string>();
    for (let seed = 0; seed < 200; seed++) {
      for (const b of generateWhosOnFirst(seed).boards) {
        families.add(familyOf(b.labels[0]));
        displays.add(b.display);
      }
    }
    expect(families.size).toBe(2);
    expect(displays.size).toBe(DISPLAY_WORDS.length);
  });

  it('consecutive boards always differ, so advancing a stage visibly changes the module', () => {
    for (let seed = 0; seed < 500; seed++) {
      const { boards } = generateWhosOnFirst(seed);
      for (let i = 1; i < boards.length; i++) expect(boards[i]).not.toEqual(boards[i - 1]);
    }
  });

  it('every board of every generated instance has a valid solution index in a wide sweep (AC1)', () => {
    for (let seed = 0; seed < 500; seed++) {
      for (const b of generateWhosOnFirst(seed).boards) {
        const sol = solutionIndex(b);
        expect(sol).toBeGreaterThanOrEqual(0);
        expect(sol).toBeLessThan(BUTTON_COUNT);
      }
    }
  });

  it('never calls Math.random (seeded RNG only)', () => {
    const original = Math.random;
    Math.random = () => {
      throw new Error('Math.random is banned in module generation');
    };
    try {
      expect(() => generateWhosOnFirst(7)).not.toThrow();
    } finally {
      Math.random = original;
    }
  });
});

describe('solve helpers — hand-worked example verified against the manual', () => {
  // display 'FIRST' → Step-1 position 1 (top-right). labels[1] = 'READY'.
  // LABEL_PRIORITIES['READY'] = [YES, OKAY, ...]; first list word on the module
  // is 'YES' at index 3 → solution is button 3.
  const data: WhosOnFirstBoard = { display: 'FIRST', labels: ['NO', 'READY', 'BLANK', 'YES', 'OKAY', 'LEFT'] };

  it('readPosition maps the display via Step-1', () => {
    expect(readPosition('FIRST')).toBe(1);
    expect(readPosition('')).toBe(4); // blank display is a known word
    expect(readPosition('NOT-A-WORD')).toBe(-1);
  });

  it('readLabel reads the label at the Step-1 position', () => {
    expect(readLabel(data)).toBe('READY');
  });

  it('solutionIndex walks the priority list to the first button present', () => {
    expect(solutionIndex(data)).toBe(3); // 'YES'
  });

  it('isCorrectPress is true only for the solution index', () => {
    expect(isCorrectPress(data, 3)).toBe(true);
    for (const i of [0, 1, 2, 4, 5]) expect(isCorrectPress(data, i)).toBe(false);
  });

  it('solutionIndex returns -1 for an unknown display (untrusted path)', () => {
    expect(solutionIndex({ display: 'ZZZ', labels: data.labels })).toBe(-1);
  });

  it('readLabel/solutionIndex guard a labels array shorter than the read position (untrusted path)', () => {
    // display 'FIRST' → position 1, but only one label present
    const short: WhosOnFirstBoard = { display: 'FIRST', labels: ['NO'] };
    expect(readLabel(short)).toBe('');
    expect(solutionIndex(short)).toBe(-1);
    expect(readLabel({ display: 'FIRST', labels: [] })).toBe('');
  });

  it('solutionIndex is prototype-safe: an Object.prototype key as read label returns -1, never throws', () => {
    // display 'FIRST' → position 1 → read label 'constructor' (inherited, not an own table key)
    const hostile: WhosOnFirstBoard = { display: 'FIRST', labels: ['NO', 'constructor', 'BLANK', 'YES', 'OKAY', 'LEFT'] };
    expect(() => solutionIndex(hostile)).not.toThrow();
    expect(solutionIndex(hostile)).toBe(-1);
  });

  it('currentBoard returns boards[stage - 1], or null for a malformed stage/boards (untrusted path)', () => {
    const boards = [data, { display: 'YES', labels: data.labels }, { display: 'NO', labels: data.labels }];
    expect(currentBoard({ boards, stage: 1 })).toBe(boards[0]);
    expect(currentBoard({ boards, stage: 3 })).toBe(boards[2]);
    for (const stage of [0, 4, -1, 1.5, NaN]) expect(currentBoard({ boards, stage })).toBeNull();
    expect(currentBoard({ boards: [data], stage: 2 })).toBeNull();
    expect(currentBoard({ boards: undefined as never, stage: 1 })).toBeNull();
  });
});

describe('whosOnFirstReducer — contract obligations (frozen inputs throughout)', () => {
  // Hand-worked boards (verified against the manual):
  //  b1: FIRST → top-right → READY → list [YES, …] → YES at index 3
  //  b2: YES → middle-left → UH HUH → list [UH HUH, …] → UH HUH at index 2
  //  b3: UR → top-left → NO → list [BLANK, …] → BLANK at index 5
  const b1: WhosOnFirstBoard = { display: 'FIRST', labels: ['NO', 'READY', 'BLANK', 'YES', 'OKAY', 'LEFT'] };
  const b2: WhosOnFirstBoard = { display: 'YES', labels: ['YOU', 'DONE', 'UH HUH', 'SURE', 'U', 'NEXT'] };
  const b3: WhosOnFirstBoard = { display: 'UR', labels: ['NO', 'WAIT', 'PRESS', 'MIDDLE', 'LEFT', 'BLANK'] };
  const SOL = [3, 2, 5];
  const at = (stage: number) => armed({ boards: [b1, b2, b3], stage });

  it('the hand-worked solutions match the solver', () => {
    expect([b1, b2, b3].map(solutionIndex)).toEqual(SOL);
  });

  it('a correct press on stages 1 and 2 advances the stage, armed, boards unchanged', () => {
    for (const stage of [1, 2]) {
      const s = at(stage);
      const next = whosOnFirstReducer(s, press(SOL[stage - 1]));
      expect(next.status).toBe('armed');
      expect(next.data.stage).toBe(stage + 1);
      expect(next.data.boards).toBe(s.data.boards); // same reference — no copy
    }
  });

  it('the correct press on the last stage solves', () => {
    const s = at(WOF_STAGE_COUNT);
    const next = whosOnFirstReducer(s, press(SOL[2]));
    expect(next.status).toBe('solved');
    expect(next.data).toBe(s.data);
  });

  it('a wrong press strikes and keeps the stage and board (retry in place)', () => {
    for (const stage of [1, 2, 3]) {
      const s = at(stage);
      const wrongIdx = (SOL[stage - 1] + 1) % BUTTON_COUNT;
      const next = whosOnFirstReducer(s, press(wrongIdx));
      expect(next.status).toBe('struck');
      expect(next.data).toBe(s.data); // same reference: stage + boards preserved
    }
  });

  it('a malformed state (bad stage or unsolvable board) is inert, not a strike faucet', () => {
    for (const stage of [0, 4, 1.5]) {
      const s = at(stage);
      for (let i = 0; i < BUTTON_COUNT; i++) expect(whosOnFirstReducer(s, press(i))).toBe(s);
    }
    // Unknown display word → no solution: every press falls through unchanged.
    const unknown = armed({ boards: [{ display: 'ZZZ', labels: b1.labels }, b2, b3], stage: 1 });
    for (let i = 0; i < BUTTON_COUNT; i++) expect(whosOnFirstReducer(unknown, press(i))).toBe(unknown);
    // Prototype-hostile read label: inert, never throws.
    const hostile = armed({
      boards: [{ display: 'FIRST', labels: ['NO', 'constructor', 'BLANK', 'YES', 'OKAY', 'LEFT'] }, b2, b3],
      stage: 1,
    });
    expect(() => whosOnFirstReducer(hostile, press(0))).not.toThrow();
    expect(whosOnFirstReducer(hostile, press(0))).toBe(hostile);
  });

  it('out-of-bounds / NaN / non-integer buttonIndex falls through unchanged (guard)', () => {
    const s = at(1);
    expect(whosOnFirstReducer(s, press(-1))).toBe(s);
    expect(whosOnFirstReducer(s, press(BUTTON_COUNT))).toBe(s);
    expect(whosOnFirstReducer(s, press(99))).toBe(s);
    expect(whosOnFirstReducer(s, press(NaN))).toBe(s);
    expect(whosOnFirstReducer(s, press(2.5))).toBe(s);
  });

  it('unknown / malformed actions fall through unchanged (guard, no throw)', () => {
    const s = at(1);
    expect(whosOnFirstReducer(s, { type: 'WAT' })).toBe(s);
    expect(whosOnFirstReducer(s, { type: 'PRESS' })).toBe(s); // no buttonIndex
    expect(whosOnFirstReducer(s, { type: 'PRESS', buttonIndex: 'x' })).toBe(s);
    expect(whosOnFirstReducer(s, null)).toBe(s);
    expect(whosOnFirstReducer(s, undefined)).toBe(s);
  });

  it('solved module is inert to PRESS (idempotent after solve)', () => {
    const solved = Object.freeze({ moduleId: WHOS_ON_FIRST_MODULE_ID, status: 'solved' as const, data: at(3).data });
    expect(whosOnFirstReducer(solved, press(SOL[2]))).toBe(solved);
    expect(whosOnFirstReducer(solved, press(0))).toBe(solved);
  });

  it('MODULE_RESET re-arms at stage 1 with the same boards', () => {
    const struck = Object.freeze({ moduleId: WHOS_ON_FIRST_MODULE_ID, status: 'struck' as const, data: at(2).data });
    const next = whosOnFirstReducer(struck, { type: 'MODULE_RESET' });
    expect(next.status).toBe('armed');
    expect(next.data.stage).toBe(1);
    expect(next.data.boards).toBe(struck.data.boards);
  });

  it('MODULE_RESET re-arms even a SOLVED module (deliberate template exception — pin it)', () => {
    // Like keypads/passwords/memory: MODULE_RESET is forwarded whole, bypassing
    // the bomb reducer's solved guard, and re-arms even a solved module.
    const solved = Object.freeze({ moduleId: WHOS_ON_FIRST_MODULE_ID, status: 'solved' as const, data: at(3).data });
    const next = whosOnFirstReducer(solved, { type: 'MODULE_RESET' });
    expect(next.status).toBe('armed');
    expect(next.data.stage).toBe(1);
    expect(next.data.boards).toBe(solved.data.boards);
  });

  it('MODULE_RESET on an armed stage-1 module is a structural no-op; at a later stage it rewinds', () => {
    const s = at(1);
    expect(whosOnFirstReducer(s, { type: 'MODULE_RESET' })).toBe(s);
    const later = at(3);
    const next = whosOnFirstReducer(later, { type: 'MODULE_RESET' });
    expect(next).not.toBe(later);
    expect(next.data.stage).toBe(1);
  });

  it('never mutates a frozen input state (immutability gate)', () => {
    const s = at(1);
    expect(() => whosOnFirstReducer(s, press(SOL[0]))).not.toThrow(); // advance
    expect(() => whosOnFirstReducer(s, press(0))).not.toThrow(); // wrong → strike
    expect(() => whosOnFirstReducer(at(3), press(SOL[2]))).not.toThrow(); // solve
    const struck = Object.freeze({ moduleId: WHOS_ON_FIRST_MODULE_ID, status: 'struck' as const, data: at(2).data });
    expect(() => whosOnFirstReducer(struck, { type: 'MODULE_RESET' })).not.toThrow();
    expect(s.status).toBe('armed'); // original untouched
    expect(s.data.stage).toBe(1);
  });

  it('solves end-to-end across all three stages for a swept set of generated instances', () => {
    for (let seed = 0; seed < 200; seed++) {
      let s: ModuleState<WhosOnFirstState> = armed(generateWhosOnFirst(seed));
      for (let stage = 1; stage <= WOF_STAGE_COUNT; stage++) {
        const board = currentBoard(s.data)!;
        const sol = solutionIndex(board);
        // a wrong button strikes without moving the stage
        const wrong = whosOnFirstReducer(s, press((sol + 1) % BUTTON_COUNT));
        expect(wrong.status).toBe('struck');
        expect(wrong.data.stage).toBe(stage);
        s = whosOnFirstReducer(s, press(sol));
        expect(s.status).toBe(stage < WOF_STAGE_COUNT ? 'armed' : 'solved');
      }
    }
  });
});

describe('isWhosOnFirstAction', () => {
  it('accepts PRESS and MODULE_RESET', () => {
    expect(isWhosOnFirstAction({ type: 'PRESS', buttonIndex: 0 })).toBe(true);
    expect(isWhosOnFirstAction({ type: 'MODULE_RESET' })).toBe(true);
  });

  it('rejects malformed actions', () => {
    expect(isWhosOnFirstAction({ type: 'PRESS' })).toBe(false);
    expect(isWhosOnFirstAction({ type: 'PRESS', buttonIndex: '0' })).toBe(false);
    expect(isWhosOnFirstAction({ type: 'CUT', wireIndex: 0 })).toBe(false);
    expect(isWhosOnFirstAction(null)).toBe(false);
    expect(isWhosOnFirstAction({})).toBe(false);
  });
});

describe('getWhosOnFirstManualPages — generated from the same tables as the solver', () => {
  const pages = getWhosOnFirstManualPages();

  it("is a single who's-on-first chapter", () => {
    expect(pages).toHaveLength(1);
    expect(pages[0].chapterId).toBe(WHOS_ON_FIRST_MODULE_ID);
  });

  const step1 = pages[0].sections.find((s) => s.positionGrid !== undefined);
  const step2 = pages[0].sections.find((s) => s.table !== undefined);

  it('Step-1 diagrams reconstruct DISPLAY_POSITIONS exactly (manual ↔ solver share the constant)', () => {
    const grid = step1?.positionGrid;
    expect(grid).toBeDefined();
    // Two columns of three buttons, numbered left to right, top to bottom.
    expect([grid!.columns, grid!.rows]).toEqual([2, 3]);
    expect(grid!.entries).toHaveLength(28);
    for (const { label, cell, caption } of grid!.entries) {
      const word = label === '(blank)' ? '' : label;
      expect(DISPLAY_POSITIONS[word]).toBe(cell);
      // The position is also named in words under the diagram.
      expect(POSITION_NAMES[cell]).toBe(caption);
    }
  });

  it('Step-2 table reconstructs LABEL_PRIORITIES exactly', () => {
    const table = step2?.table;
    expect(table).toBeDefined();
    expect(table!.rows).toHaveLength(28);
    for (const [label, listStr] of table!.rows) {
      expect(listStr).toBe(LABEL_PRIORITIES[label].join(', '));
    }
  });

  it('the Step-2 table expresses left-alignment via presentation metadata, NOT a phantom spacer column (TD-9)', () => {
    const table = step2!.table!;
    // Exactly two real columns — no empty trailing spacer.
    expect(table.headers).toHaveLength(2);
    expect(table.headers.every((h) => h !== '')).toBe(true);
    for (const row of table.rows) {
      expect(row).toHaveLength(2);
      expect(row[row.length - 1]).not.toBe('');
    }
    // Presentation metadata replaces the spacer: last column opts out of the
    // viewer's right-align rule so both columns stay left-aligned.
    expect(table.rightAlignLastColumn).toBe(false);
  });

  it('opts out of colour-word emphasis so RED is not falsely tinted (colourblind floor, TD-9)', () => {
    // The Step-1 table contains RED alongside the near-spellings READ/REED/LEED;
    // tinting only RED would be a false cue. The emphasis opt-out (consumed by
    // PageRenderer) renders every cell as plain text.
    expect(step1!.positionGrid!.entries.some(({ label }) => label === 'RED')).toBe(true);
    expect(step2!.table!.emphasizeColorWords).toBe(false);
  });
});

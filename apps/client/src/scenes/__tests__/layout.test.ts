import { describe, expect, it } from 'vitest';
import {
  MODULE_CAPACITY,
  computeModuleLayout,
  emptyBayIndexes,
  formatBayTag,
  formatModuleType,
  usesBackFace,
} from '../layout.js';
import { BAY_COUNT, TIMER_SLOT, slotFor } from '../dims.js';

describe('computeModuleLayout', () => {
  it('returns one slot per module', () => {
    for (const count of [1, 2, 3, 5, 6, 8, 11]) {
      expect(computeModuleLayout(count)).toHaveLength(count);
    }
  });

  it('returns an empty layout for zero or negative counts', () => {
    expect(computeModuleLayout(0)).toEqual([]);
    expect(computeModuleLayout(-3)).toEqual([]);
  });

  it('is stable: same count yields identical positions across calls', () => {
    expect(computeModuleLayout(6)).toEqual(computeModuleLayout(6));
  });

  it('assigns stable, sequential module indexes', () => {
    const layout = computeModuleLayout(7);
    expect(layout.map((s) => s.moduleIndex)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('produces finite coordinates and unit outward normals (front/back faces only)', () => {
    for (const slot of computeModuleLayout(11)) {
      for (const v of [...slot.position, ...slot.normal]) {
        expect(Number.isFinite(v)).toBe(true);
      }
      // Normals point straight out of the chassis front (+z) or back (-z).
      expect(slot.normal[0]).toBe(0);
      expect(slot.normal[1]).toBe(0);
      expect(Math.abs(slot.normal[2])).toBe(1);
    }
  });

  it('never overlaps two slots, nor the timer bay', () => {
    const seen = new Set<string>([slotFor(TIMER_SLOT).position.join(',')]);
    for (const slot of computeModuleLayout(MODULE_CAPACITY)) {
      const key = slot.position.join(',');
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
  });

  it('fills the front face beside the timer first, then the back', () => {
    const faces = computeModuleLayout(MODULE_CAPACITY).map((s) => s.normal[2]);
    expect(faces).toEqual([1, 1, 1, 1, 1, -1, -1, -1, -1, -1, -1]);
  });

  it('carries the game maximum and truncates past it (no twelfth bay)', () => {
    // 11 = the shared generator's MAX_MODULE_COUNT (generation/layout.ts).
    expect(MODULE_CAPACITY).toBe(11);
    expect(computeModuleLayout(MODULE_CAPACITY + 5)).toHaveLength(MODULE_CAPACITY);
  });
});

describe('emptyBayIndexes / usesBackFace', () => {
  it('blank plates cover every bay with no module, never the timer', () => {
    expect(emptyBayIndexes(MODULE_CAPACITY)).toEqual([]);
    expect(emptyBayIndexes(3)).toEqual([4, 5, 6, 7, 8, 9, 10, 11]);
    for (let count = 0; count <= MODULE_CAPACITY; count++) {
      const empty = emptyBayIndexes(count);
      expect(empty).not.toContain(TIMER_SLOT);
      expect(empty.length + count + 1).toBe(BAY_COUNT);
    }
  });

  it('the back face is in use from the sixth module on', () => {
    expect(usesBackFace(5)).toBe(false);
    expect(usesBackFace(6)).toBe(true);
  });
});

describe('formatBayTag', () => {
  it('formats 1-based, zero-padded MOD-NN tags (mockup .bay-tag)', () => {
    expect(formatBayTag(0)).toBe('MOD-01');
    expect(formatBayTag(5)).toBe('MOD-06');
    expect(formatBayTag(9)).toBe('MOD-10');
    expect(formatBayTag(10)).toBe('MOD-11');
  });

  it('is stable across the full GDD count domain (3–11) and beyond', () => {
    for (let i = 0; i < 13; i++) {
      expect(formatBayTag(i)).toMatch(/^MOD-\d{2}$/);
    }
  });
});

describe('formatModuleType (Story 4.6 prep type label)', () => {
  it('renders a kebab-case moduleId as upper-case words', () => {
    expect(formatModuleType('wires')).toBe('WIRES');
    expect(formatModuleType('the-button')).toBe('THE BUTTON');
    expect(formatModuleType('whos-on-first')).toBe('WHOS ON FIRST');
  });
});

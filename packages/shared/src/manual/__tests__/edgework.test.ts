import { describe, expect, it } from '@jest/globals';
import { CHAPTER_IDS } from '../../modules/registry.js';
import {
  INDICATOR_LABELS,
  MAX_BATTERIES,
  MAX_INDICATORS,
  PORT_TYPES,
  generateBombContext,
} from '../../generation/index.js';
import { EDGEWORK_CHAPTER_ID, REFERENCE_CHAPTER_IDS, getEdgeworkManualPages } from '../edgework.js';

const cells = (rows: string[][]): string[] => rows.flat().filter((c) => c !== '');

describe('bomb-casing appendix', () => {
  const [page] = getEdgeworkManualPages('en');
  const section = (heading: string) => page!.sections.find((s) => s.heading === heading)!;

  it('is one reference chapter, kept out of the module chapter allocation', () => {
    expect(getEdgeworkManualPages()).toHaveLength(1);
    expect(page!.chapterId).toBe(EDGEWORK_CHAPTER_ID);
    expect(REFERENCE_CHAPTER_IDS).toEqual([EDGEWORK_CHAPTER_ID]);
    expect(CHAPTER_IDS as readonly string[]).not.toContain(EDGEWORK_CHAPTER_ID);
  });

  it('lists exactly the indicator labels and port types the bomb can show', () => {
    expect(cells(section('Indicators').table!.rows)).toEqual([...INDICATOR_LABELS]);
    expect(section('Ports').ports!.entries.map((e) => e.port)).toEqual([...PORT_TYPES]);
  });

  it('describes every port in both languages (the bomb prints no port names)', () => {
    for (const locale of ['en', 'zh', 'ru'] as const) {
      const ports = getEdgeworkManualPages(locale)[0]!.sections.find((s) => s.ports !== undefined)!.ports!;
      for (const entry of ports.entries) expect(entry.description.length).toBeGreaterThan(8);
    }
  });

  it('states the same ranges generation uses', () => {
    expect(section('Batteries').content).toContain(`0 to ${MAX_BATTERIES}`);
    expect(section('Indicators').content).toContain(`0 to ${MAX_INDICATORS}`);
    expect(section('Ports').content).toContain(`0 to ${PORT_TYPES.length}`);
  });

  it('promises nothing the generator breaks: serial ends in a digit and never uses O or Y', () => {
    for (let seed = 0; seed < 500; seed++) {
      const ctx = generateBombContext(seed);
      expect(ctx.serialNumber).toMatch(/^[A-NP-XZ0-9]{5}[0-9]$/);
      expect(ctx.batteryCount).toBeLessThanOrEqual(MAX_BATTERIES);
      expect(ctx.indicators.length).toBeLessThanOrEqual(MAX_INDICATORS);
    }
    expect(section('Serial number').content).toContain('last character is always a digit');
  });

  it('has the same structure in zh, with the label and port lists unchanged', () => {
    const [zh] = getEdgeworkManualPages('zh');
    expect(zh!.chapterId).toBe(EDGEWORK_CHAPTER_ID);
    expect(zh!.chapterTitle).not.toBe(page!.chapterTitle);
    expect(zh!.sections).toHaveLength(page!.sections.length);
    expect(zh!.sections.map((s) => s.table?.rows.length)).toEqual(page!.sections.map((s) => s.table?.rows.length));
    expect(cells(zh!.sections[3]!.table!.rows)).toEqual([...INDICATOR_LABELS]);
    expect(zh!.sections[4]!.ports!.entries.map((e) => e.port)).toEqual([...PORT_TYPES]);
  });

  it('has the same structure in ru, with the label and port lists unchanged and the same ranges', () => {
    const [ru] = getEdgeworkManualPages('ru');
    expect(ru!.chapterId).toBe(EDGEWORK_CHAPTER_ID);
    expect(ru!.chapterTitle).toBe('Приложение: корпус бомбы');
    expect(ru!.sections).toHaveLength(page!.sections.length);
    expect(ru!.sections.map((s) => s.table?.rows.length)).toEqual(page!.sections.map((s) => s.table?.rows.length));
    expect(cells(ru!.sections[3]!.table!.rows)).toEqual([...INDICATOR_LABELS]);
    expect(ru!.sections[4]!.ports!.entries.map((e) => e.port)).toEqual([...PORT_TYPES]);
    expect(ru!.sections[2]!.content).toContain(`от 0 до ${MAX_BATTERIES}`);
    expect(ru!.sections[3]!.content).toContain(`от 0 до ${MAX_INDICATORS}`);
    expect(ru!.sections[4]!.content).toContain(`от 0 до ${PORT_TYPES.length}`);
  });
});

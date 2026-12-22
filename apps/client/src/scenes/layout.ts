/**
 * Pure module-slot layout for the bomb scene (no React, no three.js).
 *
 * Project rule: module geometry/layout is data-driven, never hardcoded JSX
 * repetition. The slot list is driven by BombState.modules (each slot renders
 * its module's data — id → renderer registry lookup, status → status LED);
 * this file owns only the position math.
 *
 * The carry-case bomb has a 3×2 grid of square bays on the front and on the
 * back (dims.ts). Bay 0 (front, top-left) is the timer, so module i sits in
 * bay i + 1: five modules on the front, then six on the back. That is exactly
 * the game's maximum (MAX_MODULE_COUNT = 11); a longer list is truncated —
 * there is no bay to put a twelfth module in. Unused bays get a blank plate.
 */
import { BAY_COUNT, TIMER_SLOT, slotFor } from './dims.js';

export interface ModuleSlot {
  moduleIndex: number;
  /** Slot centre in chassis-local space [x, y, z]. */
  position: [number, number, number];
  /** Unit outward normal of the face the slot sits on (front +z / back -z). */
  normal: [number, number, number];
}

/** Modules the case can carry: every bay but the timer's. */
export const MODULE_CAPACITY = BAY_COUNT - 1;

/** Bay index of module `moduleIndex` (the timer owns bay 0). */
export const bayIndexFor = (moduleIndex: number): number => moduleIndex + 1;

/** 1-based, zero-padded bay micro-label (mockup .bay-tag): 0 → "MOD-01". */
export function formatBayTag(moduleIndex: number): string {
  return `MOD-${String(moduleIndex + 1).padStart(2, '0')}`;
}

/**
 * Human-readable module-type label for the Preparation placeholder bomb (4.6):
 * the kebab-case moduleId rendered as upper-case words. "wires" → "WIRES",
 * "the-button" → "THE BUTTON". Derived from the id so a new module type needs
 * no label table — the prep bay tag reads whatever pool the round config holds.
 */
export function formatModuleType(moduleId: string): string {
  return moduleId.replace(/-/g, ' ').toUpperCase();
}

export function computeModuleLayout(count: number): ModuleSlot[] {
  if (!Number.isFinite(count) || count <= 0) return [];
  return Array.from({ length: Math.min(Math.floor(count), MODULE_CAPACITY) }, (_, moduleIndex) => {
    const slot = slotFor(bayIndexFor(moduleIndex));
    return { moduleIndex, position: slot.position, normal: [0, 0, slot.face] };
  });
}

/** Bays left without a module by a `count`-module bomb (they get a blank plate). */
export function emptyBayIndexes(count: number): number[] {
  const used = computeModuleLayout(count).length;
  const empty: number[] = [];
  for (let bay = 0; bay < BAY_COUNT; bay++) {
    if (bay !== TIMER_SLOT && bay > used) empty.push(bay);
  }
  return empty;
}

/** True when any module sits on the back face (which then needs its own clock). */
export const usesBackFace = (count: number): boolean =>
  computeModuleLayout(count).some((slot) => slot.normal[2] < 0);

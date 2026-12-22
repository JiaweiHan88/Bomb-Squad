import { useMemo } from 'react';
import { DoubleSide } from 'three';
import { useGameStore } from '../../store/gameStore.js';
import type { ModuleDefuserViewProps } from '../registry.js';
import { dispatchModuleAction } from '../dispatch.js';
import { moduleClickHandlers } from '../interaction.js';
import { KEYPADS_MODULE_ID, KEYPAD_SYMBOL_ART, type KeypadsState, type SymbolId } from './types.js';
import { symbolGeometry } from './symbolGeometry.js';

/**
 * Keypads DefuserView — R3F rendering ONLY, zero game logic. The four buttons,
 * their glyphs, and their pressed/lit state are fully data-driven from the
 * generated KeypadsState (never hardcode the four — we map over data.keys). The
 * solve confirmation is ModuleBay's LED, not module chrome.
 *
 * Interaction is the single-click primitive (moduleClickHandlers): each button
 * dispatches a PRESS with its grid index; the reducer judges the order and
 * strikes on a wrong press. No timer, no colour cue — like passwords.
 *
 * Symbol rendering: each button draws its symbol as flat vector geometry built
 * from KEYPAD_SYMBOL_ART (symbolGeometry.ts) — the same path data the manual
 * draws, so there is no font and nothing to drift between the two sides.
 *
 * Body budget: the bay faceplate is 0.8×0.55 and ModuleBay mounts this group at
 * [0, -0.04, faceZ] — the 2×2 grid stays within ~0.55×0.4, shallow z.
 */

const GLYPH_INK = '#E5DDC9'; // bone symbol ink (mockup palette)
const CAP = '#2A2732'; // unpressed keycap
const CAP_LIT = '#3B7BE0'; // pressed/lit keycap (mockup blue)
const CAP_INK_LIT = '#1A1820';

const CELL = 0.24; // centre-to-centre spacing of the 2×2 grid
const KEY_SIZE = 0.2; // keycap footprint

/** Drawn symbol size on the keycap (world units across the viewBox square). */
const SYMBOL_SIZE = 0.15;

/** Grid position → local [x, y]. 0=TL, 1=TR, 2=BL, 3=BR. */
const GRID_XY: ReadonlyArray<readonly [number, number]> = [
  [-CELL / 2, CELL / 2],
  [CELL / 2, CELL / 2],
  [-CELL / 2, -CELL / 2],
  [CELL / 2, -CELL / 2],
];

function selectKeypadsData(moduleIndex: number) {
  return (s: ReturnType<typeof useGameStore.getState>): KeypadsState | null => {
    const mod = s.bomb?.modules[moduleIndex];
    // moduleId check guards a desynced payload from rendering garbage.
    return mod?.moduleId === KEYPADS_MODULE_ID ? (mod.data as KeypadsState) : null;
  };
}

export function KeypadsDefuserView({ moduleIndex }: ModuleDefuserViewProps) {
  // Snapshot-rate reactive selector — memoized on moduleIndex so the reference
  // is stable across renders; zustand only re-subscribes when moduleIndex
  // changes. Nothing per-frame here.
  const selector = useMemo(() => selectKeypadsData(moduleIndex), [moduleIndex]);
  const data = useGameStore(selector);

  if (!data) return null;

  return (
    <group>
      {data.keys.map((symbol: SymbolId, keyIndex: number) => {
        const [x, y] = GRID_XY[keyIndex] ?? [0, 0];
        const lit = data.pressed.includes(keyIndex);
        // Unknown id (desynced payload) → blank keycap rather than a throw.
        const known = Object.prototype.hasOwnProperty.call(KEYPAD_SYMBOL_ART, symbol);
        // Each button press is a single click that dispatches THIS grid index;
        // the reducer judges the order (the view only dispatches).
        const press = moduleClickHandlers(() =>
          dispatchModuleAction(moduleIndex, { type: 'PRESS', keyIndex }),
        );
        return (
          // name = e2e projection target (TD-6); module-scoped, render-only.
          <group key={keyIndex} name={`m${moduleIndex}-key-${keyIndex}`} position={[x, y, 0.02]} {...press}>
            <mesh>
              <boxGeometry args={[KEY_SIZE, KEY_SIZE, 0.03]} />
              <meshStandardMaterial color={lit ? CAP_LIT : CAP} />
            </mesh>
            {known ? (
              <mesh geometry={symbolGeometry(symbol)} scale={SYMBOL_SIZE} position={[0, 0, 0.018]}>
                <meshBasicMaterial color={lit ? CAP_INK_LIT : GLYPH_INK} side={DoubleSide} toneMapped={false} />
              </mesh>
            ) : null}
          </group>
        );
      })}
    </group>
  );
}

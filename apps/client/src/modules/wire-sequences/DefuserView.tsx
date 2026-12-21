import { useMemo } from 'react';
import { BackSide } from 'three';
import { Text } from '@react-three/drei';
import { useGameStore } from '../../store/gameStore.js';
import type { ModuleDefuserViewProps } from '../registry.js';
import { dispatchModuleAction } from '../dispatch.js';
import { moduleClickHandlers } from '../interaction.js';
import {
  WIRE_SEQUENCES_MODULE_ID,
  WIRE_SEQ_COLOR_LABELS,
  WIRE_SEQ_LETTERS,
  WIRE_SEQ_SLOTS,
  type WireSeqColor,
  type WireSequencesState,
} from './types.js';

/**
 * Wire Sequences DefuserView — R3F rendering ONLY, zero game logic. Renders the
 * CURRENT panel (data-driven from the generated state): fixed terminals 1/2/3 on
 * the left and A/B/C on the right, with each wire strung between its own pair.
 * Wires cross, so the Defuser must TRACE a wire to learn its letter — never
 * print the letter beside the wire. A redundant colour label sits at the wire's
 * numbered end (colorblind floor — colour is rule-load-bearing; the label is
 * distinct from the A/B/C connection letters). Up/down nav buttons switch panels; a panel indicator
 * shows the position. The solve confirmation is ModuleBay's LED, not chrome.
 *
 * Occurrence counting is global and lives in the reducer — the view never
 * computes it. The view only knows: which panel is visible, and each wire's
 * GLOBAL index (panel offset + slot), which it dispatches on a cut.
 *
 * No timer → no useFrame. Body budget: ~0.7×0.4, shallow z (ModuleBay mounts
 * this group at [0, -0.04, faceZ] on a 0.8×0.55 faceplate).
 */

/** Raw hexes with token names in comments — CSS vars can't reach WebGL (4.x convention). */
const WIRE_TINTS: Readonly<Record<WireSeqColor, string>> = {
  red: '#D8402F', // mockup .wire.red gradient mid
  blue: '#3B7BE0', // mockup .wire.blue gradient mid
  black: '#23202A', // near-bakelite black (label K carries the signal)
};
const LABEL_INK = '#8A8590'; // mockup .wire-lab
const LETTER_INK = '#E5DDC9'; // bone ink for the load-bearing connection letter
const GROMMET = '#5A5560';
const NAV_CAP = '#2A2732';
const NAV_INK = '#E5DDC9';

const WIRE_RADIUS = 0.013;
/** Light rim around each wire: a black wire must stay traceable on the dark plate. */
const OUTLINE_RADIUS = 0.0165;
const ROW_SPAN = 0.3; // vertical span of the three terminal rows
const LABEL_X = -0.355; // colour label, far left
const NUMBER_X = -0.3; // terminal number 1/2/3
const LEFT_X = -0.235; // left terminal
const RIGHT_X = 0.175; // right terminal
const LETTER_X = 0.23; // terminal letter A/B/C
const NAV_X = 0.34; // nav buttons, far right
/** Each slot's wire sits in its own depth layer (> one outlined diameter apart), so
 *  crossing wires read as over/under instead of merging into an X. */
const LAYER_Z = 0.035;
/** Deep enough to swallow the ends of every layer's wire. */
const TERMINAL_DEPTH = LAYER_Z * (WIRE_SEQ_SLOTS - 1) + OUTLINE_RADIUS * 2 + 0.01;
/** Share of a severed wire's length left open around its midpoint. */
const CUT_GAP = 0.2;

/** Height of terminal row 0..2 (shared by both sides). */
const rowY = (row: number) => ROW_SPAN / 2 - (row * ROW_SPAN) / (WIRE_SEQ_SLOTS - 1);

function selectWireSeqData(moduleIndex: number) {
  return (s: ReturnType<typeof useGameStore.getState>): WireSequencesState | null => {
    const mod = s.bomb?.modules[moduleIndex];
    // moduleId check guards a desynced payload from rendering garbage.
    return mod?.moduleId === WIRE_SEQUENCES_MODULE_ID ? (mod.data as WireSequencesState) : null;
  };
}

export function WireSequencesDefuserView({ moduleIndex }: ModuleDefuserViewProps) {
  // Snapshot-rate reactive selector — memoized on moduleIndex so the reference
  // is stable across renders; zustand only re-subscribes when moduleIndex
  // changes. Nothing per-frame here.
  const selector = useMemo(() => selectWireSeqData(moduleIndex), [moduleIndex]);
  const data = useGameStore(selector);

  if (!data || data.panels.length === 0) return null;

  const panelCount = data.panels.length;
  const current = Math.min(Math.max(data.currentPanel, 0), panelCount - 1);
  const panel = data.panels[current];
  // Global index offset of the first wire on the visible panel (occurrence is
  // global; the reducer judges by the global index we dispatch here).
  const globalOffset = data.panels
    .slice(0, current)
    .reduce((n, p) => n + p.wires.length, 0);

  // Down with a required wire uncut is a strike — the reducer judges, never the
  // view (dimming the button would tell the Defuser the panel isn't finished).
  // Boundary panels get no dispatch (the server would just no-op the clamped
  // NAV) and a dimmed glyph as the affordance.
  const canNav = (direction: 'up' | 'down') =>
    direction === 'down' ? current < panelCount - 1 : current > 0;
  const nav = (direction: 'up' | 'down') =>
    moduleClickHandlers(() => {
      if (!canNav(direction)) return;
      dispatchModuleAction(moduleIndex, { type: 'NAV', direction });
    });

  return (
    <group>
      {/* Panel indicator — top of the module. */}
      <Text
        font="/fonts/jetbrains-mono-700.ttf"
        fontSize={0.05}
        color={LABEL_INK}
        anchorX="center"
        anchorY="middle"
        position={[0, 0.24, 0.02]}
      >
        {`Panel ${current + 1} of ${panelCount}`}
      </Text>

      {/* Fixed terminals — always all six, so an empty one gives nothing away. */}
      {WIRE_SEQ_LETTERS.map((letter, row) => (
        <group key={letter} position={[0, rowY(row), 0.02]}>
          <Text
            font="/fonts/jetbrains-mono-700.ttf"
            fontSize={0.06}
            color={LETTER_INK}
            anchorX="center"
            anchorY="middle"
            position={[NUMBER_X, 0, 0]}
          >
            {String(row + 1)}
          </Text>
          <Text
            font="/fonts/jetbrains-mono-700.ttf"
            fontSize={0.06}
            color={LETTER_INK}
            anchorX="center"
            anchorY="middle"
            position={[LETTER_X, 0, 0]}
          >
            {letter}
          </Text>
          {[LEFT_X, RIGHT_X].map((x) => (
            <mesh key={x} position={[x, 0, (LAYER_Z * (WIRE_SEQ_SLOTS - 1)) / 2]}>
              <boxGeometry args={[0.035, 0.05, TERMINAL_DEPTH]} />
              <meshStandardMaterial color={GROMMET} />
            </mesh>
          ))}
        </group>
      ))}

      {panel.wires.map((wire, indexInPanel) => {
        const globalIndex = globalOffset + indexInPanel;
        const y1 = rowY(wire.slot);
        const y2 = rowY(WIRE_SEQ_LETTERS.indexOf(wire.letter));
        const length = Math.hypot(RIGHT_X - LEFT_X, y2 - y1);
        const angle = Math.atan2(y2 - y1, RIGHT_X - LEFT_X);
        const tint = WIRE_TINTS[wire.color];
        const stub = (length * (1 - CUT_GAP)) / 2;
        // Click anywhere on the wire = cut THIS wire by its GLOBAL index; at a
        // crossing the front wire takes the click (stopPropagation). The reducer
        // judges (idempotent on a severed wire, position-agnostic).
        const cut = moduleClickHandlers(() =>
          dispatchModuleAction(moduleIndex, { type: 'CUT', wireIndex: globalIndex }),
        );
        return (
          <group key={wire.slot}>
            {/* Colour redundancy label (never colour alone). */}
            <Text
              font="/fonts/jetbrains-mono-700.ttf"
              fontSize={0.045}
              color={LABEL_INK}
              anchorX="center"
              anchorY="middle"
              position={[LABEL_X, y1, 0.02]}
            >
              {WIRE_SEQ_COLOR_LABELS[wire.color]}
            </Text>

            {/* name = e2e projection target (TD-6); module-scoped GLOBAL index,
                render-only. Local +x runs along the wire, number → letter. */}
            <group
              name={`m${moduleIndex}-wseq-wire-${globalIndex}`}
              position={[(LEFT_X + RIGHT_X) / 2, (y1 + y2) / 2, 0.02 + wire.slot * LAYER_Z]}
              rotation={[0, 0, angle]}
              {...cut}
            >
              {(wire.cut
                ? [
                    { x: -(length - stub) / 2, len: stub },
                    { x: (length - stub) / 2, len: stub },
                  ]
                : [{ x: 0, len: length }]
              ).map(({ x, len }) => (
                <group key={x} position={[x, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
                  <mesh>
                    <cylinderGeometry args={[WIRE_RADIUS, WIRE_RADIUS, len, 12]} />
                    <meshStandardMaterial color={tint} />
                  </mesh>
                  <mesh>
                    <cylinderGeometry args={[OUTLINE_RADIUS, OUTLINE_RADIUS, len, 12]} />
                    <meshBasicMaterial color={LABEL_INK} side={BackSide} />
                  </mesh>
                </group>
              ))}
            </group>
          </group>
        );
      })}

      {/* Up / down navigation buttons — right side, single-click each. */}
      {([
        ['up', 0.08, '▲'],
        ['down', -0.08, '▼'],
      ] as const).map(([direction, y, glyph]) => (
        // name = e2e projection target (TD-6); module-scoped, render-only.
        <group key={direction} name={`m${moduleIndex}-wseq-nav-${direction}`} position={[NAV_X, y, 0.02]} {...nav(direction)}>
          <mesh>
            <boxGeometry args={[0.1, 0.1, 0.03]} />
            <meshStandardMaterial color={NAV_CAP} />
          </mesh>
          <Text
            font="/fonts/jetbrains-mono-700.ttf"
            fontSize={0.06}
            color={canNav(direction) ? NAV_INK : GROMMET}
            anchorX="center"
            anchorY="middle"
            position={[0, 0, 0.02]}
          >
            {glyph}
          </Text>
        </group>
      ))}
    </group>
  );
}

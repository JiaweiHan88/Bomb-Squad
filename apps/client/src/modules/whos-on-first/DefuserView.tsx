import { useMemo } from 'react';
import { Text } from '@react-three/drei';
import { useGameStore } from '../../store/gameStore.js';
import type { ModuleDefuserViewProps } from '../registry.js';
import { dispatchModuleAction } from '../dispatch.js';
import { moduleClickHandlers } from '../interaction.js';
import { WHOS_ON_FIRST_MODULE_ID, WOF_STAGE_COUNT, type WhosOnFirstState } from './types.js';

/**
 * Who's on First DefuserView — R3F rendering ONLY, zero game logic. The display
 * word and the six button labels are fully data-driven from the CURRENT stage's
 * board, `data.boards[data.stage - 1]` (never hardcode the six — we map over
 * board.labels). Three stage lights beside the display show progress: one lights
 * per completed stage. The solve confirmation is ModuleBay's LED, not module
 * chrome — the stage lights are flat bars so they don't read as a second LED.
 *
 * Interaction is the single-click primitive (moduleClickHandlers): each button
 * dispatches a PRESS with its grid index; the reducer recomputes the solution
 * from the public tables and strikes on a wrong press. No timer, no colour cue —
 * like keypads/passwords. The display panel is read-only (not clickable).
 *
 * Body budget: the bay faceplate is 0.8×0.55 and ModuleBay mounts this group at
 * [0, -0.04, faceZ] — the display panel + 2×3 label grid stay within ~0.55×0.5.
 */

const PANEL = '#14121A'; // display panel ground
const PANEL_INK = '#E5DDC9'; // bone display text
const CAP = '#2A2732'; // button keycap
const CAP_INK = '#E5DDC9'; // button label ink

const LAMP_OFF = '#2B302B'; // unlit stage light
const LAMP_ON = '#4CD964'; // lit stage light (completed stage)

const FONT = '/fonts/jetbrains-mono-700.ttf';

/** Display panel: narrowed and shifted left to make room for the stage lights. */
const DISPLAY_W = 0.36;
const DISPLAY_X = -0.05;
/**
 * Display row height. The bay's MOD-NN tag and solve LED sit on y≈0.21 (top
 * strip, y 0.19–0.23), so the display row stays below 0.18 to leave the tag
 * readable, and the button grid shifts down to make room.
 */
const DISPLAY_Y = 0.135;
const DISPLAY_H = 0.085;
/** Stage lights: a row of flat bars right of the display, stage 1 leftmost. */
const LAMP_XS = [0.18, 0.24, 0.3] as const;
const LAMP_SIZE: [number, number, number] = [0.044, 0.022, 0.012];

const BTN_W = 0.34;
const BTN_H = 0.078;

/** Grid position → local [x, y]. 0=TL,1=TR,2=ML,3=MR,4=BL,5=BR. */
const GRID_XY: ReadonlyArray<readonly [number, number]> = [
  [-0.19, 0.04],
  [0.19, 0.04],
  [-0.19, -0.055],
  [0.19, -0.055],
  [-0.19, -0.15],
  [0.19, -0.15],
];

function selectWhosOnFirstData(moduleIndex: number) {
  return (s: ReturnType<typeof useGameStore.getState>): WhosOnFirstState | null => {
    const mod = s.bomb?.modules[moduleIndex];
    // moduleId check guards a desynced payload from rendering garbage.
    return mod?.moduleId === WHOS_ON_FIRST_MODULE_ID ? (mod.data as WhosOnFirstState) : null;
  };
}

export function WhosOnFirstDefuserView({ moduleIndex }: ModuleDefuserViewProps) {
  // Snapshot-rate reactive selector — memoized on moduleIndex so the reference is
  // stable across renders; zustand only re-subscribes when moduleIndex changes.
  const selector = useMemo(() => selectWhosOnFirstData(moduleIndex), [moduleIndex]);
  const data = useGameStore(selector);
  // Boolean selector — a primitive, so it only re-renders when solved flips.
  const solved = useGameStore((s) => s.bomb?.modules[moduleIndex]?.status === 'solved');

  const board = data?.boards?.[data.stage - 1];
  if (!data || !board) return null;
  // Lights lit = stages completed. Solving the last stage leaves `stage` at
  // WOF_STAGE_COUNT, so a solved module lights them all from its status.
  const completed = solved ? WOF_STAGE_COUNT : data.stage - 1;

  return (
    <group>
      {/* Display panel (read-only). Empty string renders as a blank panel. */}
      <group position={[DISPLAY_X, DISPLAY_Y, 0.02]}>
        <mesh>
          <boxGeometry args={[DISPLAY_W, DISPLAY_H, 0.02]} />
          <meshStandardMaterial color={PANEL} />
        </mesh>
        <Text font={FONT} fontSize={0.055} color={PANEL_INK} anchorX="center" anchorY="middle" position={[0, 0, 0.02]}>
          {board.display}
        </Text>
      </group>

      {/* Stage lights — progress only. Lit = stage completed. */}
      {LAMP_XS.slice(0, WOF_STAGE_COUNT).map((x, i) => (
        <mesh key={i} name={`m${moduleIndex}-wof-stage-${i + 1}`} position={[x, DISPLAY_Y, 0.02]}>
          <boxGeometry args={LAMP_SIZE} />
          <meshStandardMaterial
            color={i < completed ? LAMP_ON : LAMP_OFF}
            emissive={i < completed ? LAMP_ON : '#000000'}
            emissiveIntensity={i < completed ? 0.6 : 0}
          />
        </mesh>
      ))}

      {/* Six labelled buttons, mapped from board.labels (never hardcoded). */}
      {board.labels.map((label: string, buttonIndex: number) => {
        const [x, y] = GRID_XY[buttonIndex] ?? [0, 0];
        // Each button press is a single click that dispatches THIS grid index;
        // the reducer judges the solution (the view only dispatches).
        const press = moduleClickHandlers(() =>
          dispatchModuleAction(moduleIndex, { type: 'PRESS', buttonIndex }),
        );
        return (
          // name = e2e projection target (TD-6); module-scoped, render-only.
          <group key={buttonIndex} name={`m${moduleIndex}-wof-button-${buttonIndex}`} position={[x, y, 0.02]} {...press}>
            <mesh>
              <boxGeometry args={[BTN_W, BTN_H, 0.03]} />
              <meshStandardMaterial color={CAP} />
            </mesh>
            <Text
              font={FONT}
              fontSize={0.045}
              maxWidth={BTN_W - 0.04}
              color={CAP_INK}
              anchorX="center"
              anchorY="middle"
              position={[0, 0, 0.02]}
            >
              {label}
            </Text>
          </group>
        );
      })}
    </group>
  );
}

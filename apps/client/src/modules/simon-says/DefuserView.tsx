import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group, MeshStandardMaterial, SpriteMaterial } from 'three';
import { useGameStore } from '../../store/gameStore.js';
import { prefersReducedMotion } from '../../scenes/dom.js';
import { dispatchModuleAction } from '../dispatch.js';
import { moduleClickHandlers } from '../interaction.js';
import { playSimonFlash } from '../../audio/gameSounds.js';
import type { ModuleDefuserViewProps } from '../registry.js';
import { SIMON_SAYS_MODULE_ID, type SimonColor, type SimonSaysState } from './types.js';
import { G, M } from '../../scenes/materials.js';
import { Glow, hoverCursor } from '../../scenes/parts.js';
import { isSolved, useModuleState } from '../moduleParts.js';

/**
 * Simon Says DefuserView — R3F rendering + dispatch only, zero game logic.
 * Drawn for the square module bay: ModuleBay mounts this group on the recessed
 * face, and the body stays inside ±0.38 (the status LED owns the top-right
 * corner). Mesh names are the e2e projection targets.
 */

const PAD_COLOR: Readonly<Record<SimonColor, string>> = {
  red: '#E23A26',
  blue: '#2C72F2',
  green: '#28B956',
  yellow: '#F6C226',
};
const SIMON_XY: [number, number] = [-0.04, -0.04];
/** Diamond seats: blue top, red left, yellow right, green bottom. */
const PAD_POS: Readonly<Record<SimonColor, readonly [number, number]>> = {
  blue: [0, 0.165],
  red: [-0.165, 0],
  yellow: [0.165, 0],
  green: [0, -0.165],
};
const PADS = Object.keys(PAD_POS) as SimonColor[];
const PAD_REST = 0.14;
const PAD_FLASH = 2.6;
const PAD_PRESS = 3.2;
const PAD_Z = 0.014;
const PRESS_HOLD = 0.16;
const FLASH_ON = 0.45;
const FLASH_GAP = 0.28;
const CYCLE_PAUSE = 1.1;
const RESTART_PAUSE = 1.0;

function flashAt(t: number, revealed: readonly SimonColor[]): SimonColor | null {
  const slot = FLASH_ON + FLASH_GAP;
  const local = t % (revealed.length * slot + CYCLE_PAUSE);
  const i = Math.floor(local / slot);
  if (i >= revealed.length) return null;
  return local - i * slot < FLASH_ON ? revealed[i] : null;
}

export function SimonSaysDefuserView({ moduleIndex }: ModuleDefuserViewProps) {
  const mod = useModuleState<SimonSaysState>(moduleIndex, SIMON_SAYS_MODULE_ID);
  const data = mod?.data ?? null;

  const clock = useRef(-RESTART_PAUSE);
  const lastData = useRef<SimonSaysState | null>(null);
  const revealed = useRef<readonly SimonColor[]>([]);
  const lastLit = useRef<SimonColor | null>(null);
  const pressed = useRef<{ color: SimonColor; remaining: number } | null>(null);
  const materials = useRef<Partial<Record<SimonColor, MeshStandardMaterial | null>>>({});
  const halos = useRef<Partial<Record<SimonColor, SpriteMaterial | null>>>({});
  const groups = useRef<Partial<Record<SimonColor, Group | null>>>({});
  const reduced = useMemo(() => prefersReducedMotion(), []);

  useFrame((_, delta) => {
    // Any module update restarts playback after a quiet lead-in.
    if (data !== lastData.current) {
      lastData.current = data;
      clock.current = -RESTART_PAUSE;
      revealed.current = data && mod?.status !== 'solved' ? data.sequence.slice(0, data.stage) : [];
    }
    clock.current += reduced ? delta * 0.6 : delta;
    const lit = clock.current >= 0 && revealed.current.length > 0 ? flashAt(clock.current, revealed.current) : null;
    if (lit !== lastLit.current) {
      lastLit.current = lit;
      if (lit !== null) playSimonFlash(moduleIndex, lit);
    }
    if (pressed.current) {
      pressed.current.remaining -= delta;
      if (pressed.current.remaining <= 0) pressed.current = null;
    }
    const held = pressed.current?.color ?? null;
    for (const color of PADS) {
      const level = held === color ? PAD_PRESS : lit === color ? PAD_FLASH : PAD_REST;
      const material = materials.current[color];
      if (material) material.emissiveIntensity = level;
      const halo = halos.current[color];
      if (halo) halo.opacity = level > 1 ? 0.42 : 0;
      const group = groups.current[color];
      if (group) group.position.z = held === color ? PAD_Z - 0.014 : PAD_Z;
    }
  });

  if (!data) return null;

  return (
    <group position={[SIMON_XY[0], SIMON_XY[1], 0]}>
      <mesh geometry={G.box} material={M.darkSteel} scale={[0.5, 0.5, 0.014]} position={[0, 0, 0.007]} rotation={[0, 0, Math.PI / 4]} />
      {PADS.map((color) => {
        const [x, y] = PAD_POS[color];
        const press = moduleClickHandlers(() => {
          if (isSolved(moduleIndex)) return;
          pressed.current = { color, remaining: PRESS_HOLD };
          dispatchModuleAction(moduleIndex, {
            type: 'PRESS',
            color,
            strikeCount: useGameStore.getState().bomb?.strikes ?? 0,
          });
        });
        return (
          <group
            key={color}
            name={`m${moduleIndex}-simon-${color}`}
            ref={(g) => {
              groups.current[color] = g;
            }}
            position={[x, y, PAD_Z]}
            {...press}
            {...hoverCursor}
          >
            <mesh geometry={G.box} scale={[0.205, 0.205, 0.05]} position={[0, 0, 0.025]} rotation={[0, 0, Math.PI / 4]}>
              <meshStandardMaterial
                ref={(m) => {
                  materials.current[color] = m;
                }}
                color={PAD_COLOR[color]}
                emissive={PAD_COLOR[color]}
                emissiveIntensity={PAD_REST}
                roughness={0.28}
              />
            </mesh>
            <Glow
              color={PAD_COLOR[color]}
              size={0.62}
              opacity={0}
              position={[0, 0, 0.1]}
              materialRef={(m) => {
                halos.current[color] = m;
              }}
            />
          </group>
        );
      })}
    </group>
  );
}

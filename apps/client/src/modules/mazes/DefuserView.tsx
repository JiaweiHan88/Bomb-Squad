import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import { dispatchModuleAction } from '../dispatch.js';
import type { ModuleDefuserViewProps } from '../registry.js';
import { MAZES_MODULE_ID, MAZE_LAYOUTS, type Direction, type MazesState } from './types.js';
import { G, M, hdr } from '../../scenes/materials.js';
import { Arrow, Glow, Push, Screen, TRIANGLE } from '../../scenes/parts.js';
import { useModuleState } from '../moduleParts.js';

/**
 * Mazes DefuserView — R3F rendering + dispatch only, zero game logic.
 * Drawn for the square module bay: ModuleBay mounts this group on the recessed
 * face, and the body stays inside ±0.38 (the status LED owns the top-right
 * corner). Mesh names are the e2e projection targets.
 */

const MAZE_XY: [number, number] = [-0.03, -0.03];
const MAZE_CELL = 0.076;
const MAZE_HALF = 2.5;
const MARKER = hdr('#3BFF7C', 1.6);
const LIGHT = hdr('#FFFFFF', 2.4);
const TARGET = hdr('#FF3322', 2.2);
const cellXY = (x: number, y: number): [number, number] => [(x - MAZE_HALF) * MAZE_CELL, (MAZE_HALF - y) * MAZE_CELL];
const MAZE_CELLS: ReadonlyArray<[number, number]> = Array.from({ length: 36 }, (_, i) => cellXY(i % 6, Math.floor(i / 6)));
const MAZE_ARROWS: ReadonlyArray<readonly [Direction, number, number]> = [
  ['up', 0, 0.335],
  ['down', 0, -0.335],
  ['left', -0.335, 0],
  ['right', 0.335, 0],
];

function isCell(c: unknown): c is { x: number; y: number } {
  return typeof c === 'object' && c !== null && typeof (c as { x: unknown }).x === 'number' && typeof (c as { y: unknown }).y === 'number';
}

export function MazesDefuserView({ moduleIndex }: ModuleDefuserViewProps) {
  const mod = useModuleState<MazesState>(moduleIndex, MAZES_MODULE_ID);
  const data = mod?.data;
  const valid = data !== undefined && typeof data.mazeId === 'number' && isCell(data.position) && isCell(data.target);
  const layout = valid ? MAZE_LAYOUTS[data.mazeId] : undefined;
  const light = useRef<Group>(null);
  const target = valid ? cellXY(data.position.x, data.position.y) : ([0, 0] as [number, number]);

  // The white light slides between cells instead of teleporting.
  useFrame((_, delta) => {
    const group = light.current;
    if (!group) return;
    const k = Math.min(1, delta * 18);
    group.position.x += (target[0] - group.position.x) * k;
    group.position.y += (target[1] - group.position.y) * k;
  });

  if (!valid || !layout) return null;
  const [tx, ty] = cellXY(data.target.x, data.target.y);

  return (
    <group position={[MAZE_XY[0], MAZE_XY[1], 0]}>
      <Screen position={[0, 0, 0]} size={[0.5, 0.5]} tint="#04100D">
        {/* Grid points only — the walls are never drawn on the bomb. */}
        {MAZE_CELLS.map(([x, y], i) => (
          <mesh key={i} geometry={G.box} scale={[0.02, 0.02, 0.001]} position={[x, y, 0]} userData={{ fx: true }}>
            <meshBasicMaterial color="#1F5148" toneMapped={false} />
          </mesh>
        ))}
        {layout.markers.map((marker, i) => {
          const [x, y] = cellXY(marker.x, marker.y);
          return (
            <group key={i} position={[x, y, 0.001]}>
              <mesh userData={{ fx: true }}>
                <ringGeometry args={[0.022, 0.031, 32]} />
                <meshBasicMaterial color={MARKER} toneMapped={false} />
              </mesh>
              <Glow color="#3BFF7C" size={0.14} opacity={0.35} position={[0, 0, 0.01]} />
            </group>
          );
        })}
        <group position={[tx, ty, 0.002]}>
          <mesh geometry={TRIANGLE} scale={[0.044, 0.044, 1]} userData={{ fx: true }}>
            <meshBasicMaterial color={TARGET} toneMapped={false} />
          </mesh>
          <Glow color="#FF2414" size={0.14} opacity={0.4} position={[0, 0, 0.01]} />
        </group>
        <group ref={light} position={[target[0], target[1], 0.003]}>
          <mesh geometry={G.box} scale={[0.036, 0.036, 0.001]} userData={{ fx: true }}>
            <meshBasicMaterial color={LIGHT} toneMapped={false} />
          </mesh>
          <Glow color="#FFFFFF" size={0.16} opacity={0.5} position={[0, 0, 0.01]} />
        </group>
      </Screen>

      {MAZE_ARROWS.map(([direction, x, y]) => {
        const upright = direction === 'left' || direction === 'right';
        return (
          <Push
            key={direction}
            name={`m${moduleIndex}-maze-nav-${direction}`}
            position={[x, y, 0]}
            onPress={() => dispatchModuleAction(moduleIndex, { type: 'MOVE', direction })}
          >
            <mesh geometry={G.box} material={M.keyCream} scale={upright ? [0.07, 0.16, 0.034] : [0.16, 0.07, 0.034]} position={[0, 0, 0.017]} />
            <Arrow direction={direction} size={0.046} position={[0, 0, 0.0355]} />
          </Push>
        );
      })}
    </group>
  );
}

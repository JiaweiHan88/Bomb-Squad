import { useCallback } from 'react';
import { useGameStore } from '../../store/gameStore.js';
import { dispatchModuleAction } from '../dispatch.js';
import { useOptimisticPreFlash } from '../useOptimisticPreFlash.js';
import { WIRES_MODULE_ID, type WireColor, type WiresState } from './types.js';
import type { ModuleDefuserViewProps } from '../registry.js';
import { G, M, TINT, insulationMaterial } from '../../scenes/materials.js';
import { CuttableWire, Terminal, useModuleState } from '../moduleParts.js';

/**
 * Wires DefuserView — R3F rendering + dispatch only, zero game logic.
 * Drawn for the square module bay: ModuleBay mounts this group on the recessed
 * face, and the body stays inside ±0.38 (the status LED owns the top-right
 * corner). Mesh names are the e2e projection targets.
 */

const WIRE_TINT: Readonly<Record<WireColor, string>> = {
  red: TINT.red,
  white: TINT.white,
  blue: TINT.blue,
  yellow: TINT.yellow,
  black: TINT.black,
};
const WIRES_Y = -0.05;
const WIRES_SPAN = 0.5;
const WIRES_X = 0.3;

export function WiresDefuserView({ moduleIndex }: ModuleDefuserViewProps) {
  const mod = useModuleState<WiresState>(moduleIndex, WIRES_MODULE_ID);
  const isConfirmed = useCallback(
    (wireIndex: number) => {
      const live = useGameStore.getState().bomb?.modules[moduleIndex];
      if (live?.moduleId !== WIRES_MODULE_ID) return false;
      return (live.data as WiresState).wires[wireIndex]?.cut === true;
    },
    [moduleIndex],
  );
  const preFlash = useOptimisticPreFlash(isConfirmed);
  if (!mod) return null;

  const wires = mod.data.wires;
  const pitch = wires.length > 1 ? Math.min(0.13, WIRES_SPAN / (wires.length - 1)) : 0;
  const top = WIRES_Y + (pitch * (wires.length - 1)) / 2;
  const height = pitch * (wires.length - 1) + 0.13;

  return (
    <group>
      <mesh geometry={G.box} material={M.wirePlate} scale={[0.5, height, 0.008]} position={[0, WIRES_Y, 0.004]} />
      {wires.map((wire, wireIndex) => {
        const y = top - wireIndex * pitch;
        const cut = () => {
          const live = useGameStore.getState().bomb?.modules[moduleIndex];
          const liveWire = live?.moduleId === WIRES_MODULE_ID ? (live.data as WiresState).wires[wireIndex] : undefined;
          const canChange = live?.status !== 'solved' && liveWire?.cut === false;
          const dispatched = dispatchModuleAction(moduleIndex, { type: 'CUT', wireIndex });
          if (dispatched && canChange) preFlash.mark(wireIndex);
        };
        return (
          <group key={wireIndex}>
            <Terminal position={[-WIRES_X, y, 0]} />
            <Terminal position={[WIRES_X, y, 0]} />
            <CuttableWire
              name={`m${moduleIndex}-wire-${wireIndex}`}
              from={[-WIRES_X + 0.03, y, 0.028]}
              to={[WIRES_X - 0.03, y, 0.028]}
              seed={moduleIndex * 31 + wireIndex}
              material={insulationMaterial(WIRE_TINT[wire.color])}
              severed={wire.cut || preFlash.active.has(wireIndex)}
              onCut={cut}
            />
          </group>
        );
      })}
    </group>
  );
}

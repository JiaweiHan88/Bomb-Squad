import { useCallback } from 'react';
import { MeshStandardMaterial } from 'three';
import { useGameStore } from '../../store/gameStore.js';
import { dispatchModuleAction } from '../dispatch.js';
import { useOptimisticPreFlash } from '../useOptimisticPreFlash.js';
import { COMPLICATED_WIRES_MODULE_ID, type ComplicatedWiresState, type WireAttributes } from './types.js';
import type { ModuleDefuserViewProps } from '../registry.js';
import { G, M, TINT, insulationMaterial, stripeTexture } from '../../scenes/materials.js';
import { Led, STAR } from '../../scenes/parts.js';
import { CuttableWire, Terminal, useModuleState } from '../moduleParts.js';

/**
 * Complicated Wires DefuserView — R3F rendering + dispatch only, zero game logic.
 * Drawn for the square module bay: ModuleBay mounts this group on the recessed
 * face, and the body stays inside ±0.38 (the status LED owns the top-right
 * corner). Mesh names are the e2e projection targets.
 */

const striped = (a: string, b: string) =>
  new MeshStandardMaterial({ map: stripeTexture(TINT.white, a, b, 5), roughness: 0.34, metalness: 0.02 });
const STRIPED_RED = striped(TINT.red, TINT.red);
const STRIPED_BLUE = striped(TINT.blue, TINT.blue);
const STRIPED_BOTH = striped(TINT.red, TINT.blue);

/** Stripes are painted on a white wire: red, blue, both, or none. */
function complicatedMaterial(attrs: WireAttributes) {
  if (attrs.redStripe && attrs.blueStripe) return STRIPED_BOTH;
  if (attrs.redStripe) return STRIPED_RED;
  if (attrs.blueStripe) return STRIPED_BLUE;
  return insulationMaterial(TINT.white);
}

const CW_PITCH = 0.105;
const CW_X = -0.035;
const CW_TOP = 0.2;
const CW_BOTTOM = -0.19;
const CW_LED_Y = 0.315;
const CW_STAR_Y = -0.315;

export function ComplicatedWiresDefuserView({ moduleIndex }: ModuleDefuserViewProps) {
  const mod = useModuleState<ComplicatedWiresState>(moduleIndex, COMPLICATED_WIRES_MODULE_ID);
  const isConfirmed = useCallback(
    (wireIndex: number) => {
      const live = useGameStore.getState().bomb?.modules[moduleIndex];
      if (live?.moduleId !== COMPLICATED_WIRES_MODULE_ID) return false;
      return (live.data as ComplicatedWiresState).wires[wireIndex]?.cut === true;
    },
    [moduleIndex],
  );
  const preFlash = useOptimisticPreFlash(isConfirmed);
  if (!mod) return null;

  const wires = mod.data.wires;
  const width = CW_PITCH * (wires.length - 1) + 0.11;

  return (
    <group>
      <mesh geometry={G.box} material={M.wirePlate} scale={[width, CW_TOP - CW_BOTTOM, 0.008]} position={[CW_X, (CW_TOP + CW_BOTTOM) / 2, 0.004]} />
      {/* LED rail above the wires, star rail below. */}
      <mesh geometry={G.box} material={M.darkSteel} scale={[width, 0.075, 0.016]} position={[CW_X, CW_LED_Y, 0.008]} />
      <mesh geometry={G.box} material={M.darkSteel} scale={[width, 0.1, 0.012]} position={[CW_X, CW_STAR_Y, 0.006]} />
      {wires.map((wire, wireIndex) => {
        const x = CW_X + (wireIndex - (wires.length - 1) / 2) * CW_PITCH;
        const cut = () => {
          const live = useGameStore.getState().bomb?.modules[moduleIndex];
          const liveWire =
            live?.moduleId === COMPLICATED_WIRES_MODULE_ID
              ? (live.data as ComplicatedWiresState).wires[wireIndex]
              : undefined;
          if (live?.status === 'solved' || liveWire?.cut !== false) return;
          if (dispatchModuleAction(moduleIndex, { type: 'CUT', wireIndex })) preFlash.mark(wireIndex);
        };
        return (
          <group key={wireIndex}>
            <Led position={[x, CW_LED_Y, 0.016]} color="#FFD25E" on={wire.attrs.led} r={0.021} gain={2.2} halo={3.8} />
            <Terminal position={[x, CW_TOP, 0]} along="y" />
            <Terminal position={[x, CW_BOTTOM, 0]} along="y" />
            <CuttableWire
              name={`m${moduleIndex}-cwire-${wireIndex}`}
              from={[x, CW_TOP - 0.03, 0.028]}
              to={[x, CW_BOTTOM + 0.03, 0.028]}
              seed={moduleIndex * 53 + wireIndex}
              material={complicatedMaterial(wire.attrs)}
              severed={wire.cut || preFlash.active.has(wireIndex)}
              onCut={cut}
            />
            {/* Star sticker: a cream label with a printed star, or a bare socket. */}
            <mesh geometry={G.box} material={wire.attrs.star ? M.cream : M.panel} scale={[0.082, 0.082, 0.004]} position={[x, CW_STAR_Y, 0.014]} />
            {wire.attrs.star ? (
              <mesh geometry={STAR} material={M.ink} scale={[0.07, 0.07, 1]} position={[x, CW_STAR_Y - 0.002, 0.0165]} userData={{ fx: true }} />
            ) : null}
          </group>
        );
      })}
    </group>
  );
}

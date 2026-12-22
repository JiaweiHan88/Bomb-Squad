import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { LatheGeometry, Vector2, type Group, type MeshStandardMaterial, type SpriteMaterial } from 'three';
import { timerDisplayDigits } from '@bomb-squad/shared';
import { useGameStore } from '../../store/gameStore.js';
import { serverNow } from '../../net/serverClock.js';
import { timerRemainingMs } from '../../scenes/timerLcd.js';
import { dispatchModuleAction } from '../dispatch.js';
import { modulePressHoldHandlers } from '../interaction.js';
import type { ModuleDefuserViewProps } from '../registry.js';
import { BUTTON_MODULE_ID, HOLD_THRESHOLD_MS, type ButtonColor, type ButtonState, type StripColor } from './types.js';
import { G, M, TINT, insulationMaterial } from '../../scenes/materials.js';
import { Glow, Label, hoverCursor } from '../../scenes/parts.js';
import { useModuleState } from '../moduleParts.js';

/**
 * The Button DefuserView — R3F rendering + dispatch only, zero game logic.
 * Drawn for the square module bay: ModuleBay mounts this group on the recessed
 * face, and the body stays inside ±0.38 (the status LED owns the top-right
 * corner). Mesh names are the e2e projection targets.
 */

const BUTTON_TINT: Readonly<Record<ButtonColor, string>> = {
  red: TINT.red,
  blue: TINT.blue,
  white: TINT.white,
  yellow: TINT.yellow,
};
const STRIP_TINT: Readonly<Record<StripColor, string>> = {
  blue: '#3F86FF',
  white: '#FFF6E0',
  yellow: '#FFC72E',
  red: '#FF3322',
};
const LIGHT_CAP: ReadonlySet<ButtonColor> = new Set<ButtonColor>(['white', 'yellow']);

/** Domed cap profile (radius, height), revolved around the bay normal. */
const CAP_GEOMETRY = new LatheGeometry(
  [
    [0.25, -0.03],
    [0.25, 0.012],
    [0.238, 0.034],
    [0.21, 0.052],
    [0.15, 0.066],
    [0.07, 0.073],
    [0, 0.075],
  ].map(([r, z]) => new Vector2(r, z)),
  56,
).rotateX(Math.PI / 2);

const BUTTON_XY: [number, number] = [-0.075, -0.035];
const STRIP_X = 0.33;
const STRIP_Y = -0.085;

function currentTimerDigits(at: number): number[] {
  const timer = useGameStore.getState().timer;
  return timer === null ? [] : timerDisplayDigits(timerRemainingMs(timer, at));
}

export function ButtonDefuserView({ moduleIndex }: ModuleDefuserViewProps) {
  const mod = useModuleState<ButtonState>(moduleIndex, BUTTON_MODULE_ID);
  const data = mod?.data ?? null;

  const handlers = useMemo(
    () =>
      modulePressHoldHandlers(
        () => dispatchModuleAction(moduleIndex, { type: 'PRESS', at: serverNow() }),
        () => {
          const at = serverNow();
          dispatchModuleAction(moduleIndex, { type: 'RELEASE', at, timerDigits: currentTimerDigits(at) });
        },
      ),
    [moduleIndex],
  );

  // The strip lights only once the press has lasted long enough to be a hold.
  const held = data?.held ?? false;
  const heldSince = data?.heldSince ?? null;
  const [stripLit, setStripLit] = useState(false);
  useEffect(() => {
    if (!held || heldSince === null) {
      setStripLit(false);
      return;
    }
    const wait = heldSince + HOLD_THRESHOLD_MS - serverNow();
    setStripLit(wait <= 0);
    if (wait <= 0) return;
    const id = setTimeout(() => setStripLit(true), wait);
    return () => clearTimeout(id);
  }, [held, heldSince]);

  const cap = useRef<Group>(null);
  const strip = useRef<MeshStandardMaterial>(null);
  const stripGlow = useRef<SpriteMaterial | null>(null);
  const heldRef = useRef(held);
  heldRef.current = held;
  const litRef = useRef(stripLit);
  litRef.current = stripLit;
  useFrame(({ clock }, delta) => {
    // Cap sinks while held and springs back on release.
    if (cap.current) {
      const target = heldRef.current ? -0.03 : 0;
      cap.current.position.z += (target - cap.current.position.z) * Math.min(1, delta * 28);
    }
    // A lit strip breathes slowly so it reads as a live light, not a decal.
    const pulse = litRef.current ? 0.85 + 0.15 * Math.sin(clock.elapsedTime * 5) : 0;
    if (strip.current) strip.current.emissiveIntensity = litRef.current ? 3.6 * pulse : 0.02;
    if (stripGlow.current) stripGlow.current.opacity = 0.6 * pulse;
  });

  if (!data) return null;
  const light = LIGHT_CAP.has(data.color);
  const stripTint = STRIP_TINT[data.stripColor];

  return (
    <group>
      {/* Press/hold target. name = e2e projection target. */}
      <group name={`m${moduleIndex}-button`} position={[BUTTON_XY[0], BUTTON_XY[1], 0]} {...handlers} {...hoverCursor}>
        <mesh geometry={G.cyl} material={M.steel} scale={[0.295, 0.295, 0.03]} position={[0, 0, 0.015]} />
        <mesh geometry={G.cyl} material={M.rubber} scale={[0.262, 0.262, 0.034]} position={[0, 0, 0.017]} />
        <group ref={cap}>
          <mesh geometry={CAP_GEOMETRY} material={insulationMaterial(BUTTON_TINT[data.color])} position={[0, 0, 0.06]} />
          <Label size={data.label.length > 6 ? 0.062 : 0.078} color={light ? '#1A1820' : '#F6F1E4'} position={[0, 0, 0.137]} spacing={0.04}>
            {data.label.toUpperCase()}
          </Label>
        </group>
      </group>

      {/* Release strip: a frosted light bar in a steel housing. */}
      <group position={[STRIP_X, STRIP_Y, 0]}>
        <mesh geometry={G.box} material={M.darkSteel} scale={[0.09, 0.5, 0.03]} position={[0, 0, 0.015]} />
        <mesh geometry={G.box} scale={[0.052, 0.45, 0.012]} position={[0, 0, 0.034]}>
          <meshStandardMaterial
            ref={strip}
            color={stripLit ? stripTint : '#1E1F24'}
            emissive={stripTint}
            emissiveIntensity={0.02}
            roughness={0.35}
          />
        </mesh>
        <Glow
          color={stripTint}
          size={0.62}
          opacity={0}
          position={[0, 0, 0.08]}
          materialRef={(m) => {
            stripGlow.current = m;
          }}
        />
      </group>
    </group>
  );
}

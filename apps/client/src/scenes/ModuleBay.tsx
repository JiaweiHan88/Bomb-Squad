import { memo, useEffect, useRef, type ReactNode } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import {
  AdditiveBlending,
  ExtrudeGeometry,
  Path,
  Shape,
  type MeshBasicMaterial,
  type MeshStandardMaterial,
  type SpriteMaterial,
} from 'three';
import { useGameStore } from '../store/gameStore.js';
import { useUiStore } from '../store/uiStore.js';
import { selectModuleRenderer } from '../modules/registry.js';
import { isPrimaryActivation } from '../modules/interaction.js';
import { BAY, BAY_INNER, slotFor, type Slot } from './dims.js';
import { bayIndexFor, formatBayTag, formatModuleType } from './layout.js';
import { prefersReducedMotion } from './dom.js';
import { SOLVE_LED_FLASH_MS, solveLedVisual, type ModuleStatus } from './moduleLed.js';
import { DEV_PLACEHOLDER_MODULES } from './devBombState.js';
import { G, M } from './materials.js';
import { Glow, Label, Screw } from './parts.js';

/**
 * The square bays of the carry case.
 *
 * `BayFrame` is the shared hardware: a bevelled steel bezel with corner screws
 * and an engraved tag around a dark recessed face. Three things sit in one:
 *   - `ModuleBay`  — a module, resolved through the renderer registry (data-
 *     driven, no per-module conditionals here), with the status LED in the
 *     top-right corner. Rendering only: the LED shows server truth.
 *   - `TimerBay`   — the countdown (its body is passed in by the scene).
 *   - `BlankBay`   — a screwed-down cover plate for a bay the bomb does not use.
 *
 * A module body is mounted on the face at z = FACE_Z and stays inside ±0.38,
 * minus the LED's corner.
 */

/** Surface of the recessed face, in bay-local z. */
export const FACE_Z = 0.016;
const BEZEL_T = 0.05;
const LED_XY = 0.318;
/** The solve "pop": the LED overshoots, then settles. */
const SOLVE_POP_S = 0.5;

function cutSquare<P extends Path>(path: P, half: number, cut: number): P {
  path.moveTo(-half + cut, -half);
  path.lineTo(half - cut, -half);
  path.lineTo(half, -half + cut);
  path.lineTo(half, half - cut);
  path.lineTo(half - cut, half);
  path.lineTo(-half + cut, half);
  path.lineTo(-half, half - cut);
  path.lineTo(-half, -half + cut);
  path.closePath();
  return path;
}

const bezelGeometry = (() => {
  const shape = cutSquare(new Shape(), BAY / 2 - 0.008, 0.05);
  shape.holes.push(cutSquare(new Path(), BAY_INNER / 2, 0.02));
  return new ExtrudeGeometry(shape, {
    depth: BEZEL_T - 0.008,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
})();

const SCREW_XY = (BAY + BAY_INNER) / 4 - 0.004;
const CORNERS: ReadonlyArray<[number, number]> = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

function BayFrame({
  slot,
  tag,
  name,
  onClick,
  children,
}: {
  slot: Slot;
  /** Engraved on the bezel's top edge; omitted on a blank bay. */
  tag?: string;
  /** Mesh name of the recessed face — the e2e projection target. */
  name?: string;
  onClick?: (event: ThreeEvent<MouseEvent>) => void;
  children?: ReactNode;
}) {
  return (
    // Back-face bays (face −1) rotate 180° about y so tag/LED/body face outward.
    <group position={slot.position} rotation={[0, slot.face < 0 ? Math.PI : 0, 0]}>
      <mesh geometry={bezelGeometry} material={M.bezel} />
      <mesh
        name={name}
        geometry={G.box}
        material={M.panel}
        scale={[BAY_INNER + 0.01, BAY_INNER + 0.01, FACE_Z]}
        position={[0, 0, FACE_Z / 2]}
        onClick={onClick}
      />
      {CORNERS.map(([sx, sy], i) => (
        <Screw key={i} position={[sx * SCREW_XY, sy * SCREW_XY, BEZEL_T + 0.002]} r={0.016} turn={(slot.index * 4 + i) * 1.3} />
      ))}
      {tag !== undefined ? (
        <Label size={0.03} color="#1B1C20" position={[-BAY / 2 + 0.105, SCREW_XY, BEZEL_T + 0.003]} spacing={0.12} anchorX="left">
          {tag}
        </Label>
      ) : null}
      {children}
    </group>
  );
}

const statusAt = (modules: ReadonlyArray<{ status: ModuleStatus }> | undefined, index: number): ModuleStatus =>
  (modules ?? DEV_PLACEHOLDER_MODULES)[index]?.status ?? 'armed';

/** Status LED + strike wash. Owns the only per-frame work in a bay. */
function StatusLed({ moduleIndex }: { moduleIndex: number }) {
  const status = useGameStore((s) => statusAt(s.bomb?.modules, moduleIndex));
  const led = useRef<MeshStandardMaterial>(null);
  const halo = useRef<SpriteMaterial | null>(null);
  const wash = useRef<MeshBasicMaterial>(null);
  /** Seconds since the strike edge, or null when no flash is running. */
  const flash = useRef<number | null>(null);
  /** Seconds left of the solve pop (0 = settled). */
  const pop = useRef(0);
  const reduced = useRef(false);
  const statusRef = useRef(status);
  statusRef.current = status;

  // Edge-trigger from a direct store subscription: zustand notifies
  // synchronously per set(), so a transient armed→struck→armed pulse is seen
  // even when React batches the two updates into one render ('struck' is
  // transient by contract — the bomb reducer rolls it up).
  useEffect(() => {
    let prev = statusAt(useGameStore.getState().bomb?.modules, moduleIndex);
    return useGameStore.subscribe((s) => {
      const next = statusAt(s.bomb?.modules, moduleIndex);
      if (next === 'struck' && prev !== 'struck') {
        flash.current = 0;
        reduced.current = prefersReducedMotion();
      }
      if (next === 'solved' && prev !== 'solved') pop.current = prefersReducedMotion() ? 0 : SOLVE_POP_S;
      prev = next;
    });
  }, [moduleIndex]);

  // Early-outs when nothing is animating; no allocations (Color.set reuses).
  useFrame((_, delta) => {
    if (flash.current === null && pop.current === 0) return;
    if (flash.current !== null) flash.current += delta;
    if (pop.current > 0) pop.current = Math.max(0, pop.current - delta);
    const elapsedMs = flash.current === null ? null : flash.current * 1000;
    const visual = solveLedVisual(statusRef.current, elapsedMs, reduced.current);
    const solved = statusRef.current === 'solved';
    const flashing = !solved && elapsedMs !== null && elapsedMs < SOLVE_LED_FLASH_MS;
    const fade = flashing ? 1 - elapsedMs / SOLVE_LED_FLASH_MS : 0; // 1 → 0
    const popK = pop.current / SOLVE_POP_S;
    if (led.current) {
      led.current.color.set(visual.color);
      led.current.emissive.set(visual.emissive);
      led.current.emissiveIntensity = visual.emissiveIntensity + (solved ? popK * 5 : 0);
    }
    if (halo.current) {
      halo.current.color.set(visual.emissive);
      halo.current.opacity = solved ? 0.5 + popK * 0.5 : fade * 0.9;
    }
    // Red wash over the whole face while the strike flash decays.
    if (wash.current) wash.current.opacity = reduced.current ? (flashing ? 0.12 : 0) : fade * fade * 0.35;
    if (elapsedMs !== null && elapsedMs >= SOLVE_LED_FLASH_MS) flash.current = null;
  });

  // Resting look is declarative; the driver above overrides it only while a
  // flash or pop is running, and its last frame lands back on these values.
  const base = solveLedVisual(status, null, false);
  return (
    <>
      <group position={[LED_XY, LED_XY, FACE_Z]}>
        <mesh geometry={G.box} material={M.darkSteel} scale={[0.1, 0.1, 0.02]} position={[0, 0, 0.01]} />
        <mesh geometry={G.cyl} material={M.steel} scale={[0.036, 0.036, 0.008]} position={[0, 0, 0.022]} />
        <mesh geometry={G.dome} scale={[0.027, 0.027, 0.022]} position={[0, 0, 0.024]}>
          <meshStandardMaterial
            ref={led}
            color={base.color}
            emissive={base.emissive}
            emissiveIntensity={base.emissiveIntensity}
            roughness={0.25}
          />
        </mesh>
        <Glow
          color={base.emissive}
          size={0.3}
          opacity={status === 'solved' ? 0.5 : 0}
          position={[0, 0, 0.07]}
          materialRef={(material) => {
            halo.current = material;
          }}
        />
      </group>
      <mesh position={[0, 0, 0.13]} raycast={() => null} userData={{ fx: true }}>
        <planeGeometry args={[BAY_INNER, BAY_INNER]} />
        <meshBasicMaterial ref={wash} color="#FF2010" transparent opacity={0} depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
      </mesh>
    </>
  );
}

/** Memoized per-bay: a MODULE_UPDATE to module 3 re-renders only bay 3. */
export const ModuleBay = memo(function ModuleBay({
  moduleIndex,
  moduleId,
  typesOnly = false,
  readOnly = false,
}: {
  moduleIndex: number;
  moduleId: string;
  /**
   * Preparation placeholder mode (Story 4.6): the face carries the module TYPE,
   * is forced to the empty PLACEHOLDER_RENDERER (no generated value can leak),
   * and the bay is inert — no click-to-focus, no status LED, no per-frame work.
   */
  typesOnly?: boolean;
  /**
   * Read-only mirror mode (Story 9.4 Spectator Lounge): drop click-to-focus so
   * a spectator has no Defuser camera-focus control (module interaction is
   * separately neutralised by the ambient read-only flag the gesture helpers
   * read).
   */
  readOnly?: boolean;
}) {
  const slot = slotFor(bayIndexFor(moduleIndex));
  const onClick =
    typesOnly || readOnly
      ? undefined
      : (event: ThreeEvent<MouseEvent>) => {
          // Shared with the module interaction helpers (5.1) so click-to-focus
          // and module clicks use the same button/drag-tolerance contract.
          if (!isPrimaryActivation(event.button, event.delta)) return;
          event.stopPropagation();
          useUiStore.getState().setActiveModuleIndex(moduleIndex);
        };
  // Prep forces the empty-face placeholder for every slot — the value-free
  // guarantee (no wire colours / button label / letters / symbols ever leak).
  const Renderer = selectModuleRenderer(moduleId, typesOnly);

  return (
    <BayFrame slot={slot} tag={typesOnly ? undefined : formatBayTag(moduleIndex)} name={`bay-${moduleIndex}`} onClick={onClick}>
      {typesOnly ? (
        <Label size={0.085} color="#A7ACB4" position={[0, 0, FACE_Z + 0.002]} spacing={0.06} maxWidth={0.68}>
          {formatModuleType(moduleId)}
        </Label>
      ) : (
        <StatusLed moduleIndex={moduleIndex} />
      )}
      <group position={[0, 0, FACE_Z]}>
        <Renderer.DefuserView moduleIndex={moduleIndex} />
      </group>
    </BayFrame>
  );
});

/** The countdown's bay (front, top-left). No status LED; never a focus target. */
export function TimerBay({ slot, children }: { slot: Slot; children?: ReactNode }) {
  return (
    <BayFrame slot={slot} tag="TIMER" name="bay-timer">
      <group position={[0, 0, FACE_Z]}>{children}</group>
    </BayFrame>
  );
}

const PLATE = BAY_INNER - 0.03;
const PLATE_SCREW = PLATE / 2 - 0.06;

/** A bay this bomb does not use: a brushed cover plate, screwed down. */
export const BlankBay = memo(function BlankBay({ bay }: { bay: number }) {
  const slot = slotFor(bay);
  return (
    <BayFrame slot={slot}>
      <mesh geometry={G.box} material={M.wirePlate} scale={[PLATE, PLATE, 0.012]} position={[0, 0, FACE_Z + 0.006]} />
      {CORNERS.map(([sx, sy], i) => (
        <Screw key={i} position={[sx * PLATE_SCREW, sy * PLATE_SCREW, FACE_Z + 0.013]} r={0.02} turn={(bay * 4 + i) * 0.9} />
      ))}
    </BayFrame>
  );
});

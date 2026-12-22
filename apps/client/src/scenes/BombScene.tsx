import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { CameraControls, PerformanceMonitor, Stats } from '@react-three/drei';
import CameraControlsImpl from 'camera-controls';
import type { Group, Material, Mesh } from 'three';
import { useGameStore } from '../store/gameStore.js';
import { useUiStore } from '../store/uiStore.js';
import { computeModuleLayout, emptyBayIndexes, usesBackFace, type ModuleSlot } from './layout.js';
import { DEPTH, FRAME, HALF_H, TIMER_SLOT, slotFor } from './dims.js';
import { BlankBay, ModuleBay, TimerBay } from './ModuleBay.js';
import { Casing } from './Casing.js';
import { Edgework } from './Edgework.js';
import { Explosion } from './Explosion.js';
import { TimerFace, TimerRepeater } from './TimerFace.js';
import { Backdrop, Bloom, Dust, LightRig, Studio, TableShadow } from './SceneFx.js';
import { DEV_BOMB_CONTEXT } from './devBombContext.js';
import { DEV_PLACEHOLDER_MODULES } from './devBombState.js';
import { E2eSceneHook } from './E2eSceneHook.js';
import { isTextEntryTarget, prefersReducedMotion } from './dom.js';
import { setModuleInteractionReadOnly } from '../modules/interaction.js';

/**
 * Bomb scene: the carry-case bomb on the workbench.
 *   - casing with modelled edgework (batteries, serial, ports, indicators)
 *   - square bays: the timer, the registry-driven modules, blank plates
 *   - the orbit/zoom/focus camera rig
 *   - the room (backdrop, view-locked lights, dust, bloom) and the detonation
 * Rendering only — zero game logic (R3F components are dumb renderers).
 */

/** Overview pose framing the whole case inside the 16:9 stage. */
const OVERVIEW_POSITION: [number, number, number] = [0, 0.55, 5.9];
const OVERVIEW_TARGET: [number, number, number] = [0, 0.08, 0];
/** Eye distance from a module face when focused (camera dollies to here). */
const FOCUS_DISTANCE = 1.6;
/** Zoom clamps: can't enter the case, can't lose it to a speck. */
const MIN_DISTANCE = 1.3;
const MAX_DISTANCE = 11;

function CameraRig({ slots, readOnly = false }: { slots: ModuleSlot[]; readOnly?: boolean }) {
  const controlsRef = useRef<CameraControlsImpl | null>(null);
  // Reactive subscription is correct here: focus changes are click-rate, not
  // per-frame (getState()-in-useFrame applies to tick-rate reads only).
  const activeModuleIndex = useUiStore((s) => s.activeModuleIndex);
  const skippedFirstRun = useRef(false);

  // AC1 button contract: left-drag = orbit, wheel = zoom, right/middle = NONE
  // (reserved). Story 9.4: orbit/zoom REMAIN for a read-only lounge bomb — a
  // spectator may look around; only the Defuser focus machinery below is dropped.
  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    controls.mouseButtons.left = CameraControlsImpl.ACTION.ROTATE;
    controls.mouseButtons.middle = CameraControlsImpl.ACTION.NONE;
    controls.mouseButtons.right = CameraControlsImpl.ACTION.NONE;
    controls.mouseButtons.wheel = CameraControlsImpl.ACTION.DOLLY;
  }, []);

  // Focus belongs to one bomb. The scene unmounts when its round resolves, so drop
  // it here — else this Defuser's NEXT bomb opens zoomed in on the last module.
  useEffect(() => () => useUiStore.getState().setActiveModuleIndex(null), []);

  // AC1: ESC returns to overview (clears focus; the pose effect below moves the
  // camera). Story 9.4: no focus to clear on a read-only bomb — skip the listener.
  useEffect(() => {
    if (readOnly) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (isTextEntryTarget(event.target)) return;
      useUiStore.getState().setActiveModuleIndex(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [readOnly]);

  // Camera follows the focus state (uiStore.activeModuleIndex is the single source).
  // Story 9.4: a read-only lounge bomb has NO Defuser focus controls — the camera
  // stays at the overview pose and never dollies to a module face.
  useEffect(() => {
    if (readOnly) return;
    const controls = controlsRef.current;
    if (!controls) return;
    if (!skippedFirstRun.current) {
      // Mount: camera already sits at the overview pose — nothing to animate.
      skippedFirstRun.current = true;
      if (activeModuleIndex === null) return;
    }
    const animate = !prefersReducedMotion();
    if (activeModuleIndex === null) {
      void controls.setLookAt(...OVERVIEW_POSITION, ...OVERVIEW_TARGET, animate);
      return;
    }
    const slot = slots.find((s) => s.moduleIndex === activeModuleIndex);
    if (!slot) return; // defensive: stale index after a layout shrink → no-op
    const [x, y, z] = slot.position;
    const [nx, ny, nz] = slot.normal;
    void controls.setLookAt(
      x + nx * FOCUS_DISTANCE,
      y + ny * FOCUS_DISTANCE,
      z + nz * FOCUS_DISTANCE,
      x,
      y,
      z,
      animate,
    );
  }, [activeModuleIndex, slots, readOnly]);

  return (
    <CameraControls ref={controlsRef} minDistance={MIN_DISTANCE} maxDistance={MAX_DISTANCE} smoothTime={0.22} />
  );
}

/** Opt-in FPS/ms overlay (stats.js via drei) for AC-3 verification. Off unless
 *  the URL carries `?stats` — never shown in normal play. Read once at module
 *  load; the round URL has no query string during play so this is stable. */
const SHOW_STATS =
  typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('stats');

/**
 * True when WebGL is drawn by the CPU (no GPU acceleration: a VM, a remote
 * desktop, a blocked driver, the headless e2e browser). Such a machine cannot
 * afford bloom or shadow maps, and waiting for the frame-rate monitor to find
 * that out costs it its first seconds.
 */
function isSoftwareRenderer(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  return /swiftshader|llvmpipe|software|basic render/i.test(renderer);
}

/** `?lowfx` forces the low-detail look (and `?lowfx=0` forbids it), for comparing the two. */
const LOW_FX_PARAM =
  typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('lowfx');

/** The intact bomb vanishes inside the first white frames of the blast. */
const HIDE_AFTER_MS = 70;
/** Frames between shadow sweeps (parts mount over time as fonts/modules load). */
const SHADOW_SWEEP_FRAMES = 30;

/**
 * Everything that IS the bomb, in one group: it is hidden as a whole when the
 * bomb goes off, and swept as a whole to opt its solid parts into shadows.
 */
function BombBody({
  modules,
  typesOnly,
  readOnly,
  blast,
}: {
  modules: ReadonlyArray<{ moduleId: string }>;
  typesOnly: boolean;
  readOnly: boolean;
  /** Play the detonation when one is stamped (never on the prep bomb). */
  blast: boolean;
}) {
  const context = useGameStore((s) => s.bomb?.context) ?? DEV_BOMB_CONTEXT;
  const slots = useMemo(() => computeModuleLayout(modules.length), [modules.length]);
  const blanks = useMemo(() => emptyBayIndexes(modules.length), [modules.length]);
  const group = useRef<Group>(null);
  const frame = useRef(0);

  useFrame(() => {
    const root = group.current;
    if (!root) return;
    const detonatedAt = blast ? useUiStore.getState().detonatedAt : null;
    root.visible = detonatedAt === null || performance.now() - detonatedAt < HIDE_AFTER_MS;
    if (frame.current++ % SHADOW_SWEEP_FRAMES !== 0) return;
    root.traverse((object) => {
      const mesh = object as Mesh;
      // Skip glows/decals (userData.fx) and anything see-through.
      if (!mesh.isMesh || mesh.castShadow || mesh.userData.fx) return;
      if ((mesh.material as Material | undefined)?.transparent) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    });
  });

  return (
    <>
      <group ref={group}>
        <Casing />

        {/* Active-round chrome is hidden in Preparation (Story 4.6): no committed
            BombContext (serial/batteries/indicators/ports are randomised values)
            and no running clock — the prep bomb is a value-free shell. */}
        {typesOnly ? (
          <TimerBay slot={slotFor(TIMER_SLOT)} />
        ) : (
          <>
            <Edgework context={context} />
            <TimerBay slot={slotFor(TIMER_SLOT)}>
              <TimerFace />
            </TimerBay>
            {/* Modules on the back read the clock too (The Button, Simon Says). */}
            {usesBackFace(modules.length) ? (
              <TimerRepeater position={[0, HALF_H - FRAME / 2, -DEPTH / 2 - 0.004]} />
            ) : null}
          </>
        )}

        {slots.map((slot) => (
          <ModuleBay
            key={slot.moduleIndex}
            moduleIndex={slot.moduleIndex}
            moduleId={modules[slot.moduleIndex]?.moduleId ?? 'placeholder'}
            typesOnly={typesOnly}
            readOnly={readOnly}
          />
        ))}
        {blanks.map((bay) => (
          <BlankBay key={bay} bay={bay} />
        ))}
        <TableShadow />
      </group>
      <CameraRig slots={slots} readOnly={readOnly} />
    </>
  );
}

/** A bay only needs a module *type* to lay out and tag; the live bomb's
 *  ModuleState satisfies this, and so does the prep types-only list (4.6). */
interface BombSceneProps {
  /**
   * Preparation placeholder mode (Story 4.6): bays show module TYPES with empty
   * value-free faces, and the active-round chrome (running timer, strike
   * lights, the BombContext edgework) is hidden — there is no committed bomb yet.
   */
  typesOnly?: boolean;
  /** Prep slot source (types only). Required when `typesOnly`; ignored otherwise. */
  modules?: ReadonlyArray<{ moduleId: string }>;
  /**
   * Read-only mirror mode (Story 9.4 Spectator Lounge): render the active team's
   * bomb with ZERO interaction — module gestures no-op and the Defuser
   * camera-focus controls are disabled (orbit/zoom remain). Defaults false (the
   * Defuser's interactive bomb is unchanged).
   */
  readOnly?: boolean;
}

export default function BombScene({
  typesOnly = false,
  modules: prepModules,
  readOnly = false,
}: BombSceneProps = {}) {
  // Story 9.4: gate the two module-interaction chokepoints for this scene. A client
  // renders exactly one BombScene at a time, so the module-level flag is
  // unambiguous. Reset on unmount so a later interactive bomb is never left locked.
  useEffect(() => {
    setModuleInteractionReadOnly(readOnly);
    return () => setModuleInteractionReadOnly(false);
  }, [readOnly]);

  // Reactive (non-per-frame) read: the layout follows the bomb snapshot when one
  // exists, else the dev-harness placeholders. In prep the slot source is the
  // explicit config-derived list (no store bomb).
  const liveModules = useGameStore((s) => s.bomb?.modules) ?? DEV_PLACEHOLDER_MODULES;
  const modules: ReadonlyArray<{ moduleId: string }> = typesOnly ? (prepModules ?? []) : liveModules;

  // The prep bomb is a shell: it never blows up, whatever the last round did.
  const detonatedAt = useUiStore((s) => (typesOnly ? null : s.detonatedAt));
  const reducedMotion = detonatedAt !== null && prefersReducedMotion();

  // Bloom, shadow maps and retina resolution are the expensive part. A machine
  // drawing on the CPU starts without them; one that cannot hold the frame rate
  // drops them once and keeps them off.
  const [lowDetail, setLowDetail] = useState(LOW_FX_PARAM !== null && LOW_FX_PARAM !== '0');
  const allowLowDetail = LOW_FX_PARAM !== '0';

  return (
    <div
      className="relative h-full w-full"
      style={detonatedAt !== null && !reducedMotion ? { animation: 'bomb-shake 0.7s ease-out' } : undefined}
    >
      <Canvas
        // PCF: what three renders for the default "soft" too, minus its deprecation warning.
        shadows="percentage"
        dpr={lowDetail ? 1 : [1, 2]}
        camera={{ position: OVERVIEW_POSITION, fov: 45, near: 0.1, far: 80 }}
        onCreated={({ gl }) => {
          if (allowLowDetail && isSoftwareRenderer(gl.getContext())) setLowDetail(true);
        }}
      >
        {allowLowDetail ? <PerformanceMonitor onDecline={() => setLowDetail(true)} /> : null}
        <Backdrop />
        <Studio />
        <LightRig shadows={!lowDetail} />
        <BombBody modules={modules} typesOnly={typesOnly} readOnly={readOnly} blast={!typesOnly} />
        <Dust />
        {detonatedAt !== null ? <Explosion key={detonatedAt} startedAt={detonatedAt} /> : null}
        {lowDetail ? null : <Bloom />}

        {/* AC-3 verification aid: live FPS/ms panel, opt-in via ?stats (dev only). */}
        {SHOW_STATS && <Stats />}

        {/* e2e projection hook (TD-6) — dev builds only, registration not logic. */}
        {import.meta.env.DEV ? <E2eSceneHook /> : null}
      </Canvas>

      {/* The white-out of the blast, over the canvas. */}
      {detonatedAt !== null ? (
        <div
          key={detonatedAt}
          data-testid="bomb-blast-flash"
          className="pointer-events-none absolute inset-0 bg-white"
          style={{ animation: `bomb-flash ${reducedMotion ? 0.2 : 0.3}s ease-out forwards` }}
        />
      ) : null}
    </div>
  );
}

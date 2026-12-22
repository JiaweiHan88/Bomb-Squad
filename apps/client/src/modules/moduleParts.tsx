import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group, Material, SpriteMaterial } from 'three';
import type { ModuleState } from '@bomb-squad/shared';
import { useGameStore } from '../store/gameStore.js';
import { moduleClickHandlers } from './interaction.js';
import { hash01 } from '../scenes/dims.js';
import { G, M, hdr } from '../scenes/materials.js';
import { Glow, Tube, hoverCursor } from '../scenes/parts.js';

/** Shared pieces for the module faces: store access and the cuttable wire. Rendering only. */

type Vec3 = [number, number, number];

/** This module's envelope from the store, or null when the slot holds another module. */
export function useModuleState<S>(moduleIndex: number, moduleId: string): ModuleState<S> | null {
  return useGameStore((s) => {
    const mod = s.bomb?.modules[moduleIndex];
    return mod?.moduleId === moduleId ? (mod as ModuleState<S>) : null;
  });
}

export const isSolved = (moduleIndex: number): boolean =>
  useGameStore.getState().bomb?.modules[moduleIndex]?.status === 'solved';

const SPARK = hdr('#FFE9A6', 4);
const SNAP_S = 0.5;

interface WirePaths {
  mid: Vec3;
  whole: Vec3[];
  /** Severed halves, each relative to its own terminal (the pivot it whips around). */
  stubs: Array<{ pivot: Vec3; points: Vec3[]; tip: Vec3[] }>;
  angle: number;
  length: number;
}

/** A slack wire between two terminals, plus its two severed halves. */
function wirePaths(from: Vec3, to: Vec3, seed: number, lift: number): WirePaths {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const length = Math.hypot(dx, dy) || 1;
  const px = -dy / length;
  const py = dx / length;
  const mid: Vec3 = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, 0];
  const n = (k: number) => hash01(seed, k) - 0.5;
  /** Point at fraction t along the run, pushed `w` sideways and `z` off the face. */
  const at = (t: number, w: number, z: number, origin: Vec3): Vec3 => [
    from[0] + dx * t + px * w - origin[0],
    from[1] + dy * t + py * w - origin[1],
    from[2] + (to[2] - from[2]) * t + z - origin[2],
  ];
  const whole = [
    at(0, 0, 0, mid),
    at(0.1, n(1) * 0.016, lift * 0.55, mid),
    at(0.34, n(2) * 0.034, lift + n(3) * 0.012, mid),
    at(0.66, n(4) * 0.034, lift + n(5) * 0.012, mid),
    at(0.9, n(6) * 0.016, lift * 0.55, mid),
    at(1, 0, 0, mid),
  ];
  const stub = (points: Vec3[]) => {
    const a = points[points.length - 2];
    const b = points[points.length - 1];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;
    const k = 0.024 / d;
    const tip: Vec3[] = [b, [b[0] + (b[0] - a[0]) * k, b[1] + (b[1] - a[1]) * k, b[2] + (b[2] - a[2]) * k]];
    return { points, tip };
  };
  const end: Vec3 = [to[0], to[1], to[2]];
  return {
    mid,
    whole,
    angle: Math.atan2(dy, dx),
    length,
    stubs: [
      {
        pivot: [from[0] - mid[0], from[1] - mid[1], from[2]],
        ...stub([
          at(0, 0, 0, from),
          at(0.1, n(1) * 0.016, lift * 0.55, from),
          at(0.25, n(2) * 0.03 - 0.014, lift + 0.03, from),
          at(0.38, -0.036 + n(7) * 0.02, lift + 0.07, from),
        ]),
      },
      {
        pivot: [to[0] - mid[0], to[1] - mid[1], to[2]],
        ...stub([
          at(1, 0, 0, end),
          at(0.9, n(6) * 0.016, lift * 0.55, end),
          at(0.75, n(4) * 0.03 + 0.014, lift + 0.028, end),
          at(0.62, 0.034 + n(8) * 0.02, lift + 0.064, end),
        ]),
      },
    ],
  };
}

/**
 * A wire you can cut: a slack tube between two terminals. Severed, it becomes
 * two curled stubs with bare copper ends; the cut itself throws a spark and
 * the stubs whip for a moment. Click anywhere along the run (a fat invisible
 * hit box follows it) to cut.
 */
export function CuttableWire({
  name,
  from,
  to,
  seed,
  material,
  severed,
  onCut,
  radius = 0.017,
  lift = 0.03,
}: {
  name: string;
  from: Vec3;
  to: Vec3;
  seed: number;
  material: Material;
  severed: boolean;
  onCut: () => void;
  radius?: number;
  lift?: number;
}) {
  const paths = useMemo(
    () => wirePaths(from, to, seed, lift),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [from[0], from[1], from[2], to[0], to[1], to[2], seed, lift],
  );
  const latest = useRef(onCut);
  latest.current = onCut;
  const handlers = useMemo(() => moduleClickHandlers(() => latest.current()), []);

  // Snap animation: only for a cut that happens while mounted — a wire that
  // arrives already severed (snapshot, panel change) just rests.
  const was = useRef(severed);
  const snap = useRef(0);
  if (severed && !was.current) snap.current = SNAP_S;
  was.current = severed;
  const stubRefs = useRef<Array<Group | null>>([]);
  const spark = useRef<SpriteMaterial | null>(null);

  useFrame((_, delta) => {
    if (snap.current <= 0 && !spark.current?.opacity) return;
    snap.current = Math.max(0, snap.current - delta);
    const age = SNAP_S - snap.current;
    const whip = snap.current > 0 ? Math.exp(-age * 9) * Math.cos(age * 34) * 0.3 : 0;
    stubRefs.current.forEach((stub, i) => {
      if (stub) stub.rotation.z = (i === 0 ? 1 : -1) * whip;
    });
    if (spark.current) spark.current.opacity = Math.max(0, 1 - age / 0.14);
  });

  return (
    <group position={paths.mid} {...handlers} {...hoverCursor}>
      {/* Fat hit box along the run so a thin wire is easy to click. It carries the
          wire's name: its local +x runs along the wire from `from` to `to`, which
          is what the e2e specs' along-the-wire click offsets rely on. */}
      <mesh name={name} position={[0, 0, from[2] + lift * 0.6]} rotation={[0, 0, paths.angle]}>
        <boxGeometry args={[paths.length, 0.075, 0.09]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      {severed ? (
        <>
          {paths.stubs.map((stub, i) => (
            <group
              key={i}
              position={stub.pivot}
              ref={(g) => {
                stubRefs.current[i] = g;
              }}
            >
              <Tube points={stub.points} radius={radius} material={material} segments={14} />
              <Tube points={stub.tip} radius={radius * 0.5} material={M.copper} segments={2} radial={6} />
            </group>
          ))}
          <Glow
            color={SPARK}
            size={0.28}
            opacity={0}
            position={[0, 0, from[2] + lift + 0.05]}
            materialRef={(m) => {
              spark.current = m;
            }}
          />
        </>
      ) : (
        <Tube points={paths.whole} radius={radius} material={material} />
      )}
    </group>
  );
}

/** Brass screw terminal on a plastic block — where a wire lands. */
export function Terminal({ position, along = 'x' }: { position: Vec3; along?: 'x' | 'y' }) {
  return (
    <group position={position} rotation={[0, 0, along === 'x' ? 0 : Math.PI / 2]}>
      <mesh geometry={G.box} material={M.plastic} scale={[0.085, 0.075, 0.044]} position={[0, 0, 0.022]} />
      <mesh geometry={G.cyl} material={M.brass} scale={[0.022, 0.022, 0.012]} position={[0, 0, 0.048]} />
      <mesh geometry={G.box} material={M.rubber} scale={[0.034, 0.006, 0.002]} position={[0, 0, 0.0545]} rotation={[0, 0, 0.5]} />
    </group>
  );
}

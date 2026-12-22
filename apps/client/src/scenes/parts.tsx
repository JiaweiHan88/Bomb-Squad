import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import {
  AdditiveBlending,
  CatmullRomCurve3,
  Color,
  Shape,
  ShapeGeometry,
  TubeGeometry,
  Vector3,
  type Group,
  type Material,
  type MeshStandardMaterial,
  type SpriteMaterial,
} from 'three';
import { moduleClickHandlers } from '../modules/interaction.js';
import { FONT_MONO, G, M, glowMap } from './materials.js';

/** Shared building blocks for the bomb and its modules. Rendering only. */

type Vec3 = [number, number, number];

const setCursor = (cursor: string) => {
  document.body.style.cursor = cursor;
};
/** Pointer-cursor affordance for anything clickable on the bomb. */
export const hoverCursor = {
  onPointerOver: (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    setCursor('pointer');
  },
  onPointerOut: () => setCursor('auto'),
};

/** Slotted screw head lying on the bay face (axis +z). */
export function Screw({
  position,
  r = 0.02,
  turn = 0,
  material = M.steel,
}: {
  position: Vec3;
  r?: number;
  turn?: number;
  material?: Material;
}) {
  return (
    <group position={position} rotation={[0, 0, turn]}>
      <mesh geometry={G.cyl} material={material} scale={[r, r, 0.014]} />
      <mesh geometry={G.box} material={M.rubber} scale={[r * 1.5, r * 0.26, 0.004]} position={[0, 0, 0.0065]} />
    </group>
  );
}

/** Hex bolt head (axis +z). */
export function Bolt({ position, r = 0.03, material = M.darkSteel }: { position: Vec3; r?: number; material?: Material }) {
  return (
    <group position={position}>
      <mesh geometry={G.hex} material={material} scale={[r, r, 0.03]} />
      <mesh geometry={G.cyl} material={M.steel} scale={[r * 0.45, r * 0.45, 0.036]} />
    </group>
  );
}

/** Opts a decorative object out of pointer events. */
const NO_RAYCAST = () => null;

/**
 * Additive halo sprite. Sits a little in front of its light so the bay face
 * behind it does not clip half of the quad.
 */
export function Glow({
  color,
  size,
  opacity = 0.6,
  position = [0, 0, 0.03],
  materialRef,
}: {
  color: string | Color;
  size: number;
  opacity?: number;
  position?: Vec3;
  materialRef?: (material: SpriteMaterial | null) => void;
}) {
  return (
    // Never a click target: a glow is larger than the part it belongs to (and may
    // be invisible), so it would otherwise swallow clicks meant for a neighbour —
    // a cut wire's spark sat in front of the next wire and made it uncuttable.
    <sprite position={position} scale={[size, size, 1]} userData={{ fx: true }} raycast={NO_RAYCAST}>
      <spriteMaterial
        ref={materialRef}
        map={glowMap}
        color={color}
        opacity={opacity}
        transparent
        depthWrite={false}
        blending={AdditiveBlending}
        toneMapped={false}
      />
    </sprite>
  );
}

/**
 * LED: steel collar + coloured dome. `on` lights it (emissive past 1.0 so the
 * bloom pass picks it up) and adds a halo. Pass `materialRef` / `glowRef` to
 * animate it per frame instead.
 */
export function Led({
  position,
  color,
  on,
  r = 0.022,
  gain = 3,
  halo = 5,
  materialRef,
  glowRef,
}: {
  position: Vec3;
  color: string;
  on: boolean;
  r?: number;
  gain?: number;
  halo?: number;
  materialRef?: (material: MeshStandardMaterial | null) => void;
  glowRef?: (material: SpriteMaterial | null) => void;
}) {
  return (
    <group position={position}>
      <mesh geometry={G.cyl} material={M.darkSteel} scale={[r * 1.45, r * 1.45, 0.012]} />
      <mesh geometry={G.dome} scale={[r, r, r * 0.85]} position={[0, 0, 0.004]}>
        <meshStandardMaterial
          ref={materialRef}
          color={on ? color : '#1A1B1E'}
          emissive={color}
          emissiveIntensity={on ? gain : 0.05}
          roughness={0.25}
        />
      </mesh>
      {on || glowRef ? (
        <Glow color={color} size={r * halo * 2} opacity={on ? 0.36 : 0} materialRef={glowRef} position={[0, 0, r + 0.02]} />
      ) : null}
    </group>
  );
}

/**
 * A clickable key that sinks on press and springs back. `onPress` runs through
 * the shared click primitive (primary button, drag-tolerant, read-only aware).
 * `held` keeps it down (latched keys).
 */
export function Push({
  name,
  position,
  onPress,
  travel = 0.012,
  held = false,
  children,
}: {
  name?: string;
  position: Vec3;
  onPress: () => void;
  travel?: number;
  held?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<Group>(null);
  const kick = useRef(0);
  const latest = useRef(onPress);
  latest.current = onPress;
  const handlers = useMemo(
    () =>
      moduleClickHandlers(() => {
        kick.current = 1;
        latest.current();
      }),
    [],
  );
  const baseZ = position[2];
  useFrame((_, delta) => {
    const group = ref.current;
    if (!group) return;
    if (kick.current > 0) kick.current = Math.max(0, kick.current - delta / 0.16);
    const depth = Math.max(kick.current, held ? 0.7 : 0);
    group.position.z = baseZ - travel * depth;
  });
  return (
    <group ref={ref} name={name} position={position} {...handlers} {...hoverCursor}>
      {children}
    </group>
  );
}

/** Flat label printed on a part. */
export function Label({
  children,
  size,
  color = '#16151A',
  position = [0, 0, 0],
  font = FONT_MONO,
  maxWidth,
  spacing = 0,
  rotation,
  anchorX = 'center',
}: {
  children: string;
  size: number;
  color?: string | Color;
  position?: Vec3;
  font?: string;
  maxWidth?: number;
  spacing?: number;
  rotation?: Vec3;
  anchorX?: 'center' | 'left' | 'right';
}) {
  return (
    <Text
      font={font}
      fontSize={size}
      color={color as string}
      anchorX={anchorX}
      anchorY="middle"
      position={position}
      rotation={rotation}
      maxWidth={maxWidth}
      textAlign="center"
      letterSpacing={spacing}
      userData={{ fx: true }}
    >
      {children}
    </Text>
  );
}

/** Self-lit display text (HDR colour → blooms). */
export function GlowLabel({
  children,
  size,
  color,
  position = [0, 0, 0],
  font = FONT_MONO,
  spacing = 0,
  anchorX = 'center',
  opacity = 1,
}: {
  children: string;
  size: number;
  color: Color;
  position?: Vec3;
  font?: string;
  spacing?: number;
  anchorX?: 'center' | 'left' | 'right';
  opacity?: number;
}) {
  return (
    <Text
      font={font}
      fontSize={size}
      anchorX={anchorX}
      anchorY="middle"
      position={position}
      letterSpacing={spacing}
      userData={{ fx: true }}
    >
      <meshBasicMaterial color={color} toneMapped={false} transparent opacity={opacity} />
      {children}
    </Text>
  );
}

/** Recessed glass display window with a steel surround. */
export function Screen({
  position,
  size,
  tint = '#06110C',
  children,
}: {
  position: Vec3;
  size: [number, number];
  tint?: string;
  children?: ReactNode;
}) {
  const [w, h] = size;
  return (
    <group position={position}>
      <mesh geometry={G.box} material={M.darkSteel} scale={[w + 0.04, h + 0.04, 0.024]} position={[0, 0, 0.012]} />
      <mesh geometry={G.box} scale={[w, h, 0.004]} position={[0, 0, 0.0255]}>
        <meshStandardMaterial color={tint} roughness={0.14} metalness={0.5} />
      </mesh>
      <group position={[0, 0, 0.03]}>{children}</group>
    </group>
  );
}

/** Tube along a smooth curve through `points` — wires, springs, cables. */
export function Tube({
  points,
  radius,
  material,
  segments = 28,
  radial = 10,
}: {
  points: ReadonlyArray<Vec3>;
  radius: number;
  material: Material;
  segments?: number;
  radial?: number;
}) {
  const key = points.map((p) => p.map((n) => n.toFixed(4)).join(',')).join(';');
  const geometry = useMemo(
    () =>
      new TubeGeometry(
        new CatmullRomCurve3(points.map((p) => new Vector3(p[0], p[1], p[2])), false, 'catmullrom', 0.5),
        segments,
        radius,
        radial,
        false,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, radius, segments, radial],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={material} />;
}

function regularShape(points: ReadonlyArray<[number, number]>): ShapeGeometry {
  const shape = new Shape();
  points.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)));
  shape.closePath();
  return new ShapeGeometry(shape);
}

/** Unit triangle pointing +y, centred, 1 unit tall. */
export const TRIANGLE = regularShape([
  [0, 0.5],
  [0.55, -0.42],
  [-0.55, -0.42],
]);

/** Unit five-point star, ~1 unit across. */
export const STAR = regularShape(
  Array.from({ length: 10 }, (_, i): [number, number] => {
    const radius = i % 2 === 0 ? 0.5 : 0.2;
    const angle = Math.PI / 2 + (i * Math.PI) / 5;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius];
  }),
);

const ARROW_TURN: Record<'up' | 'down' | 'left' | 'right', number> = {
  up: 0,
  left: Math.PI / 2,
  down: Math.PI,
  right: -Math.PI / 2,
};

/** Printed arrow glyph (geometry, not a font — the WebGL font lacks some glyphs). */
export function Arrow({
  direction,
  size,
  position = [0, 0, 0],
  material = M.ink,
}: {
  direction: 'up' | 'down' | 'left' | 'right';
  size: number;
  position?: Vec3;
  material?: Material;
}) {
  return (
    <mesh
      geometry={TRIANGLE}
      material={material}
      position={position}
      rotation={[0, 0, ARROW_TURN[direction]]}
      scale={[size, size, 1]}
      userData={{ fx: true }}
    />
  );
}

/** Row/column of small stage lamps (lit = completed stages). */
export function StageLamps({
  count,
  lit,
  position,
  step,
  vertical = true,
  name,
}: {
  count: number;
  lit: number;
  position: Vec3;
  step: number;
  vertical?: boolean;
  name?: (stage: number) => string;
}) {
  return (
    <group position={position}>
      {Array.from({ length: count }, (_, i) => {
        // Stage 1 at the bottom of a column / left of a row.
        const offset = (i - (count - 1) / 2) * step;
        const on = i < lit;
        return (
          <group key={i} name={name?.(i + 1)} position={vertical ? [0, offset, 0] : [offset, 0, 0]}>
            <mesh geometry={G.box} material={M.darkSteel} scale={[0.07, 0.05, 0.016]} position={[0, 0, 0.008]} />
            <mesh geometry={G.box} scale={[0.05, 0.03, 0.008]} position={[0, 0, 0.019]}>
              <meshStandardMaterial
                color={on ? '#5BFF8A' : '#18221B'}
                emissive="#35FF6E"
                emissiveIntensity={on ? 2.6 : 0.04}
                roughness={0.3}
              />
            </mesh>
            {on ? <Glow color="#35FF6E" size={0.16} opacity={0.4} /> : null}
          </group>
        );
      })}
    </group>
  );
}

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  Vector3,
  type InstancedMesh,
  type Mesh,
  type MeshBasicMaterial,
  type PointLight,
  type Points,
  type PointsMaterial,
  type Sprite,
} from 'three';
import { hash01 } from './dims.js';
import { G, glowMap, puffMap } from './materials.js';

/**
 * Detonation: a white-hot core flash, an expanding shockwave ring, a fireball
 * of billowing puffs that cool from white to deep red, a shower of sparks,
 * tumbling casing debris, then smoke. Everything is derived from the time since
 * `explodedAt`, so it plays identically every time and needs no per-particle
 * state beyond the arrays built at mount. Mounted by the scene, keyed by the
 * detonation timestamp, only once the bomb has gone off.
 */

const FIRE_COUNT = 20;
const SMOKE_COUNT = 14;
const SPARK_COUNT = 340;
const DEBRIS_COUNT = 90;
const GRAVITY = 7.5;

/** Seeded unit vector, biased a little upward and toward the viewer. */
function direction(i: number, salt: number, out: Vector3): Vector3 {
  const u = hash01(i, salt, 1) * 2 - 1;
  const phi = hash01(i, salt, 2) * Math.PI * 2;
  const s = Math.sqrt(1 - u * u);
  return out.set(s * Math.cos(phi), u * 0.8 + 0.2, s * Math.sin(phi)).normalize();
}

interface Puff {
  dir: Vector3;
  speed: number;
  delay: number;
  life: number;
  from: number;
  to: number;
  spin: number;
}

const makePuffs = (count: number, salt: number, speed: [number, number], life: [number, number], size: [number, number]): Puff[] =>
  Array.from({ length: count }, (_, i) => ({
    dir: direction(i, salt, new Vector3()),
    speed: speed[0] + hash01(i, salt, 3) * (speed[1] - speed[0]),
    delay: hash01(i, salt, 4) * 0.14,
    life: life[0] + hash01(i, salt, 5) * (life[1] - life[0]),
    from: size[0] * (0.7 + hash01(i, salt, 6) * 0.6),
    to: size[1] * (0.7 + hash01(i, salt, 7) * 0.6),
    spin: (hash01(i, salt, 8) - 0.5) * 2.4,
  }));

/** Fireball colour over a puff's life (linear, HDR): white-hot → orange → ember. */
const RAMP: ReadonlyArray<readonly [number, number, number, number]> = [
  [0, 3, 2.5, 1.5],
  [0.15, 2.8, 1.2, 0.22],
  [0.5, 1.4, 0.36, 0.06],
  [1, 0.2, 0.05, 0.02],
];
function ramp(age: number, out: Color): void {
  for (let i = 1; i < RAMP.length; i++) {
    const [t1, r1, g1, b1] = RAMP[i];
    if (age <= t1) {
      const [t0, r0, g0, b0] = RAMP[i - 1];
      const k = (age - t0) / (t1 - t0);
      out.setRGB(r0 + (r1 - r0) * k, g0 + (g1 - g0) * k, b0 + (b1 - b0) * k);
      return;
    }
  }
  out.setRGB(0.25, 0.06, 0.03);
}

const DEBRIS_TINTS = ['#D9981A', '#D9981A', '#C4861A', '#3A3D43', '#3A3D43', '#7B7F87', '#1B1C20'];
const easeOut = (t: number) => 1 - (1 - t) * (1 - t) * (1 - t);
/** Distance travelled under drag: fast at first, coasting to a stop. */
const coast = (t: number, k: number) => (1 - Math.exp(-k * t)) / k;

export function Explosion({ startedAt }: { startedAt: number }) {
  const fire = useMemo(() => makePuffs(FIRE_COUNT, 11, [1.6, 4.4], [0.9, 1.7], [0.8, 3.8]), []);
  const smoke = useMemo(() => makePuffs(SMOKE_COUNT, 29, [0.8, 2.2], [2.4, 3.6], [1.4, 5]), []);
  const sparks = useMemo(() => {
    const velocity = new Float32Array(SPARK_COUNT * 3);
    const v = new Vector3();
    for (let i = 0; i < SPARK_COUNT; i++) {
      direction(i, 47, v).multiplyScalar(3 + hash01(i, 47, 9) * 10);
      velocity.set([v.x, v.y, v.z], i * 3);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(SPARK_COUNT * 3), 3));
    return { velocity, geometry };
  }, []);
  const debris = useMemo(
    () =>
      Array.from({ length: DEBRIS_COUNT }, (_, i) => ({
        velocity: direction(i, 61, new Vector3()).multiplyScalar(2.2 + hash01(i, 61, 9) * 6.5),
        axis: direction(i, 67, new Vector3()),
        spin: 3 + hash01(i, 61, 10) * 14,
        scale: new Vector3(0.06 + hash01(i, 61, 11) * 0.3, 0.04 + hash01(i, 61, 12) * 0.22, 0.02 + hash01(i, 61, 13) * 0.07),
        origin: new Vector3((hash01(i, 61, 14) - 0.5) * 2.6, (hash01(i, 61, 15) - 0.5) * 1.8, (hash01(i, 61, 16) - 0.5) * 1),
        tint: DEBRIS_TINTS[Math.floor(hash01(i, 61, 17) * DEBRIS_TINTS.length)],
      })),
    [],
  );
  const debrisMaterial = useMemo(() => new MeshStandardMaterial({ roughness: 0.55, metalness: 0.5 }), []);

  const fireRefs = useRef<Array<Sprite | null>>([]);
  const smokeRefs = useRef<Array<Sprite | null>>([]);
  const points = useRef<Points>(null);
  const instances = useRef<InstancedMesh>(null);
  const ring = useRef<Mesh>(null);
  const core = useRef<Sprite>(null);
  const light = useRef<PointLight>(null);
  const dummy = useMemo(() => new Object3D(), []);
  const turn = useMemo(() => new Quaternion(), []);

  useEffect(() => {
    const mesh = instances.current;
    if (!mesh) return;
    const colour = new Color();
    debris.forEach((piece, i) => mesh.setColorAt(i, colour.set(piece.tint)));
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [debris]);
  useEffect(
    () => () => {
      sparks.geometry.dispose();
      debrisMaterial.dispose();
    },
    [sparks, debrisMaterial],
  );

  useFrame(({ camera }) => {
    // DEV: `window.__DEV_BLAST_T = 0.4` freezes the blast at that second, to inspect a single frame.
    const frozen = import.meta.env.DEV ? (window as { __DEV_BLAST_T?: number }).__DEV_BLAST_T : undefined;
    const t = frozen ?? (performance.now() - startedAt) / 1000;

    // Core flash + light burst.
    if (core.current) {
      const k = Math.min(1, t / 0.3);
      core.current.scale.setScalar(2 + easeOut(k) * 7);
      core.current.material.opacity = Math.max(0, 1 - k);
    }
    if (light.current) light.current.intensity = 900 * Math.exp(-t * 6);

    // Shockwave ring, always facing the viewer.
    if (ring.current) {
      const k = Math.min(1, t / 0.6);
      ring.current.quaternion.copy(camera.quaternion);
      ring.current.scale.setScalar(0.3 + easeOut(k) * 13);
      (ring.current.material as MeshBasicMaterial).opacity = (1 - k) * (1 - k) * 0.7;
      ring.current.visible = k < 1;
    }

    fire.forEach((puff, i) => {
      const sprite = fireRefs.current[i];
      if (!sprite) return;
      const age = (t - puff.delay) / puff.life;
      sprite.visible = age > 0 && age < 1;
      if (!sprite.visible) return;
      const out = easeOut(age);
      sprite.position.copy(puff.dir).multiplyScalar(puff.speed * out * 0.75);
      sprite.scale.setScalar(puff.from + (puff.to - puff.from) * out);
      sprite.material.rotation = puff.spin * age;
      ramp(age, sprite.material.color);
      sprite.material.opacity = Math.pow(1 - age, 1.2) * 0.8;
    });

    smoke.forEach((puff, i) => {
      const sprite = smokeRefs.current[i];
      if (!sprite) return;
      const age = (t - 0.18 - puff.delay) / puff.life;
      sprite.visible = age > 0 && age < 1;
      if (!sprite.visible) return;
      const out = easeOut(age);
      sprite.position.copy(puff.dir).multiplyScalar(puff.speed * out);
      sprite.position.y += age * 1.4;
      sprite.scale.setScalar(puff.from + (puff.to - puff.from) * out);
      sprite.material.rotation = puff.spin * age;
      sprite.material.opacity = Math.sin(Math.min(1, age * 4) * Math.PI * 0.5) * (1 - age) * 0.7;
    });

    // Sparks: drag + gravity, all fading together.
    const cloud = points.current;
    if (cloud) {
      const alive = t < 1.9;
      cloud.visible = alive;
      if (alive) {
        const position = sparks.geometry.getAttribute('position') as BufferAttribute;
        const reach = coast(t, 1.5);
        const drop = 0.5 * GRAVITY * t * t * 0.55;
        for (let i = 0; i < SPARK_COUNT; i++) {
          position.setXYZ(i, sparks.velocity[i * 3] * reach, sparks.velocity[i * 3 + 1] * reach - drop, sparks.velocity[i * 3 + 2] * reach);
        }
        position.needsUpdate = true;
        (cloud.material as PointsMaterial).opacity = Math.max(0, 1 - t / 1.9);
      }
    }

    // Casing debris tumbling away.
    const mesh = instances.current;
    if (mesh) {
      const alive = t < 4;
      mesh.visible = alive;
      if (alive) {
        const reach = coast(t, 0.9);
        const drop = 0.5 * GRAVITY * t * t;
        debris.forEach((piece, i) => {
          dummy.position.copy(piece.velocity).multiplyScalar(reach).add(piece.origin);
          dummy.position.y -= drop;
          dummy.quaternion.copy(turn.setFromAxisAngle(piece.axis, piece.spin * t));
          dummy.scale.copy(piece.scale);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
        });
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
  });

  return (
    <group>
      <pointLight ref={light} color="#FFA040" intensity={900} decay={2} />
      <sprite ref={core} scale={[2, 2, 1]}>
        <spriteMaterial map={glowMap} color={[4, 3.4, 2.4]} transparent depthWrite={false} depthTest={false} blending={AdditiveBlending} toneMapped={false} />
      </sprite>
      <mesh ref={ring}>
        <ringGeometry args={[0.86, 1, 96]} />
        <meshBasicMaterial color={[3.2, 2.1, 1.1]} transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
      </mesh>
      {smoke.map((_, i) => (
        <sprite
          key={i}
          visible={false}
          ref={(s) => {
            smokeRefs.current[i] = s;
          }}
        >
          <spriteMaterial map={puffMap} color="#2E2823" transparent depthWrite={false} />
        </sprite>
      ))}
      {fire.map((_, i) => (
        <sprite
          key={i}
          visible={false}
          ref={(s) => {
            fireRefs.current[i] = s;
          }}
        >
          <spriteMaterial map={puffMap} transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
        </sprite>
      ))}
      <points ref={points} geometry={sparks.geometry} frustumCulled={false}>
        <pointsMaterial
          map={glowMap}
          color={[5, 2.2, 0.5]}
          size={0.11}
          sizeAttenuation
          transparent
          depthWrite={false}
          blending={AdditiveBlending}
          toneMapped={false}
        />
      </points>
      <instancedMesh ref={instances} args={[G.box, debrisMaterial, DEBRIS_COUNT]} frustumCulled={false} />
    </group>
  );
}

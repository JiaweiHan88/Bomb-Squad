import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  HalfFloatType,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type DirectionalLight,
  type MeshBasicMaterial,
  type Points,
  type Texture,
} from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { prefersReducedMotion } from './dom.js';
import { HALF_H, hash01 } from './dims.js';
import { glowMap } from './materials.js';

/**
 * The room around the bomb: studio reflections, view-locked lights, the
 * photographic backdrop with its contact shadow, dust in the lamp light, and
 * the bloom pass. Rendering only — nothing here reads game state.
 */

const BACKDROP_URL = '/scene/backdrop.webp';

/**
 * Reflections for the metal, built in-scene (no HDRI download): the warm lamp
 * overhead, teal consoles to the right, a soft cool fill to the left.
 */
export function Studio() {
  return (
    <Environment resolution={256} frames={1}>
      <color attach="background" args={['#23262B']} />
      <Lightformer form="rect" intensity={6} color="#FFC78A" position={[0, 7, 1]} target={[0, 0, 0]} scale={[9, 5, 1]} />
      <Lightformer form="rect" intensity={3} color="#3FD3E0" position={[8, 1, -3]} target={[0, 0, 0]} scale={[5, 4, 1]} />
      <Lightformer form="rect" intensity={1.4} color="#DDE6FF" position={[-8, 0.5, 4]} target={[0, 0, 0]} scale={[4, 6, 1]} />
      <Lightformer form="rect" intensity={0.5} color="#8A93A0" position={[0, -2, 9]} target={[0, 0, 0]} scale={[12, 3, 1]} />
    </Environment>
  );
}

/**
 * Lights locked to the VIEW, not the world: the room backdrop never moves, so
 * orbiting reads as turning the bomb in your hands under a fixed lamp. The key
 * light (warm, from the lamp above) casts the shadows; a teal rim matches the
 * consoles on the right of the backdrop.
 */
const KEY_OFFSET = new Vector3(-2.6, 6.2, 5).normalize().multiplyScalar(9);
const RIM_OFFSET = new Vector3(5.5, 1.2, -4.5).normalize().multiplyScalar(9);
const FILL_OFFSET = new Vector3(1.5, -1.5, 6).normalize().multiplyScalar(9);

export function LightRig({ shadows = true }: { shadows?: boolean }) {
  const key = useRef<DirectionalLight>(null);
  const rim = useRef<DirectionalLight>(null);
  const fill = useRef<DirectionalLight>(null);
  useFrame(({ camera, scene }) => {
    key.current?.position.copy(KEY_OFFSET).applyQuaternion(camera.quaternion);
    rim.current?.position.copy(RIM_OFFSET).applyQuaternion(camera.quaternion);
    fill.current?.position.copy(FILL_OFFSET).applyQuaternion(camera.quaternion);
    // Reflections follow the view too (yaw only — the lamp stays overhead).
    scene.environmentRotation.y = Math.atan2(camera.position.x, camera.position.z);
  });
  return (
    <>
      <hemisphereLight args={['#FFE9CC', '#1C2528', 0.8]} />
      <directionalLight
        ref={key}
        color="#FFDCB0"
        intensity={2.5}
        castShadow={shadows}
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.012}
        shadow-camera-left={-2.9}
        shadow-camera-right={2.9}
        shadow-camera-top={2.9}
        shadow-camera-bottom={-2.9}
        shadow-camera-near={2}
        shadow-camera-far={18}
      />
      <directionalLight ref={rim} color="#4FD8E4" intensity={1.7} />
      <directionalLight ref={fill} color="#A8B8FF" intensity={0.45} />
    </>
  );
}

/** The room photo as the scene background, softened like a shallow depth of field. */
export function Backdrop() {
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  const texture = useRef<Texture | null>(null);

  useEffect(() => {
    // Until the photo decodes (and if it fails to load) the room is plain dark.
    const plain = new Color('#08090B');
    scene.background = plain;
    let cancelled = false;
    const image = new Image();
    image.onload = () => {
      if (cancelled) return;
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const g = canvas.getContext('2d');
      if (!g) return;
      g.filter = 'blur(2.2px)';
      g.drawImage(image, 0, 0);
      const map = new CanvasTexture(canvas);
      map.colorSpace = SRGBColorSpace;
      texture.current?.dispose();
      texture.current = map;
      scene.background = map;
      scene.backgroundIntensity = 0.82;
      invalidate();
    };
    image.src = BACKDROP_URL;
    return () => {
      cancelled = true;
      scene.background = plain;
    };
  }, [scene, invalidate]);

  useEffect(
    () => () => {
      texture.current?.dispose();
      scene.background = null;
    },
    [scene],
  );
  return null;
}

/**
 * Contact shadow on the backdrop's table. Only believable from the resting
 * front view, so it fades as the bomb is turned or pulled close ("picked up").
 */
const shadowMap = (() => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d');
  if (g) {
    const grad = g.createRadialGradient(64, 64, 6, 64, 64, 64);
    grad.addColorStop(0, 'rgba(0,0,0,0.9)');
    grad.addColorStop(0.55, 'rgba(0,0,0,0.45)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  }
  return new CanvasTexture(canvas);
})();

export function TableShadow() {
  const material = useRef<MeshBasicMaterial>(null);
  useFrame(({ camera }) => {
    if (!material.current) return;
    const yaw = Math.abs(Math.atan2(camera.position.x, camera.position.z));
    const pitch = Math.abs(Math.atan2(camera.position.y, Math.hypot(camera.position.x, camera.position.z)) - 0.09);
    const near = Math.max(0, 1 - Math.max(0, 5.2 - camera.position.length()) / 1.6);
    material.current.opacity = Math.max(0, 1 - yaw / 0.3) * Math.max(0, 1 - pitch / 0.22) * near * 0.85;
  });
  return (
    <mesh position={[0, -HALF_H - 0.075, 0.1]} rotation={[-Math.PI / 2, 0, 0]} userData={{ fx: true }} raycast={() => null}>
      <planeGeometry args={[5.4, 2.6]} />
      <meshBasicMaterial ref={material} map={shadowMap} transparent depthWrite={false} opacity={0} />
    </mesh>
  );
}

/** Slow dust motes catching the lamp light. */
const DUST_COUNT = 150;
export function Dust() {
  const points = useRef<Points>(null);
  const geometry = useMemo(() => {
    const position = new Float32Array(DUST_COUNT * 3);
    for (let i = 0; i < DUST_COUNT; i++) {
      position.set([(hash01(i, 1) - 0.5) * 11, (hash01(i, 2) - 0.5) * 6, (hash01(i, 3) - 0.5) * 8], i * 3);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(position, 3));
    return g;
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame(({ clock }, delta) => {
    if (prefersReducedMotion()) return;
    const position = geometry.getAttribute('position') as BufferAttribute;
    for (let i = 0; i < DUST_COUNT; i++) {
      let y = position.getY(i) + delta * (0.03 + hash01(i, 4) * 0.05);
      if (y > 3) y = -3;
      position.setY(i, y);
      position.setX(i, position.getX(i) + Math.sin(clock.elapsedTime * 0.3 + i) * delta * 0.02);
    }
    position.needsUpdate = true;
  });
  return (
    <points ref={points} geometry={geometry} frustumCulled={false} userData={{ fx: true }}>
      <pointsMaterial
        map={glowMap}
        color="#FFD9A0"
        size={0.045}
        sizeAttenuation
        transparent
        opacity={0.4}
        depthWrite={false}
        blending={AdditiveBlending}
      />
    </points>
  );
}

/** Bloom: renders the scene to an HDR target, blooms everything past ~1.0, then tone-maps. */
export function Bloom() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const composer = useMemo(() => {
    const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 });
    const c = new EffectComposer(gl, target);
    c.addPass(new RenderPass(scene, camera));
    c.addPass(new UnrealBloomPass(new Vector2(1, 1), 0.6, 0.5, 1.15));
    c.addPass(new OutputPass());
    return c;
  }, [gl, scene, camera]);
  useEffect(() => {
    composer.setPixelRatio(gl.getPixelRatio());
    composer.setSize(size.width, size.height);
  }, [composer, gl, size]);
  useEffect(() => () => composer.dispose(), [composer]);
  // Priority 1 takes over the render loop from R3F while mounted.
  useFrame(() => composer.render(), 1);
  return null;
}

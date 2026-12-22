import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Mesh, MeshStandardMaterial, SpriteMaterial } from 'three';
import { prefersReducedMotion } from '../../scenes/dom.js';
import { dispatchModuleAction } from '../dispatch.js';
import { playMorseFlash } from '../../audio/gameSounds.js';
import type { ModuleDefuserViewProps } from '../registry.js';
import { MORSE_CODE_MODULE_ID, MORSE_FREQUENCIES, type MorseCodeState } from './types.js';
import { morsePatternForWord } from './solve.js';
import { FONT_SEG, G, M, hdr, insulationMaterial } from '../../scenes/materials.js';
import { Arrow, GlowLabel, Label, Led, Push, Screen } from '../../scenes/parts.js';
import { isSolved, useModuleState } from '../moduleParts.js';

/**
 * Morse Code DefuserView — R3F rendering + dispatch only, zero game logic.
 * Drawn for the square module bay: ModuleBay mounts this group on the recessed
 * face, and the body stays inside ±0.38 (the status LED owns the top-right
 * corner). Mesh names are the e2e projection targets.
 */

const UNIT = 0.25;
const AMBER = '#FFB21E';
const MORSE_INK = hdr('#FFC44A', 2);
const TUNER_X = 0.03;
const TUNER_HALF = 0.165;

interface FlashTimeline {
  readonly on: ReadonlyArray<boolean>;
  readonly boundaries: ReadonlyArray<number>;
  readonly loop: number;
}

function buildTimeline(word: string): FlashTimeline {
  const letters = morsePatternForWord(word);
  const on: boolean[] = [];
  const durations: number[] = [];
  letters.forEach((code, li) => {
    [...code].forEach((symbol, si) => {
      on.push(true);
      durations.push(symbol === '-' ? 3 : 1);
      if (si < code.length - 1) {
        on.push(false);
        durations.push(1);
      }
    });
    on.push(false);
    durations.push(li < letters.length - 1 ? 3 : 7);
  });
  const boundaries: number[] = [0];
  let acc = 0;
  for (const d of durations) {
    acc += d * UNIT;
    boundaries.push(acc);
  }
  return { on, boundaries, loop: acc };
}

export function MorseCodeDefuserView({ moduleIndex }: ModuleDefuserViewProps) {
  const mod = useModuleState<MorseCodeState>(moduleIndex, MORSE_CODE_MODULE_ID);
  const data = mod?.data ?? null;
  const word = data?.word ?? null;
  const solved = mod?.status === 'solved';
  const timeline = useMemo(() => (word ? buildTimeline(word) : null), [word]);

  const clock = useRef(0);
  const cursor = useRef(0);
  const lastWord = useRef<string | null>(null);
  const beeped = useRef(-1);
  const lamp = useRef<MeshStandardMaterial | null>(null);
  const halo = useRef<SpriteMaterial | null>(null);
  const needle = useRef<Mesh>(null);
  const reduced = useMemo(() => prefersReducedMotion(), []);
  const needleX = data ? ((data.freqIndex / (MORSE_FREQUENCIES.length - 1)) * 2 - 1) * TUNER_HALF : 0;

  useFrame((_, delta) => {
    // The tuner needle glides to the dialled frequency.
    if (needle.current) needle.current.position.x += (needleX - needle.current.position.x) * Math.min(1, delta * 16);

    // Restart ONLY when the word changes — never on a dial move.
    if (word !== lastWord.current) {
      lastWord.current = word;
      clock.current = 0;
      cursor.current = 0;
      beeped.current = -1;
    }
    const material = lamp.current;
    if (!material || !timeline) return;
    let lit = false;
    if (!solved) {
      const tempo = reduced ? 0.6 : 1;
      clock.current += delta * tempo;
      const { boundaries, on, loop } = timeline;
      const local = clock.current % loop;
      if (local < boundaries[cursor.current]) cursor.current = 0;
      while (cursor.current < on.length - 1 && local >= boundaries[cursor.current + 1]) cursor.current++;
      const segment = cursor.current;
      if (segment !== beeped.current) {
        beeped.current = segment;
        if (on[segment]) playMorseFlash(moduleIndex, (boundaries[segment + 1] - boundaries[segment]) / UNIT / tempo);
      }
      lit = on[segment];
    }
    material.emissiveIntensity = lit ? 3 : 0.06;
    material.color.set(lit ? '#FFD27A' : '#3A2A0C');
    if (halo.current) halo.current.opacity = lit ? 0.5 : 0;
  });

  if (!data) return null;

  const act = (type: 'FREQ_UP' | 'FREQ_DOWN' | 'TX') => () => {
    if (!isSolved(moduleIndex)) dispatchModuleAction(moduleIndex, { type });
  };
  const mhz = (MORSE_FREQUENCIES[data.freqIndex] / 1000).toFixed(3);

  return (
    <group>
      {/* Signal lamp. */}
      <Led
        position={[-0.27, 0.275, 0]}
        color={AMBER}
        on={false}
        r={0.05}
        halo={3.2}
        materialRef={(m) => {
          lamp.current = m;
        }}
        glowRef={(m) => {
          halo.current = m;
        }}
      />

      {/* Tuner scale: one tick per frequency, the red needle marks the dial. */}
      <group position={[TUNER_X, 0.275, 0]}>
        <mesh geometry={G.box} material={M.darkSteel} scale={[TUNER_HALF * 2 + 0.06, 0.085, 0.016]} position={[0, 0, 0.008]} />
        <mesh geometry={G.box} material={M.cream} scale={[TUNER_HALF * 2 + 0.03, 0.055, 0.003]} position={[0, 0, 0.0175]} />
        {MORSE_FREQUENCIES.map((_, i) => (
          <mesh
            key={i}
            geometry={G.box}
            material={M.ink}
            scale={[0.004, i % 5 === 0 ? 0.034 : 0.02, 0.001]}
            position={[((i / (MORSE_FREQUENCIES.length - 1)) * 2 - 1) * TUNER_HALF, -0.006, 0.0195]}
            userData={{ fx: true }}
          />
        ))}
        <mesh ref={needle} geometry={G.box} scale={[0.008, 0.062, 0.006]} position={[needleX, 0, 0.023]}>
          <meshStandardMaterial color="#FF3322" emissive="#FF2414" emissiveIntensity={1.6} />
        </mesh>
      </group>

      <Screen position={[-0.035, 0.07, 0]} size={[0.4, 0.15]} tint="#120B02">
        <GlowLabel size={0.088} color={MORSE_INK} font={FONT_SEG} position={[-0.035, 0, 0]}>
          {mhz}
        </GlowLabel>
        <GlowLabel size={0.034} color={MORSE_INK} position={[0.155, -0.03, 0]} opacity={0.8}>
          MHz
        </GlowLabel>
      </Screen>

      {/* Dial down / up, either side of the display. */}
      <Push name={`m${moduleIndex}-morse-down`} position={[-0.315, 0.07, 0]} onPress={act('FREQ_DOWN')}>
        <mesh geometry={G.box} material={M.keyCream} scale={[0.085, 0.15, 0.036]} position={[0, 0, 0.018]} />
        <Arrow direction="left" size={0.05} position={[0, 0, 0.0375]} />
      </Push>
      <Push name={`m${moduleIndex}-morse-up`} position={[0.245, 0.07, 0]} onPress={act('FREQ_UP')}>
        <mesh geometry={G.box} material={M.keyCream} scale={[0.085, 0.15, 0.036]} position={[0, 0, 0.018]} />
        <Arrow direction="right" size={0.05} position={[0, 0, 0.0375]} />
      </Push>

      <Push name={`m${moduleIndex}-morse-tx`} position={[-0.035, -0.2, 0]} onPress={act('TX')} travel={0.016}>
        <mesh geometry={G.box} material={M.darkSteel} scale={[0.38, 0.19, 0.016]} position={[0, 0, 0.008]} />
        <mesh geometry={G.box} material={insulationMaterial('#C9341E')} scale={[0.33, 0.14, 0.05]} position={[0, 0, 0.03]} />
        <Label size={0.085} color="#F6F1E4" position={[0, 0, 0.0565]} spacing={0.12}>
          TX
        </Label>
      </Push>
    </group>
  );
}

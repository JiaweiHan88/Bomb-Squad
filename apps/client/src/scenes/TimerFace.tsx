import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import type { Mesh, MeshBasicMaterial } from 'three';
import { useGameStore } from '../store/gameStore.js';
import { serverNow } from '../net/serverClock.js';
import { playTick } from '../audio/gameSounds.js';
import { prefersReducedMotion } from './dom.js';
import { formatTimerDisplay, lcdGlowIntensity, timerGhostFor, timerRemainingMs } from './timerLcd.js';
import { FONT_SEG, G, M } from './materials.js';
import { Glow, Screen } from './parts.js';

/**
 * The countdown as a bay of its own:
 * a red 7-segment display behind glass, with the two strike lights below it.
 * The digits are a per-frame extrapolation of the server TimerState — the same
 * math the status modules read — and never animate; only the glow does.
 */

type TroikaText = Mesh & { text: string; fontSize: number; sync: () => void };

/** Linear-space red, pushed past 1.0 so the bloom pass lights it up. */
const LIVE_R = 2.6;
const LIVE_G = 0.2;
const LIVE_B = 0.12;

/** Ghost ("all segments") layer + live digits. `tick` = this one plays the tick sound. */
export function TimerDigits({ size, tick = false }: { size: number; tick?: boolean }) {
  const live = useRef<TroikaText>(null);
  const ghost = useRef<TroikaText>(null);
  const material = useRef<MeshBasicMaterial>(null);
  const last = useRef<string | null>(null);
  const reduced = useRef(false);

  useFrame(() => {
    const { timer, bomb } = useGameStore.getState();
    let display = '';
    let remaining = 0;
    if (timer !== null) {
      remaining = timerRemainingMs(timer, serverNow());
      display = formatTimerDisplay(remaining);
    }
    if (display !== last.current) {
      if (tick && last.current && display !== '') playTick(remaining);
      last.current = display;
      reduced.current = prefersReducedMotion();
      // "10:00" is one digit wider than "9:59" — shrink it to stay on the glass.
      const fontSize = display.length > 4 ? size * 0.8 : size;
      const ghostText = timerGhostFor(display === '' ? '0:00' : display);
      for (const [mesh, text] of [
        [live.current, display],
        [ghost.current, ghostText],
      ] as const) {
        if (!mesh) continue;
        mesh.text = text;
        mesh.fontSize = fontSize;
        mesh.sync();
      }
    }
    const glow = timer === null ? 0 : lcdGlowIntensity(remaining, bomb?.strikes ?? 0, reduced.current);
    material.current?.color.setRGB(LIVE_R * glow, LIVE_G * glow, LIVE_B * glow);
  });

  return (
    <group>
      <Text ref={ghost} font={FONT_SEG} fontSize={size} anchorX="center" anchorY="middle" userData={{ fx: true }}>
        <meshBasicMaterial color="#3A0705" toneMapped={false} />
        0:00
      </Text>
      <Text ref={live} font={FONT_SEG} fontSize={size} anchorX="center" anchorY="middle" position={[0, 0, 0.002]} userData={{ fx: true }}>
        <meshBasicMaterial ref={material} color={[LIVE_R, LIVE_G, LIVE_B]} toneMapped={false} />
        {''}
      </Text>
    </group>
  );
}

const VENTS = [-0.045, 0, 0.045];
/** The bar pair of an "X" strike light. */
const CROSS = [Math.PI / 4, -Math.PI / 4];

function StrikeLight({ x, on }: { x: number; on: boolean }) {
  return (
    <group position={[x, -0.225, 0]}>
      <mesh geometry={G.box} material={M.darkSteel} scale={[0.15, 0.13, 0.02]} position={[0, 0, 0.01]} />
      <mesh geometry={G.box} material={M.glass} scale={[0.12, 0.1, 0.004]} position={[0, 0, 0.022]} />
      {CROSS.map((turn) => (
        <mesh key={turn} geometry={G.box} scale={[0.1, 0.02, 0.004]} position={[0, 0, 0.026]} rotation={[0, 0, turn]} userData={{ fx: true }}>
          <meshStandardMaterial color={on ? '#FF3A2A' : '#2A0806'} emissive="#FF2414" emissiveIntensity={on ? 4 : 0.06} roughness={0.4} />
        </mesh>
      ))}
      {on ? <Glow color="#FF2414" size={0.34} opacity={0.5} position={[0, 0, 0.06]} /> : null}
    </group>
  );
}

export function TimerFace() {
  const strikes = useGameStore((s) => s.bomb?.strikes ?? 0);
  return (
    <group>
      <Screen position={[0, 0.1, 0]} size={[0.7, 0.34]} tint="#0A0303">
        <TimerDigits size={0.215} tick />
      </Screen>
      {/* Soft red spill from the display onto the bay. */}
      <Glow color="#FF2414" size={0.9} opacity={0.1} position={[0, 0.1, 0.06]} />
      {/* Two strike lights — the third strike is the explosion. */}
      <StrikeLight x={-0.09} on={strikes >= 1} />
      <StrikeLight x={0.09} on={strikes >= 2} />
      {[-1, 1].flatMap((side) =>
        VENTS.map((dy) => (
          <mesh key={`${side}${dy}`} geometry={G.box} material={M.rubber} scale={[0.13, 0.018, 0.004]} position={[side * 0.285, -0.225 + dy, 0.002]} />
        )),
      )}
    </group>
  );
}

/**
 * Small repeater on the BACK face's top rail: modules on the back (The Button,
 * Simon Says) read the clock, and the Defuser cannot see the front bay from there.
 */
export function TimerRepeater({ position }: { position: [number, number, number] }) {
  return (
    <group position={position} rotation={[0, Math.PI, 0]}>
      <Screen position={[0, 0, 0]} size={[0.44, 0.115]} tint="#0A0303">
        <TimerDigits size={0.088} />
      </Screen>
    </group>
  );
}

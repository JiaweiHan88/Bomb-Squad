import { memo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import { AdditiveBlending, type Mesh, type MeshBasicMaterial } from 'three';
import { useGameStore } from '../store/gameStore.js';
import { CHASSIS_SIZE } from './layout.js';
import { prefersReducedMotion } from './dom.js';
import {
  LCD_GLOW_BASE,
  TIMER_DIGIT_HEIGHT,
  TIMER_HOUSING_CENTER_Z,
  TIMER_HOUSING_SIZE,
  formatTimerDisplay,
  lcdGlowIntensity,
  timerGhostFor,
  timerRemainingMs,
} from './timerLcd.js';
import { serverNow } from '../net/serverClock.js';
import { playTick } from '../audio/gameSounds.js';

/**
 * Diegetic 7-segment timer LCD (Story 4.4) — a graphite housing on the chassis
 * top band, between the indicator zone and the battery tray (placement math +
 * overlap tests live in timerLcd.ts). Rendering only: the displayed time is a
 * per-frame extrapolation of the server's TimerState (ADR-005); the client
 * holds at 0:00 and never owns expiry (AC3). Digits never animate — the glow
 * plane's opacity is the LCD's single animated scalar (AC2).
 */

/** troika Text instance surface drei's <Text> forwards its ref to. */
type TroikaText = Mesh & { text: string; sync: () => void };

/** The housing stands upright: it carries an LCD on BOTH faces (+z for front
 *  modules, −z for back modules that read the clock — The Button, Simon Says,
 *  playtest 2026-12-22), so a tilt toward one side would tip the other face
 *  toward the floor. Upright also keeps the housing from leaning over the
 *  indicator labels behind it. */
const HOUSING_TILT_X = 0;
/** One LCD per housing face: +z (front) and −z (back, the group turned 180°). */
const FACE_YAWS: readonly number[] = [0, Math.PI];
/** Housing centre: standing ON the top face. (The old 0.03 sink hid a tilted
 *  base edge; upright there is none, and the sink pushed the LCD's bottom row
 *  below the battery cells in front of it.) */
const HOUSING_Y = CHASSIS_SIZE[1] / 2 + TIMER_HOUSING_SIZE[1] / 2;

/** LCD assembly local z stack on the housing's +z face (z-fight guard steps). */
const FACE_Z = TIMER_HOUSING_SIZE[2] / 2;
const PLATE_Z = FACE_Z + 0.006;
const GHOST_Z = FACE_Z + 0.01;
const LIVE_Z = FACE_Z + 0.012;
/** Glow sits in FRONT of the stack: additive blending only adds light, so the
 *  digits stay readable while the whole LCD washes red — putting it behind the
 *  opaque plate would reduce the glow to an invisible 0.04 rim. */
const GLOW_Z = FACE_Z + 0.014;

/** LCD plate (bg #240807); the graphite housing itself reads as the border. */
const PLATE_SIZE: [number, number] = [1.0, 0.46];
/** Glow halo plane, slightly larger than the plate; opacity = the animated scalar. */
const GLOW_SIZE: [number, number] = [1.08, 0.54];
/** Base opacity at glow intensity 1.0 (≈ DESIGN glow 0 0 16px rgba(255,59,48,.45)). */
const GLOW_OPACITY_SCALE = 0.12;
/** LCD sits low in the housing; the label rides ABOVE the digits. The mockup
 *  puts T—MINUS below the LCD, but in 3D the battery tray in front of the
 *  housing occludes anything near the housing's bottom edge at the overview
 *  camera — the nameplate position keeps it readable (anatomy reference, not
 *  dimension authority — the 4.2/4.3 mockup-precedence ruling). */
const LCD_CENTER_Y = 0;
const LABEL_Y = 0.265;

export const TimerLcd = memo(function TimerLcd() {
  // Snapshot-rate reactive read (strikes drive the glow base, DESIGN
  // "+20% per strike"); mirrored into a ref for the per-frame driver. This is
  // the component's ONLY store subscription — module updates don't reach it.
  const strikes = useGameStore((s) => s.bomb?.strikes ?? 0);
  const strikesRef = useRef(strikes);
  strikesRef.current = strikes;

  // One slot per face (FACE_YAWS); both faces show the same value.
  const liveRefs = useRef<(TroikaText | null)[]>([]);
  const ghostRefs = useRef<(TroikaText | null)[]>([]);
  const glowMatRefs = useRef<(MeshBasicMaterial | null)[]>([]);
  const lastDisplayRef = useRef('');
  const reducedRef = useRef(false);
  // Story 8.5 / 4.7 follow-up: once a round resolves the LCD must STOP
  // extrapolating and hold the displayed time at the moment of resolution
  // (otherwise it keeps counting down behind the result banner). Holds the live
  // remaining captured on the first resolved frame; cleared when resolution does.
  const frozenRemainingRef = useRef<number | null>(null);

  // Per-frame driver: tick-rate reads via getState() (never reactive hooks
  // here); troika .text/.sync() only when the formatted string changes
  // (≤1/sec — per-frame sync would thrash glyph layout); glow is a single
  // scalar write; zero allocations in the callback.
  useFrame(() => {
    const lives = liveRefs.current;
    const glowMats = glowMatRefs.current;
    if (lives.length === 0 || glowMats.length === 0) return;

    const state = useGameStore.getState();
    const timer = state.timer;
    const resolution = state.resolution;
    // Reset the freeze when a new round clears the resolution (BOMB_INIT).
    if (resolution === null) frozenRemainingRef.current = null;

    let glow = LCD_GLOW_BASE; // idle (no TimerState yet): dark ghost only
    let display = '';
    let remaining = 0;
    if (timer !== null) {
      // While resolved, hold the value captured on the first resolved frame
      // instead of advancing it via serverNow() (LCD freezes on the result).
      if (resolution !== null) {
        frozenRemainingRef.current ??= timerRemainingMs(timer, serverNow());
        remaining = frozenRemainingRef.current;
      } else {
        remaining = timerRemainingMs(timer, serverNow());
      }
      display = formatTimerDisplay(remaining);
      glow = lcdGlowIntensity(remaining, strikesRef.current, reducedRef.current);
    }

    if (display !== lastDisplayRef.current) {
      // Tick with the digits (Story 10.1). Not on the first reading after idle,
      // and not once resolved — the freeze can still step the display once.
      if (lastDisplayRef.current !== '' && display !== '' && resolution === null) playTick(remaining);
      lastDisplayRef.current = display;
      // Sampled on the ≤1/sec edge, not per frame (matchMedia allocates).
      reducedRef.current = prefersReducedMotion();
      const ghost = timerGhostFor(display === '' ? '0:00' : display);
      for (let i = 0; i < FACE_YAWS.length; i++) {
        const live = lives[i];
        if (live) {
          live.text = display;
          live.sync();
        }
        const ghostText = ghostRefs.current[i];
        if (ghostText && ghostText.text !== ghost) {
          ghostText.text = ghost;
          ghostText.sync();
        }
      }
    }

    const opacity = glow * GLOW_OPACITY_SCALE;
    for (let i = 0; i < FACE_YAWS.length; i++) {
      const glowMat = glowMats[i];
      if (glowMat && glowMat.opacity !== opacity) glowMat.opacity = opacity;
    }
  });

  return (
    <group position={[0, HOUSING_Y, TIMER_HOUSING_CENTER_Z]} rotation={[HOUSING_TILT_X, 0, 0]}>
      {/* Housing — --color-graphite #1A1A1F (raw hex; CSS vars can't reach WebGL).
          DESIGN componentSpec.timer border is graphite — the housing IS the border. */}
      <mesh>
        <boxGeometry args={TIMER_HOUSING_SIZE} />
        <meshStandardMaterial color="#1A1A1F" />
      </mesh>

      {FACE_YAWS.map((yaw, face) => (
        <group key={face} rotation={[0, yaw, 0]}>
          <group position={[0, LCD_CENTER_Y, 0]}>
            {/* Glow halo — --timer-lcd #FF3B30; opacity is the ONLY animated value (AC2) */}
            <mesh position={[0, 0, GLOW_Z]}>
              <planeGeometry args={GLOW_SIZE} />
              <meshBasicMaterial
                ref={(m: MeshBasicMaterial | null) => {
                  glowMatRefs.current[face] = m;
                }}
                color="#FF3B30"
                transparent
                opacity={LCD_GLOW_BASE * GLOW_OPACITY_SCALE}
                blending={AdditiveBlending}
                depthWrite={false}
              />
            </mesh>

            {/* LCD plate — --timer-lcd-bg #240807 */}
            <mesh position={[0, 0, PLATE_Z]}>
              <planeGeometry args={PLATE_SIZE} />
              <meshBasicMaterial color="#240807" />
            </mesh>

            {/* Ghost segments — mockup .timer .ghost: lcd red at 10% (8:88, DSEG
                all-segments glyph; updated only when the display gains a digit) */}
            <Text
              ref={(t: TroikaText | null) => {
                ghostRefs.current[face] = t;
              }}
              font="/fonts/DSEG7Classic-Regular.ttf"
              fontSize={TIMER_DIGIT_HEIGHT}
              color="#FF3B30"
              fillOpacity={0.1}
              anchorX="center"
              anchorY="middle"
              position={[0, 0, GHOST_Z]}
            >
              8:88
            </Text>

            {/* Live digits — --timer-lcd #FF3B30 @ 84px ≈ 0.35wu (timerLcd.ts math).
                Driven via ref + sync() from useFrame; starts empty (idle). */}
            <Text
              ref={(t: TroikaText | null) => {
                liveRefs.current[face] = t;
              }}
              font="/fonts/DSEG7Classic-Regular.ttf"
              fontSize={TIMER_DIGIT_HEIGHT}
              color="#FF3B30"
              anchorX="center"
              anchorY="middle"
              position={[0, 0, LIVE_Z]}
            >
              {''}
            </Text>
          </group>

          {/* Label — EXPERIENCE microcopy "T-MINUS, not Time Left". Mockup ink
              #3A1410 sits on the bakelite band; on this graphite housing it is
              illegible, so the established graphite micro-label ink #5A5560
              (bay-tag convention) carries the mockup's intent. */}
          <Text
            font="/fonts/jetbrains-mono-700.ttf"
            fontSize={0.045}
            color="#5A5560"
            letterSpacing={0.3}
            anchorX="center"
            anchorY="middle"
            position={[0, LABEL_Y, FACE_Z + 0.006]}
          >
            T — MINUS
          </Text>
        </group>
      ))}
    </group>
  );
});

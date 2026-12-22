import {
  BUTTON_MODULE_ID,
  COMPLICATED_WIRES_MODULE_ID,
  KEYPADS_MODULE_ID,
  MAZES_MODULE_ID,
  MEMORY_MODULE_ID,
  MORSE_CODE_MODULE_ID,
  PASSWORDS_MODULE_ID,
  SIMON_COLORS,
  SIMON_SAYS_MODULE_ID,
  WHOS_ON_FIRST_MODULE_ID,
  WIRES_MODULE_ID,
  WIRE_SEQUENCES_MODULE_ID,
} from '@bomb-squad/shared';
import { EXPLOSION_SAMPLE_LEAD_S, EXPLOSION_SAMPLE_URL, sample } from './samples.js';
import { drive, noise, room, tone, type AudioTarget } from './synth.js';

/**
 * The game's sound effects (Story 10.1), as data. The FIRST variant of a cue is
 * the one the game plays (see player.ts); extra variants are candidates to
 * compare on the /dev/sounds audition page. Demos are the situations a cue is
 * heard in, for that page only.
 */

/**
 * Schedules one hit of a sound at audio time `at`. `note` selects within the
 * sound and means whatever the cue says it does: tick count, module index,
 * Simon colour index, Morse units, press/release.
 */
export type Voice = (target: AudioTarget, at: number, note: number) => void;

export interface CueVariant {
  id: string;
  name: string;
  note: string;
  /** Level correction so variants of a cue compare on character, not volume. */
  trim?: number;
  play: Voice;
}

export interface DemoHit {
  /** Seconds after the demo starts. */
  at: number;
  note: number;
  /** Volume relative to the variant's own level. Default 1. */
  level?: number;
}

export interface CueDemo {
  id: string;
  label: string;
  hits: readonly DemoHit[];
}

export interface SoundCue {
  id: string;
  title: string;
  when: string;
  variants: readonly CueVariant[];
  demos: readonly CueDemo[];
}

const single = (label = 'Once'): readonly CueDemo[] => [
  { id: 'once', label, hits: [{ at: 0, note: 0 }] },
];

// ─── Clock tick ──────────────────────────────────────────────────────────────

/** Default strike escalation is 25% per strike, compounding (types/timer.ts). */
const STRIKE_SPEEDUP = 1.25;
/** Tick volume by time remaining (EXPERIENCE.md "Timer tick"). */
export const TICK_LEVELS = { calm: 0.35, under30: 0.6, under10: 1 } as const;

/** One tick per DISPLAYED second, so strikes shorten the real gap. */
export function tickHits(strikes: number, level: number, count = 8): DemoHit[] {
  const gap = 1 / STRIKE_SPEEDUP ** strikes;
  return Array.from({ length: count }, (_, i) => ({ at: i * gap, note: i, level }));
}

export const TICK: SoundCue = {
  id: 'tick',
  title: 'Clock tick',
  when: 'Every displayed second. Strikes speed it up; low time makes it louder.',
  variants: [
    {
      id: 'digital',
      name: 'Digital blip',
      trim: 0.5,
      note: 'Short LCD beep',
      play: (t, at) =>
        tone(t, {
          at, dur: 0.05, hold: 0.025, gain: 0.45, type: 'square', freq: 1046,
          lowpass: { from: 3500, to: 2500, time: 0.05 },
        }),
    },
  ],
  demos: [
    { id: 'calm', label: 'Normal', hits: tickHits(0, TICK_LEVELS.calm) },
    { id: 'strike1', label: '1 strike', hits: tickHits(1, TICK_LEVELS.calm) },
    { id: 'strike2', label: '2 strikes', hits: tickHits(2, TICK_LEVELS.calm) },
    { id: 'under30', label: 'Under 30s', hits: tickHits(0, TICK_LEVELS.under30) },
    { id: 'under10', label: 'Under 10s', hits: tickHits(0, TICK_LEVELS.under10) },
    { id: 'worst', label: '2 strikes, under 10s', hits: tickHits(2, TICK_LEVELS.under10, 12) },
  ],
};

// ─── Strike ──────────────────────────────────────────────────────────────────

/** One raw blast: clashing saws with the top end left open. */
const buzz = (t: AudioTarget, at: number, dur: number, freqs: readonly number[]): void => {
  for (const freq of freqs) {
    tone(t, {
      at, dur, attack: 0.004, hold: dur * 0.85, gain: 0.35, type: 'sawtooth', freq,
      lowpass: { from: 9000, to: 7000, time: dur },
    });
  }
};

export const STRIKE: SoundCue = {
  id: 'strike',
  title: 'Strike',
  when: 'A wrong move. A bright, alarming buzzer.',
  variants: [
    {
      id: 'harsh',
      name: 'Harsh buzzer',
      note: 'The game-show buzz, higher and brighter',
      play: (t, at) => buzz(drive(t, 3, 0.5), at, 0.6, [196, 208, 587]),
    },
  ],
  demos: single(),
};

// ─── Module solved ───────────────────────────────────────────────────────────

/** Low to high in this order; append new modules, or favourites change pitch. */
export const CHIME_MODULES: readonly { moduleId: string; label: string }[] = [
  { moduleId: WIRES_MODULE_ID, label: 'Wires' },
  { moduleId: BUTTON_MODULE_ID, label: 'The Button' },
  { moduleId: KEYPADS_MODULE_ID, label: 'Keypads' },
  { moduleId: SIMON_SAYS_MODULE_ID, label: 'Simon Says' },
  { moduleId: WHOS_ON_FIRST_MODULE_ID, label: "Who's on First" },
  { moduleId: MEMORY_MODULE_ID, label: 'Memory' },
  { moduleId: MORSE_CODE_MODULE_ID, label: 'Morse Code' },
  { moduleId: COMPLICATED_WIRES_MODULE_ID, label: 'Complicated Wires' },
  { moduleId: WIRE_SEQUENCES_MODULE_ID, label: 'Wire Sequences' },
  { moduleId: MAZES_MODULE_ID, label: 'Mazes' },
  { moduleId: PASSWORDS_MODULE_ID, label: 'Passwords' },
];

const PENTATONIC = [0, 2, 4, 7, 9];

/** Pentatonic steps up from G4: every module distinct, none of them clashing. */
export function chimeFrequency(index: number): number {
  const octave = Math.floor(index / PENTATONIC.length);
  const semitone = (PENTATONIC[index % PENTATONIC.length] ?? 0) + 12 * octave;
  return 392 * 2 ** (semitone / 12);
}

const FOURTH = 4 / 3;

export const SOLVE: SoundCue = {
  id: 'solve',
  title: 'Module solved',
  when: 'A module goes green. Each module type has its own pitch.',
  variants: [
    {
      id: 'console',
      name: 'Console blip',
      trim: 0.75,
      note: 'Retro computer confirmation',
      play: (t, at, note) => {
        const root = chimeFrequency(note);
        [root, root * FOURTH].forEach((freq, i) =>
          tone(t, {
            at: at + i * 0.09, dur: i === 0 ? 0.1 : 0.28, hold: 0.06, gain: 0.35,
            type: 'square', freq, lowpass: { from: 4500, to: 1800, time: 0.2 },
          }),
        );
      },
    },
  ],
  demos: [
    {
      id: 'all',
      label: 'All 11 in order',
      hits: CHIME_MODULES.map((_, i) => ({ at: i * 0.75, note: i })),
    },
    ...CHIME_MODULES.map(({ moduleId, label }, i) => ({
      id: moduleId,
      label,
      hits: [{ at: 0, note: i }],
    })),
  ],
};

// ─── Simon Says / Morse ──────────────────────────────────────────────────────

/** Indexed like SIMON_COLORS (red, blue, green, yellow) — one A major chord. */
const SIMON_FREQUENCIES = [277.18, 220, 440, 329.63];
const simonFrequency = (note: number): number => SIMON_FREQUENCIES[note] ?? 220;

export const SIMON: SoundCue = {
  id: 'simon',
  title: 'Simon Says tones',
  when: 'Each flash and press. One tone per colour, for the Defuser only.',
  variants: [
    {
      id: 'toy',
      name: 'Electronic toy',
      note: 'Buzzy 1970s handheld',
      play: (t, at, note) =>
        tone(t, {
          at, dur: 0.4, attack: 0.004, hold: 0.32, gain: 0.35, type: 'square',
          freq: simonFrequency(note), lowpass: { from: 1800, to: 1500, time: 0.3 },
        }),
    },
  ],
  demos: [
    {
      id: 'sequence',
      label: 'Sequence',
      hits: [0, 2, 1, 3, 2].map((note, i) => ({ at: i * 0.55, note })),
    },
    ...SIMON_COLORS.map((color, note) => ({
      id: color,
      label: color.charAt(0).toUpperCase() + color.slice(1),
      hits: [{ at: 0, note }],
    })),
  ],
};

/** Matches the lamp tempo in modules/morse-code/DefuserView.tsx (UNIT). */
const MORSE_UNIT_S = 0.25;

/** Hits for a Morse pattern such as "... ---"; `note` is the length in units. */
export function morseHits(pattern: string): DemoHit[] {
  const hits: DemoHit[] = [];
  let units = 0;
  for (const symbol of pattern) {
    if (symbol === ' ') {
      units += 2; // plus the 1-unit symbol gap already added = 3-unit letter gap
      continue;
    }
    const length = symbol === '-' ? 3 : 1;
    hits.push({ at: units * MORSE_UNIT_S, note: length });
    units += length + 1;
  }
  return hits;
}

const morseTone = (t: AudioTarget, at: number, units: number, type: OscillatorType, freq: number, gain: number, cutoff: number): void => {
  const dur = units * MORSE_UNIT_S;
  tone(t, {
    at, dur, attack: 0.006, hold: dur - 0.02, gain, type, freq,
    lowpass: { from: cutoff, to: cutoff, time: dur },
  });
};

export const MORSE: SoundCue = {
  id: 'morse',
  title: 'Morse beep',
  when: 'In time with the flashing lamp, for the Defuser only.',
  variants: [
    {
      id: 'radio',
      name: 'Field radio',
      trim: 1.25,
      note: 'Thinner tone with a bed of static',
      play: (t, at, units) => {
        const dur = units * MORSE_UNIT_S;
        morseTone(t, at, units, 'square', 760, 0.25, 1500);
        noise(t, {
          at, dur, attack: 0.006, hold: dur - 0.02, gain: 0.2,
          filter: 'bandpass', freq: 2000, q: 0.8,
        });
      },
    },
  ],
  demos: [
    { id: 'word', label: 'S-O-S', hits: morseHits('... --- ...') },
    { id: 'letter', label: 'One letter (K)', hits: morseHits('-.-') },
  ],
};

// ─── Round endings ───────────────────────────────────────────────────────────

/** Casing fragments landing on the steel table: [seconds after the blast, Hz, length, gain]. */
const DEBRIS: ReadonlyArray<readonly [number, number, number, number]> = [
  [0.21, 5200, 0.05, 0.39], [0.33, 3800, 0.07, 0.34], [0.46, 6400, 0.04, 0.29], [0.58, 4400, 0.06, 0.31],
  [0.74, 7000, 0.035, 0.21], [0.93, 3400, 0.08, 0.26], [1.12, 5600, 0.04, 0.17], [1.36, 4200, 0.06, 0.16],
  [1.66, 6000, 0.035, 0.1],
];
/** The pieces that ring when they hit: [seconds after the blast, Hz, length, gain]. */
const PINGS: ReadonlyArray<readonly [number, number, number, number]> = [
  [0.29, 2350, 0.34, 0.07], [0.52, 3120, 0.26, 0.055], [0.88, 1870, 0.4, 0.05], [1.24, 2790, 0.3, 0.035],
];

/**
 * The synthesised explosion. Built in layers that stay apart: the first blast
 * pushed everything through one hard clipper and closed its filter within half
 * a second, which left a thud with nothing above 2 kHz — inaudible on laptop
 * speakers.
 */
const shockwave: Voice = (t, at) => {
  const hall = room(t, 0.6);
  // Everything but the debris meets in one soft limiter.
  const bus = drive(hall, 1.6, 0.6);
  // The crack: a broadband snap that arrives before anything else.
  noise(bus, { at, dur: 0.11, attack: 0.0005, gain: 1, filter: 'highpass', freq: 1800 });
  noise(bus, { at, dur: 0.3, attack: 0.001, hold: 0.03, gain: 1.2, filter: 'bandpass', freq: 1300, to: 600, q: 0.5 });
  // The thump: a sine dropping through the chest.
  tone(bus, { at, dur: 1.3, attack: 0.003, hold: 0.08, gain: 1.3, type: 'sine', freq: 150, to: 40, glide: 0.22 });
  // The roar: driven noise that closes slowly as the fireball cools.
  const hot = drive(bus, 3, 0.75);
  noise(hot, { at, dur: 2.4, attack: 0.004, hold: 0.22, gain: 1.3, filter: 'lowpass', freq: 3600, to: 380 });
  noise(hot, { at, dur: 2, attack: 0.01, hold: 0.2, gain: 1.1, filter: 'bandpass', freq: 700, to: 260, q: 0.5 });
  tone(hot, { at, dur: 1.8, attack: 0.004, hold: 0.15, gain: 0.6, type: 'triangle', freq: 82, to: 33, glide: 0.9 });
  // Air: the hiss of the blast wave, which keeps the tail from going dull.
  noise(bus, {
    at: at + 0.02, dur: 2.1, attack: 0.03, hold: 0.12, gain: 0.32, filter: 'bandpass', freq: 4200, to: 2000, q: 0.4,
  });
  // Rumble rolling away.
  noise(bus, { at: at + 0.1, dur: 3.4, attack: 0.15, hold: 0.4, gain: 1.4, filter: 'lowpass', freq: 300, to: 80 });
  for (const [after, freq, dur, gain] of DEBRIS) {
    noise(hall, { at: at + after, dur, attack: 0.001, gain, filter: 'bandpass', freq, q: 2.5 });
  }
  for (const [after, freq, dur, gain] of PINGS) {
    tone(hall, { at: at + after, dur, attack: 0.001, gain, type: 'triangle', freq, to: freq * 0.985 });
    tone(hall, { at: at + after, dur: dur * 0.6, attack: 0.001, gain: gain * 0.5, type: 'sine', freq: freq * 2.76 });
  }
};

export const EXPLOSION: SoundCue = {
  id: 'explosion',
  title: 'Explosion',
  when: 'Third strike or time up.',
  variants: [
    {
      id: 'recorded',
      name: 'Recorded blast',
      trim: 0.9,
      note: 'A recording (samples.ts); the synthesised shockwave stands in until it has loaded',
      play: (t, at) => {
        if (!sample(t, EXPLOSION_SAMPLE_URL, at, EXPLOSION_SAMPLE_LEAD_S)) shockwave(t, at, 0);
      },
    },
    {
      id: 'shockwave',
      name: 'Shockwave (synthesised)',
      trim: 0.85,
      note: 'Sharp crack, bright roar that rings in the room, debris raining down',
      play: shockwave,
    },
    {
      id: 'blast',
      name: 'Low thud (previous)',
      trim: 0.95,
      note: 'Short and bass-heavy; kept for comparison',
      play: (t, at) => {
        const hot = drive(t, 4, 0.75);
        noise(hot, { at, dur: 0.12, attack: 0.001, gain: 1, filter: 'highpass', freq: 900 });
        noise(hot, { at, dur: 2, attack: 0.004, hold: 0.1, gain: 0.9, filter: 'lowpass', freq: 2600, to: 60 });
        tone(hot, { at, dur: 1.6, attack: 0.004, hold: 0.1, gain: 0.7, type: 'triangle', freq: 95, to: 30, glide: 0.9 });
      },
    },
  ],
  demos: single(),
};

/** One brass section note: detuned saws whose filter opens like a real attack. */
const brass = (t: AudioTarget, at: number, dur: number, freq: number, gain: number): void => {
  for (const detune of [-7, 6]) {
    tone(t, {
      at, dur, attack: 0.03, hold: dur * 0.6, gain, type: 'sawtooth', freq, detune,
      lowpass: { from: freq * 1.2, to: freq * 6, time: 0.09 },
      vibrato: { rate: 5.5, depth: 12, after: 0.25 },
    });
  }
};

export const FANFARE: SoundCue = {
  id: 'fanfare',
  title: 'Bomb defused',
  when: 'The whole bomb is solved. Three brass notes, the big reward.',
  variants: [
    {
      id: 'triumph',
      name: 'Triumph',
      trim: 1.5,
      note: 'Short, short, long, with a full last chord',
      play: (t, at) => {
        brass(t, at, 0.2, 392, 0.2);
        brass(t, at + 0.19, 0.2, 523.25, 0.2);
        for (const [freq, gain] of [[659.25, 0.15], [523.25, 0.1], [392, 0.1], [261.63, 0.1]] as const) {
          brass(t, at + 0.38, 1.4, freq, gain);
        }
      },
    },
  ],
  demos: single(),
};

// ─── Clicks and wire cuts ────────────────────────────────────────────────────

export const BUTTON: SoundCue = {
  id: 'button',
  title: 'Bomb button',
  when: 'Pressing and releasing buttons, keypads and dials.',
  variants: [
    {
      id: 'soft',
      name: 'Soft key',
      trim: 1.5,
      note: 'Quiet, for lots of clicking',
      play: (t, at, note) => {
        const freq = note === 0 ? 420 : 560;
        tone(t, { at, dur: 0.04, gain: 0.4, type: 'triangle', freq, to: freq * 0.6 });
        noise(t, { at, dur: 0.015, gain: 0.2, filter: 'lowpass', freq: 1800 });
      },
    },
  ],
  demos: [
    { id: 'click', label: 'Click', hits: [{ at: 0, note: 0 }, { at: 0.09, note: 1 }] },
    { id: 'hold', label: 'Press, hold, release', hits: [{ at: 0, note: 0 }, { at: 1.2, note: 1 }] },
    {
      id: 'rapid',
      label: 'Five quick clicks',
      hits: Array.from({ length: 10 }, (_, i) => ({ at: Math.floor(i / 2) * 0.22 + (i % 2) * 0.08, note: i % 2 })),
    },
  ],
};

export const SNIP: SoundCue = {
  id: 'snip',
  title: 'Wire cut',
  when: 'Any wire is cut. Repeated cuts vary slightly.',
  variants: [
    {
      id: 'clean',
      name: 'Clean snip',
      trim: 1.4,
      note: 'Two blades closing',
      play: (t, at, note) => {
        const freq = 4200 * (1 + (note % 4) * 0.06);
        noise(t, { at, dur: 0.035, attack: 0.008, gain: 0.45, filter: 'highpass', freq });
        noise(t, { at: at + 0.045, dur: 0.03, attack: 0.001, gain: 0.9, filter: 'bandpass', freq: freq * 0.7, q: 1.5 });
      },
    },
  ],
  demos: [
    { id: 'once', label: 'One wire', hits: [{ at: 0, note: 0 }] },
    { id: 'four', label: 'Four wires', hits: [0, 1, 2, 3].map((note) => ({ at: note * 0.6, note })) },
  ],
};

// ─── Menus and notices ───────────────────────────────────────────────────────

export const LIFELINE: SoundCue = {
  id: 'lifeline',
  title: 'Lifeline hint',
  when: 'A spectator hint arrives. Noticeable, not alarming.',
  variants: [
    {
      id: 'ping',
      name: 'Sonar ping',
      note: 'Single note with a long tail',
      play: (t, at) => {
        tone(t, { at, dur: 1.1, gain: 0.45, type: 'sine', freq: 880 });
        tone(t, { at: at + 0.22, dur: 0.8, gain: 0.14, type: 'sine', freq: 880 });
      },
    },
  ],
  demos: single(),
};

export const PAUSE: SoundCue = {
  id: 'pause',
  title: 'Pause and resume',
  when: 'The round freezes, then starts again.',
  variants: [
    {
      id: 'steps',
      name: 'Two steps',
      note: 'Plain beeps, down then up',
      play: (t, at, note) =>
        (note === 0 ? [587.33, 392] : [392, 587.33]).forEach((freq, i) =>
          tone(t, { at: at + i * 0.13, dur: 0.18, hold: 0.08, gain: 0.45, type: 'triangle', freq }),
        ),
    },
  ],
  demos: [
    { id: 'both', label: 'Pause, then resume', hits: [{ at: 0, note: 0 }, { at: 1.3, note: 1 }] },
  ],
};

export const MENU: SoundCue = {
  id: 'menu',
  title: 'Menu click',
  when: 'Lobby and settings buttons.',
  variants: [
    {
      id: 'tap',
      name: 'Tap',
      note: 'Barely there',
      play: (t, at) => tone(t, { at, dur: 0.035, gain: 0.45, type: 'sine', freq: 900, to: 500 }),
    },
  ],
  demos: single(),
};

export const SOUND_CUES: readonly SoundCue[] = [
  TICK, STRIKE, SOLVE, BUTTON, SNIP, SIMON, MORSE, EXPLOSION, FANFARE, LIFELINE, PAUSE, MENU,
];

/** Schedules a whole demo starting at audio time `at`. */
export function scheduleDemo(target: AudioTarget, variant: CueVariant, demo: CueDemo, at: number): void {
  for (const hit of demo.hits) {
    const level = target.ctx.createGain();
    level.gain.value = (hit.level ?? 1) * (variant.trim ?? 1);
    level.connect(target.out);
    variant.play({ ctx: target.ctx, out: level }, at + hit.at, hit.note);
  }
}

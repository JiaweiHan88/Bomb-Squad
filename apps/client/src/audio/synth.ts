/**
 * Web Audio building blocks for the code-made sound effects (Story 10.1).
 *
 * Everything is SCHEDULED on the audio clock up front (`at` is an AudioContext
 * time), never driven by timers, so a voice sounds the same on a busy main
 * thread and can be rendered through an OfflineAudioContext in tests.
 *
 * Noise is seeded, not Math.random(): the project reserves unseeded randomness,
 * and a fixed buffer keeps every render of a voice identical.
 */

/** Where a voice plays: a live or offline context plus the node to feed. */
export interface AudioTarget {
  ctx: BaseAudioContext;
  out: AudioNode;
}

/** exponentialRampToValueAtTime cannot reach 0 — this is inaudible instead. */
const SILENCE = 0.0001;

interface Envelope {
  /** Start time on the audio clock (seconds). */
  at: number;
  /** Total length including the tail (seconds). */
  dur: number;
  /** Peak gain. */
  gain: number;
  /** Seconds to reach the peak. */
  attack?: number;
  /** Seconds to stay at the peak before decaying. */
  hold?: number;
}

export interface ToneOptions extends Envelope {
  type: OscillatorType;
  freq: number;
  /** Glide to this frequency over `glide` seconds (default: the full length). */
  to?: number;
  glide?: number;
  /** Static detune in cents. */
  detune?: number;
  /** Low-pass that opens/closes from → to over the tone (Hz). */
  lowpass?: { from: number; to: number; time: number };
  /** Vibrato: rate in Hz, depth in cents, delayed by `after` seconds. */
  vibrato?: { rate: number; depth: number; after: number };
}

export interface NoiseOptions extends Envelope {
  filter: BiquadFilterType;
  freq: number;
  to?: number;
  q?: number;
}

function envelope(target: AudioTarget, env: Envelope): GainNode {
  const { at, dur, gain, attack = 0.002, hold = 0 } = env;
  const node = target.ctx.createGain();
  node.gain.setValueAtTime(SILENCE, at);
  node.gain.linearRampToValueAtTime(gain, at + attack);
  if (hold > 0) node.gain.setValueAtTime(gain, at + attack + hold);
  node.gain.exponentialRampToValueAtTime(SILENCE, at + dur);
  node.connect(target.out);
  return node;
}

export function tone(target: AudioTarget, options: ToneOptions): void {
  const { ctx } = target;
  const { type, freq, to, at, dur, glide = dur, detune = 0, lowpass, vibrato } = options;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  if (to !== undefined) osc.frequency.exponentialRampToValueAtTime(to, at + glide);
  osc.detune.setValueAtTime(detune, at);

  if (vibrato) {
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    lfo.frequency.setValueAtTime(vibrato.rate, at);
    depth.gain.setValueAtTime(0, at);
    depth.gain.setValueAtTime(0, at + vibrato.after);
    depth.gain.linearRampToValueAtTime(vibrato.depth, at + vibrato.after + 0.15);
    lfo.connect(depth).connect(osc.detune);
    lfo.start(at);
    lfo.stop(at + dur);
  }

  const env = envelope(target, options);
  if (lowpass) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(lowpass.from, at);
    filter.frequency.exponentialRampToValueAtTime(lowpass.to, at + lowpass.time);
    osc.connect(filter).connect(env);
  } else {
    osc.connect(env);
  }
  osc.start(at);
  osc.stop(at + dur);
}

const NOISE_SECONDS = 2;
const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();

/** mulberry32 as a stream of white-noise samples in [-1, 1). */
function seededNoise(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (((t ^ (t >>> 14)) >>> 0) / 0x80000000) - 1;
  };
}

/** Seeded white noise, one shared buffer per context. */
function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const cached = noiseBuffers.get(ctx);
  if (cached) return cached;
  const buffer = ctx.createBuffer(1, NOISE_SECONDS * ctx.sampleRate, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  const next = seededNoise(0x6b7a4e21);
  for (let i = 0; i < data.length; i++) data[i] = next();
  noiseBuffers.set(ctx, buffer);
  return buffer;
}

export function noise(target: AudioTarget, options: NoiseOptions): void {
  const { ctx } = target;
  const { at, dur, filter: type, freq, to, q = 0.7 } = options;
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer(ctx);
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.Q.setValueAtTime(q, at);
  filter.frequency.setValueAtTime(freq, at);
  if (to !== undefined) filter.frequency.exponentialRampToValueAtTime(to, at + dur);
  source.connect(filter).connect(envelope(target, options));
  source.start(at);
  source.stop(at + dur);
}

/** Soft-clipping stage: route a voice through it for a gritty horn or blast. */
export function drive(target: AudioTarget, amount: number, level: number): AudioTarget {
  const { ctx } = target;
  const shaper = ctx.createWaveShaper();
  const curve = new Float32Array(1025);
  for (let i = 0; i < curve.length; i++) {
    curve[i] = Math.tanh(((i / 512) - 1) * amount);
  }
  shaper.curve = curve;
  const post = ctx.createGain();
  post.gain.value = level;
  shaper.connect(post).connect(target.out);
  return { ctx, out: shaper };
}

const ROOM_SECONDS = 3;
const roomImpulses = new WeakMap<BaseAudioContext, AudioBuffer>();

/**
 * Impulse response of a hard-walled room: seeded noise that dies away and
 * darkens as it rings (a low-pass that closes over the tail). Stereo, with a
 * different stream per ear, so the tail has width.
 */
function roomImpulse(ctx: BaseAudioContext): AudioBuffer {
  const cached = roomImpulses.get(ctx);
  if (cached) return cached;
  const length = Math.floor(ROOM_SECONDS * ctx.sampleRate);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  const next = seededNoise(0x02f6e2b1);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    let low = 0;
    for (let i = 0; i < length; i++) {
      const k = i / length;
      low += (0.55 - 0.45 * k) * (next() - low);
      data[i] = low * (1 - k) ** 2.6;
    }
  }
  roomImpulses.set(ctx, buffer);
  return buffer;
}

/**
 * Reverb stage: route a voice through it and it plays dry plus `wet` of the
 * room's ring. For the one sound that should fill the space — the explosion.
 */
export function room(target: AudioTarget, wet: number): AudioTarget {
  const { ctx } = target;
  const input = ctx.createGain();
  const convolver = ctx.createConvolver();
  convolver.buffer = roomImpulse(ctx);
  const send = ctx.createGain();
  send.gain.value = wet;
  input.connect(target.out);
  input.connect(convolver).connect(send).connect(target.out);
  return { ctx, out: input };
}

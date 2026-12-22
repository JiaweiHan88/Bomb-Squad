import { useCallback, useEffect, useRef, useState } from 'react';
import Button from '../ui/Button.js';
import { SOUND_CUES, scheduleDemo, type CueDemo, type CueVariant, type SoundCue } from './cues.js';
import { preloadSamples } from './samples.js';

/**
 * Sound audition page — mounted at `/dev/sounds` by App.tsx, same pattern as
 * the other /dev harnesses. Plays every sound in cues.ts in each situation it
 * is used in. A cue with several variants shows each one side by side.
 */

/** Small lead so the first hit is never scheduled in the past. */
const START_DELAY_S = 0.05;
const DEFAULT_VOLUME = 0.7;

/** One sound at a time: starting a demo cuts the previous one off. */
function useAuditionPlayer(volume: number) {
  const ctxRef = useRef<AudioContext | null>(null);
  const masterRef = useRef<GainNode | null>(null);
  const busRef = useRef<GainNode | null>(null);
  const volumeRef = useRef(volume);

  useEffect(() => {
    volumeRef.current = volume;
    if (masterRef.current) masterRef.current.gain.value = volume;
  }, [volume]);

  useEffect(() => {
    // Recordings decode without a gesture, so they are in before the first click.
    void preloadSamples();
    return () => {
      void ctxRef.current?.close();
      ctxRef.current = null;
    };
  }, []);

  const stop = useCallback(() => {
    busRef.current?.disconnect();
    busRef.current = null;
  }, []);

  const play = useCallback(
    async (variant: CueVariant, demo: CueDemo) => {
      stop();
      // Created on the first click: browsers block audio without a gesture.
      if (!ctxRef.current) {
        const created = new AudioContext();
        masterRef.current = created.createGain();
        masterRef.current.gain.value = volumeRef.current;
        masterRef.current.connect(created.destination);
        ctxRef.current = created;
      }
      const ctx = ctxRef.current;
      const bus = ctx.createGain();
      if (masterRef.current) bus.connect(masterRef.current);
      busRef.current = bus;
      if (ctx.state !== 'running') await ctx.resume();
      // A newer click (or Stop) took over while the context was resuming.
      if (busRef.current !== bus) return;
      scheduleDemo({ ctx, out: bus }, variant, demo, ctx.currentTime + START_DELAY_S);
    },
    [stop],
  );

  return { play, stop };
}

interface CueSectionProps {
  cue: SoundCue;
  onPlay: (variant: CueVariant, demo: CueDemo) => void;
}

function CueSection({ cue, onPlay }: CueSectionProps) {
  const [demoId, setDemoId] = useState(cue.demos[0]?.id);
  const demo = cue.demos.find((d) => d.id === demoId) ?? cue.demos[0];
  if (!demo) return null;

  return (
    <section
      aria-labelledby={`cue-${cue.id}`}
      className="grid grid-cols-[260px_1fr] gap-8 border-t border-ink-muted/25 py-6"
    >
      <div>
        <h2 id={`cue-${cue.id}`} className="font-display text-lg font-semibold">
          {cue.title}
        </h2>
        <p className="mt-1 text-sm text-ink-muted">{cue.when}</p>
        {cue.demos.length > 1 && (
          <label className="mt-3 block text-sm">
            <span className="mb-1 block text-ink-muted">Situation</span>
            <select
              value={demo.id}
              onChange={(e) => setDemoId(e.target.value)}
              className="w-full rounded-md border border-ink-muted/50 bg-surface-raised px-2 py-1.5 text-ink-primary"
            >
              {cue.demos.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="grid grid-cols-3 gap-4">
        {cue.variants.map((variant) => (
          <div key={variant.id} className="flex flex-col rounded-lg bg-surface-raised p-4">
            <h3 className="font-semibold">{variant.name}</h3>
            <p className="mb-4 mt-0.5 text-sm text-ink-muted">{variant.note}</p>
            <div className="mt-auto">
              <Button
                variant="secondary"
                aria-label={`Play ${cue.title}: ${variant.name}`}
                onClick={() => onPlay(variant, demo)}
              >
                Play
              </Button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function DevSoundHarness() {
  const [volume, setVolume] = useState(DEFAULT_VOLUME);
  const { play, stop } = useAuditionPlayer(volume);

  return (
    <main className="min-h-screen bg-surface text-ink-primary">
      <header className="sticky top-0 z-10 border-b border-ink-muted/25 bg-surface">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-8 py-4">
          <h1 className="mr-auto font-display text-lg font-semibold">Sound audition</h1>
          <label className="flex items-center gap-3 text-sm">
            Volume
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="w-36 accent-brass"
            />
          </label>
          <Button variant="secondary" onClick={stop}>
            Stop
          </Button>
        </div>
      </header>
      <div className="mx-auto max-w-6xl px-8 pb-16 pt-2">
        {SOUND_CUES.map((cue) => (
          <CueSection
            key={cue.id}
            cue={cue}
            onPlay={(variant, demo) => void play(variant, demo)}
          />
        ))}
      </div>
    </main>
  );
}

import { useUiStore } from '../store/uiStore.js';
import { MENU } from '../audio/cues.js';
import { playSound } from '../audio/player.js';
import { SOUND_EFFECTS_LABEL, SOUND_VOLUME_LABEL } from './copy.js';

/**
 * Sound-effects volume and mute (Story 10.1) — sits in the app header so it is
 * reachable in the lobby and mid-round. Affects this browser only, and never
 * the voice channel (that is MuteControl's job).
 */
export default function SoundControl() {
  const muted = useUiStore((s) => s.soundMuted);
  const volume = useUiStore((s) => s.soundVolume);
  const setMuted = useUiStore((s) => s.setSoundMuted);
  const setVolume = useUiStore((s) => s.setSoundVolume);

  // Let the player hear the level they just chose.
  const preview = () => playSound(MENU);

  return (
    <div className="flex items-center gap-3 text-ink-muted">
      <button
        type="button"
        role="switch"
        aria-checked={!muted}
        aria-label={SOUND_EFFECTS_LABEL}
        title={SOUND_EFFECTS_LABEL}
        onClick={() => setMuted(!muted)}
        className={`rounded-md p-1.5 transition-colors hover:text-ink-primary ${muted ? 'text-voice-muted' : ''}`}
      >
        <SpeakerGlyph muted={muted} />
      </button>
      <input
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={muted ? 0 : volume}
        aria-label={SOUND_VOLUME_LABEL}
        onChange={(e) => {
          setVolume(Number(e.target.value));
          setMuted(false);
        }}
        onPointerUp={preview}
        onKeyUp={preview}
        className="w-24 accent-ink-primary"
      />
    </div>
  );
}

/** Decorative: the switch carries the accessible label. */
function SpeakerGlyph({ muted }: { muted: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 9v6h4l5 4V5L8 9H4z" />
      {muted ? (
        <path d="M17 9l5 6M22 9l-5 6" />
      ) : (
        <>
          <path d="M16.5 9a4 4 0 0 1 0 6" />
          <path d="M19 6.5a8 8 0 0 1 0 11" />
        </>
      )}
    </svg>
  );
}

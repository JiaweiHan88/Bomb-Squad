import { create } from 'zustand';
import { LOCALES, type Locale } from '@bomb-squad/shared';

/** Persist the manual language across reloads (a lightweight, self-contained
 *  preference — the rest of uiStore stays in-memory). Guarded for SSR/tests. */
const LOCALE_KEY = 'bombsquad.manualLocale';
const loadLocale = (): Locale => {
  try {
    const stored = localStorage.getItem(LOCALE_KEY);
    return (LOCALES as readonly (string | null)[]).includes(stored) ? (stored as Locale) : 'en';
  } catch {
    return 'en';
  }
};
const saveLocale = (locale: Locale): void => {
  try {
    localStorage.setItem(LOCALE_KEY, locale);
  } catch {
    /* ignore (private mode / no storage) */
  }
};

/** Sound-effects volume (0–1) and mute, persisted like the manual language. */
const SOUND_KEY = 'bombsquad.sound';
const DEFAULT_SOUND = { soundVolume: 0.7, soundMuted: false };
const loadSound = (): typeof DEFAULT_SOUND => {
  try {
    const raw = JSON.parse(localStorage.getItem(SOUND_KEY) ?? 'null') as Partial<typeof DEFAULT_SOUND> | null;
    const volume = raw?.soundVolume;
    return {
      soundVolume:
        typeof volume === 'number' && volume >= 0 && volume <= 1 ? volume : DEFAULT_SOUND.soundVolume,
      soundMuted: raw?.soundMuted === true,
    };
  } catch {
    return DEFAULT_SOUND;
  }
};
const saveSound = (soundVolume: number, soundMuted: boolean): void => {
  try {
    localStorage.setItem(SOUND_KEY, JSON.stringify({ soundVolume, soundMuted }));
  } catch {
    /* ignore (private mode / no storage) */
  }
};

interface UiState {
  manualOpen: boolean;
  /** Language of the Expert manual (Story: i18n). Persisted to localStorage. */
  manualLocale: Locale;
  /**
   * Current manual chapter (observable position, Story 5.2 AC5 — what the
   * Spectator Lounge mirrors in 9.4). null = viewer not yet positioned.
   * Write via publishManualPosition(), which also emits the typed event;
   * per-chapter scroll offsets are presentation state and stay in refs.
   */
  manualChapterId: string | null;
  activeModuleIndex: number | null;
  /**
   * `performance.now()` of the moment this client saw its bomb blow up, or null.
   * Presentation only (scenes/detonation.ts owns it): it starts the blast
   * animation and holds the bomb on screen while it plays.
   */
  detonatedAt: number | null;
  /** Sound effects only — voice has its own controls. */
  soundVolume: number;
  soundMuted: boolean;
  setSoundVolume: (volume: number) => void;
  setSoundMuted: (muted: boolean) => void;
  setManualOpen: (open: boolean) => void;
  setManualChapterId: (chapterId: string | null) => void;
  setActiveModuleIndex: (index: number | null) => void;
  setDetonatedAt: (at: number | null) => void;
  setManualLocale: (locale: Locale) => void;
}

export const useUiStore = create<UiState>((set, get) => ({
  manualOpen: false,
  manualChapterId: null,
  activeModuleIndex: null,
  detonatedAt: null,
  manualLocale: loadLocale(),
  ...loadSound(),
  setSoundVolume: (soundVolume) => {
    saveSound(soundVolume, get().soundMuted);
    set({ soundVolume });
  },
  setSoundMuted: (soundMuted) => {
    saveSound(get().soundVolume, soundMuted);
    set({ soundMuted });
  },
  setManualOpen: (manualOpen) => set({ manualOpen }),
  setManualChapterId: (manualChapterId) => set({ manualChapterId }),
  setActiveModuleIndex: (activeModuleIndex) => set({ activeModuleIndex }),
  setDetonatedAt: (detonatedAt) => set({ detonatedAt }),
  setManualLocale: (manualLocale) => {
    saveLocale(manualLocale);
    set({ manualLocale });
  },
}));

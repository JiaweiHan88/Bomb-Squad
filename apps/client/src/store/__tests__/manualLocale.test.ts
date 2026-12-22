import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The manual language is read from localStorage once, when uiStore is created:
 * each case re-imports a fresh store after seeding storage. Storage is an
 * in-memory stand-in (the test runtime's own localStorage is not usable).
 */
const KEY = 'bombsquad.manualLocale';
const store = new Map<string, string>();
const localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
};
beforeEach(() => vi.stubGlobal('localStorage', localStorage));

async function freshStore() {
  vi.resetModules();
  return (await import('../uiStore.js')).useUiStore;
}

describe('stored manual language', () => {
  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  it.each(['en', 'zh', 'ru'] as const)('restores %s', async (locale) => {
    localStorage.setItem(KEY, locale);
    expect((await freshStore()).getState().manualLocale).toBe(locale);
  });

  it('falls back to English for a missing or unknown value', async () => {
    expect((await freshStore()).getState().manualLocale).toBe('en');
    localStorage.setItem(KEY, 'fr');
    expect((await freshStore()).getState().manualLocale).toBe('en');
  });

  it('persists a switch to Russian', async () => {
    const ui = await freshStore();
    ui.getState().setManualLocale('ru');
    expect(localStorage.getItem(KEY)).toBe('ru');
    expect(ui.getState().manualLocale).toBe('ru');
  });
});

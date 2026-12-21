/** Sounds the page has played so far (dev-build log in src/audio/player.ts). */
import type { Page } from '@playwright/test';

export interface HeardSound {
  cue: string;
  note: number;
}

export function heardSounds(page: Page): Promise<HeardSound[]> {
  return page.evaluate(
    () => (window as unknown as { __E2E_SOUNDS__?: { cue: string; note: number }[] }).__E2E_SOUNDS__ ?? [],
  );
}

export async function heardCues(page: Page): Promise<string[]> {
  return (await heardSounds(page)).map((s) => s.cue);
}

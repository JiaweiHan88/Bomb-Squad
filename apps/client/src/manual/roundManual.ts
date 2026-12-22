import { CHAPTER_IDS, getEdgeworkManualPages, REFERENCE_CHAPTER_IDS, type Locale } from '@bomb-squad/shared';
import { MANUAL_MODULES } from '../modules/index.js';
import { buildChapters, type ManualChapter } from './chapters.js';

/** The chapter ids a real round's manual carries: the 11 module chapters, then the reference appendix. */
const ROUND_CHAPTER_IDS: ReadonlySet<string> = new Set([...CHAPTER_IDS, ...REFERENCE_CHAPTER_IDS]);

/**
 * The manual for a real round (preparation and active round alike): every
 * module chapter in registry order, then the reference appendix (bomb casing),
 * with the sandbox-only `dev-demo` chapter dropped. Both screens build it here
 * so the chapter numbers players memorise in preparation survive into the round.
 */
export function buildRoundManualChapters(locale: Locale): ManualChapter[] {
  const pages = [
    ...MANUAL_MODULES.flatMap((m) => m.getManualPages(locale)),
    ...getEdgeworkManualPages(locale),
  ];
  return buildChapters(pages).filter((c) => ROUND_CHAPTER_IDS.has(c.chapterId));
}

/**
 * An Expert's unlocked chapters: their assigned module chapters plus every
 * reference chapter (the casing appendix is for everyone — allocation only
 * deals out module chapters). `null` stays `null` (no restriction).
 */
export function withReferenceChapters(assigned: readonly string[] | null): string[] | null {
  if (assigned === null) return null;
  return [...new Set([...assigned, ...REFERENCE_CHAPTER_IDS])];
}

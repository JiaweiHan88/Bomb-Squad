import type { Locale } from '@bomb-squad/shared';

/**
 * Button text for each manual language, shared by every language switch (the
 * Experts' manual and the How to play page) so the two can never disagree.
 * Short codes, so three fit beside the manual's sidebar heading at 1280×720.
 * Typed by `Locale`: adding a language without a label fails to compile.
 */
export const LOCALE_LABELS: Readonly<Record<Locale, string>> = { en: 'EN', zh: '中文', ru: 'RU' };

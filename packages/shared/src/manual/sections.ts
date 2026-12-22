import type { ManualSection } from '../types/index.js';

/**
 * Every section of a page in reading order, with side-by-side groups
 * (`ManualSection.columns`) opened up: the group itself, then its columns left
 * to right. For anything that needs to find a section wherever the layout put
 * it — tests that check a table against its rule data, a text search.
 */
export function flattenManualSections(sections: readonly ManualSection[]): ManualSection[] {
  return sections.flatMap((section) => [section, ...flattenManualSections(section.columns ?? [])]);
}

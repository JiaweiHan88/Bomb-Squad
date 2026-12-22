import { useMemo } from 'react';
import ManualViewer from './ManualViewer.js';
import { buildChapters } from './chapters.js';
import { devManualPages } from './devManualFixtures.js';
import { useUiStore } from '../store/uiStore.js';

/**
 * Dev harness for the manual viewer (Story 5.2) — mounted at `/dev/manual` by
 * App.tsx, mirroring the `/dev/bomb` + DevBombHarness pattern. Feeds fixture
 * pages through the same buildChapters path real module content will use.
 * No session exists here, so navigation updates the observable uiStore
 * position but emits nothing (see publishPosition.ts).
 */
export default function DevManualHarness() {
  // Follows the stored manual language, like the real round manual does.
  const manualLocale = useUiStore((s) => s.manualLocale);
  const chapters = useMemo(() => buildChapters(devManualPages(manualLocale)), [manualLocale]);
  // No AppShell on a dev route: give the viewer the window to fill.
  return (
    <div className="flex h-dvh flex-col">
      <ManualViewer chapters={chapters} />
    </div>
  );
}

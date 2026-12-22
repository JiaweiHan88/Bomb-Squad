import HowToPlayButton from './HowToPlay.js';
import { HOW_TO_PLAY } from './copy.js';

/**
 * /dev/intro — the new-player introduction on its own, open on arrival, for
 * review. Closing it leaves a button to open it again. Dev route only (App.tsx).
 */
export default function DevIntroHarness() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-surface font-body text-ink-primary">
      <HowToPlayButton
        defaultOpen
        className="cursor-pointer rounded-md border-2 border-ink-muted px-4 py-2 font-semibold hover:border-ink-primary"
      >
        {HOW_TO_PLAY}
      </HowToPlayButton>
    </div>
  );
}

import { useGameStore } from '../store/gameStore.js';
import CopyLinkButton from './CopyLinkButton.js';
import { buildShareLink } from './shareLink.js';
import { JOIN_CODE_LABEL } from './copy.js';

/**
 * Join code + copy link in the app header while the session is in the lobby,
 * so sharing never depends on where the lobby has scrolled. Hidden once play
 * starts: new players can only join in the lobby.
 */
export default function SessionCodeChip() {
  const session = useGameStore((s) => s.session);
  if (session === null || session.status !== 'lobby') return null;

  const link = buildShareLink(window.location.origin, session.joinCode);
  return (
    <div className="flex items-center gap-3">
      <span className="font-mono text-[10px] uppercase tracking-widest text-ink-muted">
        {JOIN_CODE_LABEL}
      </span>
      <span
        className="font-mono text-lg font-semibold tracking-[0.25em] text-ink-primary"
        data-testid="join-code"
        title={link}
      >
        {session.joinCode}
      </span>
      <CopyLinkButton link={link} variant="secondary" className="px-3! py-1! text-sm!" />
    </div>
  );
}

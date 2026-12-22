import { useEffect, useRef, useState } from 'react';
import type { ErrorPayload, SessionState } from '@bomb-squad/shared';
import { useGameStore } from '../store/gameStore.js';
import { getSocket } from '../net/socket.js';
import ConfirmButton from './ConfirmButton.js';
import { selectIsFacilitator } from './selectors.js';
import {
  FACILITATOR_MENU,
  ABORT_ROUND,
  ABORT_ROUND_HINT,
  END_GAME_NOW,
  END_GAME_NOW_HINT,
  CLOSE_SESSION,
  CLOSE_SESSION_HINT,
} from './copy.js';

/** Rejections from this menu's three actions, shown inline in the panel. */
const MENU_ERROR_CODES: ReadonlySet<string> = new Set([
  'NO_LIVE_ROUND',
  'ROUND_ABORT_FAILED',
  'NOTHING_PLAYED',
  'SESSION_END_FAILED',
  'SESSION_CLOSE_FAILED',
]);

/** "End game now" needs at least one played round to end on. A round-1
 * preparation cancels back to the lobby, so it has nothing to end. */
function canEndEarly(session: SessionState): boolean {
  if (session.status === 'active' || session.status === 'between-rounds') return true;
  return (
    session.status === 'preparation' &&
    (session.roundNumber >= 2 || session.retryingTeamId !== undefined)
  );
}

/**
 * Facilitator controls (playtest 2026-12-22) in the app header, so they are
 * reachable in every phase: abort the live round, end the game early, close the
 * session. Each action is the two-step ConfirmButton. Only the session's
 * facilitator sees the menu; the server re-checks authority on every emit.
 */
export default function FacilitatorMenu() {
  const session = useGameStore((s) => s.session);
  const selfId = useGameStore((s) => s.myPlayerId);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const status = session?.status;

  useEffect(() => {
    const socket = getSocket();
    const onError = (payload: ErrorPayload) => {
      if (MENU_ERROR_CODES.has(payload.code)) {
        setError(payload.message);
        setOpen(true);
      }
    };
    socket.on('ERROR', onError);
    return () => {
      socket.off('ERROR', onError);
    };
  }, []);

  // A phase change means the action landed (or the options changed): fold away.
  useEffect(() => {
    setOpen(false);
    setError(null);
  }, [status]);

  // Close on a click outside or Escape.
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (session === null || !selectIsFacilitator(session, selfId)) return null;

  const emit = (fn: () => void) => () => {
    setError(null);
    fn();
  };

  const actions = [
    session.status === 'active' && {
      key: 'abort',
      label: ABORT_ROUND,
      hint: ABORT_ROUND_HINT,
      run: emit(() => getSocket().emit('ROUND_ABORT')),
    },
    canEndEarly(session) && {
      key: 'end',
      label: END_GAME_NOW,
      hint: END_GAME_NOW_HINT,
      run: emit(() => getSocket().emit('SESSION_END', { early: true })),
    },
    {
      key: 'close',
      label: CLOSE_SESSION,
      hint: CLOSE_SESSION_HINT,
      run: emit(() => getSocket().emit('SESSION_CLOSE')),
    },
  ].filter((a): a is { key: string; label: string; hint: string; run: () => void } => a !== false);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        data-testid="facilitator-menu"
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1.5 rounded-md border border-ink-muted/40 px-3 py-1.5 font-mono text-xs uppercase tracking-widest text-ink-muted transition-colors hover:border-ink-primary hover:text-ink-primary"
      >
        {FACILITATOR_MENU}
        <span aria-hidden="true">{open ? '▴' : '▾'}</span>
      </button>
      {open && (
        <div
          role="group"
          aria-label={FACILITATOR_MENU}
          data-testid="facilitator-menu-panel"
          className="absolute right-0 top-full z-[60] mt-2 flex w-80 flex-col gap-4 rounded-lg border border-ink-muted/30 bg-surface-raised p-4 shadow-xl"
        >
          {actions.map((a) => (
            <div key={a.key} data-testid={`facilitator-action-${a.key}`} className="flex flex-col gap-2">
              <ConfirmButton label={a.label} onConfirm={a.run} />
              <p className="text-xs text-ink-muted">{a.hint}</p>
            </div>
          ))}
          {error !== null && (
            <p role="alert" className="text-sm text-led-red">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

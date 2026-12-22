import { useEffect, useState } from 'react';
import type { ErrorPayload, PlayerInfo, PlayerRole, SessionState } from '@bomb-squad/shared';
import { getSocket } from '../net/socket.js';
import { useGameStore } from '../store/gameStore.js';
import { useSeatReclaimStore } from '../store/seatReclaimStore.js';
import { selectIsFacilitator } from './selectors.js';
import Button from './Button.js';
import {
  HELD_DECLINED_TITLE,
  HELD_DISMISS_CTA,
  HELD_LOST_BODY,
  HELD_LOST_TITLE,
  HELD_STOP_CTA,
  HELD_WAITING_BODY,
  HELD_WAITING_TITLE,
  RECLAIM_AS_NEW_CTA,
  RECLAIM_DECLINE_CTA,
  RECLAIM_EYEBROW,
  RECLAIM_NO_SEATS,
  RECLAIM_NO_TEAM,
  RECLAIM_PICK_SEAT,
  ROLE_DEFUSER,
  ROLE_EXPERT,
  ROLE_FACILITATOR,
  ROLE_SPECTATOR,
  TEAM_A,
  TEAM_B,
  reclaimMoreWaiting,
  reclaimTitle,
} from './copy.js';

/** Rejections of the Facilitator's answer, shown inline in the prompt. */
const DECIDE_ERROR_CODES: ReadonlySet<string> = new Set([
  'SEAT_TAKEN',
  'INVALID_SEAT',
  'SEAT_RECLAIM_GONE',
  'SEAT_RECLAIM_FAILED',
  'SESSION_NOT_JOINABLE',
  'SESSION_FULL',
]);

const ROLE_LABEL: Record<PlayerRole, string> = {
  defuser: ROLE_DEFUSER,
  expert: ROLE_EXPERT,
  spectator: ROLE_SPECTATOR,
  facilitator: ROLE_FACILITATOR,
};

function seatDetail(seat: PlayerInfo): string {
  const team = seat.teamId === 'A' ? TEAM_A : seat.teamId === 'B' ? TEAM_B : RECLAIM_NO_TEAM;
  return `${team} · ${ROLE_LABEL[seat.role]}`;
}

const sameName = (a: string, b: string): boolean =>
  a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * Seat reclaim, both ends (see the server's `session/seatReclaim.ts`).
 *
 * A player who dropped and lost their tab has no way to prove who they were, so
 * when they join by code mid-game the server holds the join and asks the
 * Facilitator. This renders that question for the Facilitator, and the wait (or
 * the refusal) for the joiner. Mounted once in the app shell, over every phase:
 * the question can arrive mid-round, mid-pause or between rounds.
 */
export default function SeatReclaim() {
  const session = useGameStore((s) => s.session);
  const myPlayerId = useGameStore((s) => s.myPlayerId);
  const held = useSeatReclaimStore((s) => s.held);
  const requests = useSeatReclaimStore((s) => s.requests);

  // A held join belongs to a tab with no session. If one is somehow still
  // marked once a session is on screen, it has been answered: show nothing.
  if (session === null) return held === 'none' ? null : <HeldJoinNotice />;
  if (!selectIsFacilitator(session, myPlayerId) || requests.length === 0) return null;
  return <FacilitatorPrompt session={session} />;
}

/** The joiner's side: waiting on the Facilitator, or the answer was no. */
function HeldJoinNotice() {
  const held = useSeatReclaimStore((s) => s.held);
  const message = useSeatReclaimStore((s) => s.heldMessage);
  const setHeld = useSeatReclaimStore((s) => s.setHeld);

  const stopWaiting = () => {
    getSocket().emit('SEAT_RECLAIM_CANCEL');
    setHeld('none');
  };

  const waiting = held === 'waiting';
  const title = waiting ? HELD_WAITING_TITLE : held === 'lost' ? HELD_LOST_TITLE : HELD_DECLINED_TITLE;
  const body = waiting ? HELD_WAITING_BODY : held === 'lost' ? HELD_LOST_BODY : (message ?? '');

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-6"
      data-testid="held-join"
      data-state={held}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="held-join-title"
        className="flex w-full max-w-md flex-col gap-4 rounded-lg border border-ink-muted/30 bg-surface-raised p-8 shadow-xl"
      >
        <h2 id="held-join-title" className="font-mono text-sm font-semibold uppercase tracking-widest">
          {title}
        </h2>
        <p role={waiting ? 'status' : 'alert'} className="text-ink-primary">
          {body}
        </p>
        <div className="flex justify-end">
          {waiting ? (
            <Button variant="secondary" data-testid="held-join-stop" onClick={stopWaiting}>
              {HELD_STOP_CTA}
            </Button>
          ) : (
            <Button variant="secondary" data-testid="held-join-dismiss" onClick={() => setHeld('none')} autoFocus>
              {HELD_DISMISS_CTA}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * The Facilitator's side: one held join at a time (oldest first), pinned to a
 * corner rather than modal — it can arrive while the Facilitator is mid-defuse
 * on a team of their own (Story 9.5), and must never cover the bomb.
 */
function FacilitatorPrompt({ session }: { session: SessionState }) {
  const requests = useSeatReclaimStore((s) => s.requests);
  const request = requests[0];
  const [error, setError] = useState<string | null>(null);
  const requestId = request?.requestId;

  // Server refusals of an answer land as typed ERRORs; show them in the prompt.
  // Subscribed only while a prompt is up, so the socket certainly exists.
  useEffect(() => {
    if (requestId === undefined) return;
    setError(null);
    const socket = getSocket();
    const onError = (payload: ErrorPayload) => {
      if (DECIDE_ERROR_CODES.has(payload.code)) setError(payload.message);
    };
    socket.on('ERROR', onError);
    return () => {
      socket.off('ERROR', onError);
    };
  }, [requestId]);

  if (request === undefined) return null;

  // Seats the server offered that still exist in the roster we hold.
  const seats = request.seatPlayerIds
    .map((id) => session.players[id])
    .filter((p): p is PlayerInfo => p !== undefined);

  const decide = (
    answer: { action: 'seat'; playerId: string } | { action: 'new' } | { action: 'decline' },
  ) => {
    setError(null);
    getSocket().emit('SEAT_RECLAIM_DECIDE', { requestId: request.requestId, ...answer });
  };

  return (
    <aside
      role="dialog"
      aria-labelledby="seat-reclaim-title"
      data-testid="seat-reclaim-prompt"
      className="fixed bottom-4 right-4 z-[70] flex w-96 max-w-[calc(100vw-2rem)] flex-col gap-3 rounded-lg border border-brass bg-surface-raised p-5 shadow-xl"
    >
      <div>
        <p className="font-mono text-xs uppercase tracking-widest text-ink-muted">{RECLAIM_EYEBROW}</p>
        <h2 id="seat-reclaim-title" className="text-lg font-semibold" data-testid="seat-reclaim-name">
          {reclaimTitle(request.displayName)}
        </h2>
      </div>

      {seats.length > 0 ? (
        <>
          <p className="text-sm text-ink-muted">{RECLAIM_PICK_SEAT}</p>
          <ul className="flex flex-col gap-2">
            {seats.map((seat) => (
              <li key={seat.playerId}>
                <Button
                  // The seat carrying the joiner's own name is the likely answer.
                  variant={sameName(seat.displayName, request.displayName) ? 'primary' : 'secondary'}
                  data-testid={`seat-reclaim-seat-${seat.playerId}`}
                  onClick={() => decide({ action: 'seat', playerId: seat.playerId })}
                  className="w-full"
                >
                  <span className="flex min-w-0 flex-1 items-center justify-between gap-3">
                    <span className="truncate">{seat.displayName}</span>
                    <span className="font-mono text-xs font-normal uppercase tracking-widest opacity-80">
                      {seatDetail(seat)}
                    </span>
                  </span>
                </Button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="text-sm text-ink-muted">{RECLAIM_NO_SEATS}</p>
      )}

      {error !== null && (
        <p role="alert" className="text-sm text-led-red">
          {error}
        </p>
      )}

      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          data-testid="seat-reclaim-decline"
          onClick={() => decide({ action: 'decline' })}
          className="rounded px-1 font-mono text-xs uppercase tracking-widest text-ink-muted underline-offset-4 hover:text-ink-primary hover:underline"
        >
          {RECLAIM_DECLINE_CTA}
        </button>
        {request.canJoinAsNew && (
          <Button variant="secondary" data-testid="seat-reclaim-new" onClick={() => decide({ action: 'new' })}>
            {RECLAIM_AS_NEW_CTA}
          </Button>
        )}
      </div>

      {requests.length > 1 && (
        <p className="font-mono text-xs text-ink-muted" data-testid="seat-reclaim-more">
          {reclaimMoreWaiting(requests.length - 1)}
        </p>
      )}
    </aside>
  );
}

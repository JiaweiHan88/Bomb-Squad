import { create } from 'zustand';
import type { SeatReclaimRequestPayload } from '@bomb-squad/shared';

/**
 * Seat reclaim — the client half of the server's held joins (see the server's
 * `session/seatReclaim.ts`). A mirror of what the server last said, nothing more:
 *
 * - Facilitator side: `requests`, the held joins awaiting an answer (oldest first).
 * - Joiner side: `held`, where this tab's own SESSION_JOIN stands when the server
 *   held it instead of admitting or refusing it.
 *
 * Kept out of `gameStore` because none of it is session state: a held joiner has
 * no session yet, and the Facilitator's prompts survive nothing (the server
 * re-sends them on reconnect).
 */
export type HeldJoin =
  /** No join of ours is held. */
  | 'none'
  /** The Facilitator has been asked; no answer yet. */
  | 'waiting'
  /** Not let in — `heldMessage` says why, in the server's words. */
  | 'declined'
  /** The connection dropped while we waited; the server forgot the request. */
  | 'lost';

interface SeatReclaimState {
  requests: SeatReclaimRequestPayload[];
  held: HeldJoin;
  heldMessage: string | null;
  /** Add a request, or replace the one with the same id in place (seat lists refresh). */
  upsertRequest: (request: SeatReclaimRequestPayload) => void;
  closeRequest: (requestId: string) => void;
  clearRequests: () => void;
  setHeld: (held: HeldJoin, message?: string) => void;
}

export const useSeatReclaimStore = create<SeatReclaimState>((set) => ({
  requests: [],
  held: 'none',
  heldMessage: null,
  upsertRequest: (request) =>
    set((state) => ({
      requests: state.requests.some((r) => r.requestId === request.requestId)
        ? state.requests.map((r) => (r.requestId === request.requestId ? request : r))
        : [...state.requests, request],
    })),
  closeRequest: (requestId) =>
    set((state) => ({ requests: state.requests.filter((r) => r.requestId !== requestId) })),
  clearRequests: () => set({ requests: [] }),
  setHeld: (held, message) => set({ held, heldMessage: message ?? null }),
}));

/**
 * Seat reclaim (playtest 2026-12-22).
 *
 * A player's seat is bound to a secret reattach token that lives only in their
 * tab's sessionStorage. Lose the tab (crash, other device, closed window) and
 * the token is gone: the seat stays on the roster with nobody behind it, and a
 * mid-round disconnect pause that waits on that seat can never be resumed.
 *
 * The way back is the join code plus the Facilitator's say-so. When someone
 * joins by code while seats sit dropped outside the lobby, the join is HELD as a
 * reclaim request and the Facilitator is asked what to do with it: hand over one
 * of the dropped seats, admit a new player, or decline. Handing over a seat
 * rotates its reattach token, so the lost tab can never come back as that player.
 *
 * This module owns the pieces with no socket in them — the pending-request
 * registry (in memory: a request is only as durable as the joiner's socket,
 * which is also in memory), the "which seats are dropped" projection, and the
 * decide-payload boundary check. The handler wires them to the sockets.
 */
import { randomUUID } from 'node:crypto';
import type { PlayerRole, SessionState } from '@bomb-squad/shared';
import { isSessionFacilitator } from '@bomb-squad/shared';

/** Most requests one session will hold at once — a held join costs the
 * Facilitator attention, so a flood is refused rather than queued. */
export const MAX_PENDING_RECLAIMS = 8;

/** One held SESSION_JOIN, waiting on the Facilitator. */
export interface ReclaimRequest {
  requestId: string;
  sessionId: string;
  /** The joiner's live socket — the request dies with it. */
  socketId: string;
  /** What the joiner typed; used as-is only if they are admitted as a new player. */
  displayName: string;
  role: PlayerRole;
}

export interface ReclaimRegistry {
  /**
   * Hold a join. A socket holds at most one request: asking again replaces the
   * name/role/session and keeps the `requestId` (the Facilitator's prompt
   * updates in place). Returns null when the session is already at
   * {@link MAX_PENDING_RECLAIMS}.
   */
  open(args: Omit<ReclaimRequest, 'requestId'>): ReclaimRequest | null;
  get(requestId: string): ReclaimRequest | undefined;
  forSocket(socketId: string): ReclaimRequest | undefined;
  forSession(sessionId: string): ReclaimRequest[];
  /** Drop a request. Returns it if it was open. */
  close(requestId: string): ReclaimRequest | undefined;
}

export function createReclaimRegistry(): ReclaimRegistry {
  const byId = new Map<string, ReclaimRequest>();
  const idBySocket = new Map<string, string>();

  const forSession = (sessionId: string): ReclaimRequest[] =>
    [...byId.values()].filter((r) => r.sessionId === sessionId);

  return {
    open(args) {
      const existingId = idBySocket.get(args.socketId);
      const existing = existingId !== undefined ? byId.get(existingId) : undefined;
      if (existing === undefined || existing.sessionId !== args.sessionId) {
        if (forSession(args.sessionId).length >= MAX_PENDING_RECLAIMS) return null;
      }
      // A socket that re-asks for a DIFFERENT session gets a fresh id, so the
      // first session's Facilitator can be told the old one closed.
      if (existing !== undefined && existing.sessionId !== args.sessionId) {
        byId.delete(existing.requestId);
      }
      const requestId =
        existing !== undefined && existing.sessionId === args.sessionId
          ? existing.requestId
          : randomUUID();
      const request: ReclaimRequest = { requestId, ...args };
      byId.set(requestId, request);
      idBySocket.set(args.socketId, requestId);
      return request;
    },
    get: (requestId) => byId.get(requestId),
    forSocket(socketId) {
      const id = idBySocket.get(socketId);
      return id !== undefined ? byId.get(id) : undefined;
    },
    forSession,
    close(requestId) {
      const request = byId.get(requestId);
      if (request === undefined) return undefined;
      byId.delete(requestId);
      if (idBySocket.get(request.socketId) === requestId) idBySocket.delete(request.socketId);
      return request;
    },
  };
}

/** The slice of a server socket this module reads. */
interface SocketIdentity {
  data: { sessionId?: string; playerId?: string };
}

/** Durable ids of every player with a live socket in this session right now. */
export function connectedPlayerIds(
  sockets: Iterable<SocketIdentity>,
  sessionId: string,
): Set<string> {
  const ids = new Set<string>();
  for (const socket of sockets) {
    if (socket.data.sessionId === sessionId && socket.data.playerId !== undefined) {
      ids.add(socket.data.playerId);
    }
  }
  return ids;
}

/**
 * The seats a joiner could be handed: on the roster, nobody connected. The
 * Facilitator's own seat is never offered — it carries the session's authority,
 * and the only person who could approve handing it over is the one who is gone.
 *
 * Seats whose name matches what the joiner typed (case- and space-insensitive)
 * come first, so the likely answer is the first button; roster order otherwise.
 */
export function droppedSeatIds(
  state: SessionState,
  connected: ReadonlySet<string>,
  joinerName?: string,
): string[] {
  const seats = Object.values(state.players).filter(
    (p) => !connected.has(p.playerId) && !isSessionFacilitator(state, p.playerId),
  );
  const wanted = normalizeName(joinerName ?? '');
  const matches = (name: string): boolean => wanted !== '' && normalizeName(name) === wanted;
  return [
    ...seats.filter((p) => matches(p.displayName)),
    ...seats.filter((p) => !matches(p.displayName)),
  ].map((p) => p.playerId);
}

function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** Phases that admit a brand-new player (mirrors the SESSION_JOIN join window). */
export function admitsNewPlayers(state: SessionState): boolean {
  return state.status === 'lobby' || state.status === 'between-rounds';
}

export type SeatReclaimDecideParseResult =
  | { ok: true; requestId: string; action: 'seat'; playerId: string }
  | { ok: true; requestId: string; action: 'new' }
  | { ok: true; requestId: string; action: 'decline' }
  | { ok: false; message: string };

/**
 * Boundary validation for the untrusted SEAT_RECLAIM_DECIDE payload. Bounds both
 * opaque ids (1–128 chars) and rebuilds a fresh object, so extra or malformed
 * keys are inert.
 */
export function parseSeatReclaimDecidePayload(payload: unknown): SeatReclaimDecideParseResult {
  if (payload === null || typeof payload !== 'object') {
    return { ok: false, message: 'payload must be an object' };
  }
  const { requestId, action, playerId } = payload as {
    requestId?: unknown;
    action?: unknown;
    playerId?: unknown;
  };
  const isId = (v: unknown): v is string =>
    typeof v === 'string' && v.length >= 1 && v.length <= 128;
  if (!isId(requestId)) {
    return { ok: false, message: 'requestId must be a 1–128 character string' };
  }
  if (action === 'new' || action === 'decline') return { ok: true, requestId, action };
  if (action === 'seat') {
    if (!isId(playerId)) {
      return { ok: false, message: 'playerId must be a 1–128 character string' };
    }
    return { ok: true, requestId, action, playerId };
  }
  return { ok: false, message: "action must be 'seat', 'new' or 'decline'" };
}

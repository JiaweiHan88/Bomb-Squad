import type {
  SessionCreatePayload,
  SessionCreatedPayload,
  SessionJoinPayload,
  TeamAssignPayload,
  RoundConfigurePayload,
  ModuleInteractPayload,
  RoundRetryPayload,
  LifelineSendPayload,
  ManualPositionPayload,
  VoiceTokenRequestPayload,
  VoiceTokenGrantPayload,
  VoiceTokenErrorPayload,
  PlayerRemovePayload,
  PlayerReadyPayload,
  SessionEndPayload,
  SeatReclaimDecidePayload,
} from './payloads.js';

/**
 * Events the client may send to the server.
 *
 * Wire the server socket as:
 *   new Server<ClientToServerEvents, ServerToClientEvents>(httpServer)
 * Wire the client socket as:
 *   io(url) as Socket<ServerToClientEvents, ClientToServerEvents>
 * Note: Server<C,S> and Socket<S,C> swap the generic parameter order.
 *
 * Once typed, socket.emit('unknown_string', data) is a compile-time error.
 * Event names follow SCREAMING_SNAKE_CASE per project convention.
 *
 * Events that the client needs a direct response to use a Socket.IO ack
 * callback (last parameter) rather than relying on a follow-up broadcast.
 */
export interface ClientToServerEvents {
  SESSION_CREATE: (payload: SessionCreatePayload, ack: (result: SessionCreatedPayload) => void) => void;
  SESSION_JOIN: (payload: SessionJoinPayload) => void;
  /** Facilitator-only (Story 2.7). Removes a player from the lobby roster by
   * durable playerId. No ack: success = SESSION_STATE broadcast + SESSION_REMOVED
   * to the target; failure = typed ERROR to the caller. */
  PLAYER_REMOVE: (payload: PlayerRemovePayload) => void;
  /** Facilitator-only (seat reclaim). Answers a SEAT_RECLAIM_REQUEST: hand the
   * joiner a dropped seat, admit them as a new player, or decline. No ack: the
   * Facilitator gets SEAT_RECLAIM_CLOSED, the joiner SESSION_IDENTITY +
   * SESSION_STATE (let in) or SEAT_RECLAIM_DECLINED; a refusal is a typed ERROR. */
  SEAT_RECLAIM_DECIDE: (payload: SeatReclaimDecidePayload) => void;
  /** Joiner withdraws their own pending reclaim request. No payload, no ack. */
  SEAT_RECLAIM_CANCEL: () => void;
  TEAM_ASSIGN: (payload: TeamAssignPayload) => void;
  /** A player toggles their OWN ready state (Story 2.5). The first self-service
   * mutation — no facilitator gate, no playerId on the wire (the server resolves
   * the caller from socket.data.playerId). No ack: success = SESSION_STATE
   * broadcast, failure = typed ERROR to the caller. */
  PLAYER_READY: (payload: PlayerReadyPayload) => void;
  ROUND_CONFIGURE: (payload: RoundConfigurePayload) => void;
  /** Facilitator-only. Opens the Preparation phase for the next round (Story 8.3).
   * No ack: success is the SESSION_STATE broadcast, failure a typed ERROR. */
  PREPARATION_OPEN: () => void;
  /** Facilitator-only. Returns Preparation to the lobby for the same round
   * (Story 8.3) — the inverse of PREPARATION_OPEN. No ack: success is the
   * SESSION_STATE broadcast, failure a typed ERROR. */
  PREPARATION_CANCEL: () => void;
  ROUND_START: () => void;
  /** Facilitator-only. Ends a COMPLETED relay (Story 8.10): archives the session to
   * Postgres (single transaction) and transitions to `'ended'` with the final
   * scoreboard. Only valid from `'between-rounds'` once `isRelayComplete` — unless
   * `{ early: true }`, which also ends an unfinished relay from `'between-rounds'`,
   * or from `'active'` after aborting the live round. No ack: success is the
   * SESSION_STATE broadcast (status `'ended'`), failure a typed ERROR. */
  SESSION_END: (payload?: SessionEndPayload) => void;
  /** Facilitator-only. Stops the live round: every still-playing team resolves as
   * `'aborted'` (full-timer penalty, retryable) and the session moves to
   * `'between-rounds'`. Valid only while `'active'`, paused or not. No ack. */
  ROUND_ABORT: () => void;
  /** Facilitator-only. Closes the session for everyone in any phase: every member
   * gets SESSION_REMOVED and drops to the landing page, and all of the session's
   * server state (join code included) is deleted, so the old link stops working.
   * An unfinished game is NOT archived. No ack. */
  SESSION_CLOSE: () => void;
  /** Facilitator-only. Starts a NEW GAME in the same session: `'ended'` → `'lobby'`,
   * keeping the join code, roster, teams and round config while clearing scores.
   * Only valid from `'ended'`. No ack: success is the SESSION_STATE broadcast
   * (status `'lobby'`), failure a typed ERROR. */
  SESSION_RESTART: () => void;
  MODULE_INTERACT: (payload: ModuleInteractPayload) => void;
  MANUAL_NAVIGATE: (payload: ManualPositionPayload) => void;
  FACILITATOR_PAUSE: () => void;
  FACILITATOR_RESUME: () => void;
  ROUND_RETRY: (payload: RoundRetryPayload) => void;
  LIFELINE_SEND: (payload: LifelineSendPayload) => void;
  /**
   * Request a role-scoped LiveKit voice token (Story 3.1). Uses an ack callback
   * because the requester needs the token back directly, not via a broadcast.
   * The payload carries no room/role — the server derives the scope from the
   * authoritative session state for this socket. On failure the ack receives a
   * `VoiceTokenErrorPayload` and no token is minted.
   */
  VOICE_TOKEN: (
    payload: VoiceTokenRequestPayload,
    ack: (result: VoiceTokenGrantPayload | VoiceTokenErrorPayload) => void,
  ) => void;
}

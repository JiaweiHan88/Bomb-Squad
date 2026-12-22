import type {
  ModuleUpdate,
  StrikePayload,
  RoundEndPayload,
  ScoreboardPayload,
  LifelineToastPayload,
  LifelineTokensPayload,
  PauseResumePayload,
  ErrorPayload,
  ExpertManualPositionPayload,
  ExpertChapterAssignmentPayload,
  SessionIdentityPayload,
  SessionRemovedPayload,
  SeatReclaimRequestPayload,
  SeatReclaimClosedPayload,
  SeatReclaimDeclinedPayload,
} from './payloads.js';
import type { SessionState } from '../types/session.js';
import type { BombState } from '../types/bomb.js';
import type { TimerState } from '../types/timer.js';

/**
 * Events the server emits to clients.
 *
 * Wire the server socket as:
 *   new Server<ClientToServerEvents, ServerToClientEvents>(httpServer)
 * Wire the client socket as:
 *   io(url) as Socket<ServerToClientEvents, ClientToServerEvents>
 * Note: Server<C,S> and Socket<S,C> swap the generic parameter order.
 *
 * Once typed, socket.emit('unknown_string', data) is a compile-time error.
 * Event names follow SCREAMING_SNAKE_CASE per project convention.
 */
export interface ServerToClientEvents {
  SESSION_STATE: (state: SessionState) => void;
  /** Private identity packet (Story 2.7) — unicast to the owning socket on
   * create/join/reconnect-restore. Carries the secret reattachToken; never
   * broadcast, never logged. */
  SESSION_IDENTITY: (payload: SessionIdentityPayload) => void;
  /** Sent to a client the Facilitator removed (Story 2.7). The client drops to
   * Landing and shows the notice. */
  SESSION_REMOVED: (payload: SessionRemovedPayload) => void;
  /** Seat reclaim: unicast to the Facilitator — someone joining by code may be
   * a dropped player coming back. Upsert by `requestId`. */
  SEAT_RECLAIM_REQUEST: (payload: SeatReclaimRequestPayload) => void;
  /** Seat reclaim: unicast to the Facilitator — that request is no longer open. */
  SEAT_RECLAIM_CLOSED: (payload: SeatReclaimClosedPayload) => void;
  /** Seat reclaim: unicast to the joiner — their SESSION_JOIN is held while the
   * Facilitator decides. Followed by SESSION_IDENTITY + SESSION_STATE (let in)
   * or SEAT_RECLAIM_DECLINED. */
  SEAT_RECLAIM_PENDING: () => void;
  /** Seat reclaim: unicast to the joiner — not let in. */
  SEAT_RECLAIM_DECLINED: (payload: SeatReclaimDeclinedPayload) => void;
  BOMB_INIT: (state: BombState) => void;
  MODULE_UPDATE: (update: ModuleUpdate) => void;
  TIMER_UPDATE: (timer: TimerState) => void;
  STRIKE: (payload: StrikePayload) => void;
  BOMB_DEFUSED: (payload: RoundEndPayload) => void;
  BOMB_EXPLODED: (payload: RoundEndPayload) => void;
  SCOREBOARD: (payload: ScoreboardPayload) => void;
  LIFELINE_TOAST: (payload: LifelineToastPayload) => void;
  /** Story 9.2: a spectator's OWN lifeline-token count. Targeted per-player
   * (never broadcast, never on SESSION_STATE) — server-driven only, no
   * client→server counterpart. Sent after a grant at round completion and
   * re-sent on reconnect. */
  LIFELINE_TOKENS: (payload: LifelineTokensPayload) => void;
  EXPERT_MANUAL_POSITION: (payload: ExpertManualPositionPayload) => void;
  /** Story 9.1: an Expert's OWN chapter assignment for a restricted round.
   * Targeted per-Expert (never broadcast) — server-driven only, no client→server
   * counterpart. */
  EXPERT_CHAPTER_ASSIGNMENT: (payload: ExpertChapterAssignmentPayload) => void;
  PAUSED: (payload: PauseResumePayload) => void;
  RESUMED: (payload: PauseResumePayload) => void;
  ERROR: (payload: ErrorPayload) => void;
}

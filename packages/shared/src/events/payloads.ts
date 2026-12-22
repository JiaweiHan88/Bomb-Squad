import type { SessionState, TeamId, PlayerRole, RoundConfig } from '../types/session.js';
import type { BombState, StrikeCount } from '../types/bomb.js';
import type { ModuleState } from '../types/module.js';
import type { TimerState } from '../types/timer.js';

// Re-export core types used in payloads so consumers can import from events alone
export type { SessionState, TeamId, PlayerRole, RoundConfig, BombState, TimerState, StrikeCount };

// ─── Client → Server payloads ────────────────────────────────────────────────

export interface SessionCreatePayload {
  config?: Partial<RoundConfig>;
}

/**
 * Server acknowledgement for SESSION_CREATE. Delivered via the event's ack
 * callback so the creating client learns the new identifiers without racing a
 * subsequent broadcast.
 */
export interface SessionCreatedPayload {
  sessionId: string;
  joinCode: string;
}

export interface SessionJoinPayload {
  joinCode: string;
  displayName: string;
  role: PlayerRole;
}

/**
 * Facilitator-authored request to remove a player from the lobby roster
 * (Story 2.7). Carries the target's durable `playerId` — never a `socket.id`.
 * No ack: success is the SESSION_STATE broadcast + a SESSION_REMOVED notice to
 * the target; failure is a typed ERROR to the facilitator.
 */
export interface PlayerRemovePayload {
  playerId: string;
}

export interface TeamAssignPayload {
  playerId: string;
  teamId: TeamId;
  role: PlayerRole;
}

/**
 * A player toggling their OWN ready state in the lobby (Story 2.5). Carries no
 * `playerId`: a player may only set their own ready, so the server resolves the
 * caller from `socket.data.playerId` (the durable-id model, Story 2.7) — the
 * same "server resolves the identity, never trust a client-supplied one" rule
 * TEAM_ASSIGN follows for its target, applied here to the self. No ack: success
 * is the SESSION_STATE broadcast; failure is a typed ERROR to the caller.
 */
export interface PlayerReadyPayload {
  isReady: boolean;
}

export interface RoundConfigurePayload {
  config: RoundConfig;
}

export interface ModuleInteractPayload {
  teamId: TeamId;
  /**
   * Index into `BombState.modules`. Untrusted client input — the server MUST
   * bounds-check (`0 <= moduleIndex < modules.length`) before dereferencing.
   * Invariant: identifies the same module as `modules[moduleIndex].moduleId`.
   */
  moduleIndex: number;
  /** Module-specific action data. Validated and bounds-checked server-side before reaching a reducer. */
  action: unknown;
}

export interface RoundRetryPayload {
  teamId: TeamId;
}

export interface LifelineSendPayload {
  /** ID of a hint from the fixed pre-defined list. No free text allowed. */
  promptId: string;
}

/**
 * Expert manual navigation (Story 5.2 → consumed by Spectator Lounge, 9.4).
 * Untrusted client input — the server MUST validate (kebab-case chapter id,
 * bounded length) before persisting or rebroadcasting.
 */
export interface ManualPositionPayload {
  /** Chapter identifier in kebab-case, e.g. "wires". */
  chapterId: string;
}

// ─── Server → Client payloads ────────────────────────────────────────────────

export interface ModuleUpdate {
  /**
   * Index into `BombState.modules`. Invariant: `modules[moduleIndex].moduleId`
   * equals `state.moduleId`. Bomb-level changes (strikes, timer) are NOT bundled
   * here — they arrive via the dedicated STRIKE / TIMER_UPDATE events, which are
   * the single source of truth for those values.
   */
  moduleIndex: number;
  state: ModuleState<unknown>;
}

export interface StrikePayload {
  teamId: TeamId;
  /** New authoritative strike total (absolute, not a delta). */
  strikes: StrikeCount;
  timer: TimerState;
}

export interface RoundEndPayload {
  teamId: TeamId;
  /** Elapsed defuse time in ms. For failures, time at the moment of failure. */
  elapsedMs: number;
  /** BOMB_EXPLODED only: true when the Facilitator stopped the round
   * (`'aborted'`), so the client shows ROUND ABORTED instead of a detonation. */
  aborted?: boolean;
}

export interface ScoreboardPayload {
  /**
   * Per-team standings. `Partial` because a team may be absent (e.g. a session
   * scored before team B ever formed) — mirrors `SessionState.teams`.
   * `rounds[i]` is the elapsed defuse time in ms for round i; success vs failure
   * is conveyed by the BOMB_DEFUSED / BOMB_EXPLODED events, not encoded here.
   */
  teams: Partial<Record<TeamId, { cumulativeTimeMs: number; rounds: number[] }>>;
  winnerTeamId?: TeamId;
  /**
   * Teams whose JUST-RESOLVED round was a failure (`exploded` / `time-expired`)
   * — Story 8.8. Drives the Facilitator's "Retry round" affordance on the
   * between-rounds scoreboard (a defused round offers no retry). Empty/absent
   * when no team failed the round. The server remains the authority — the
   * `ROUND_RETRY` handler re-checks eligibility regardless of what the client shows.
   */
  failedTeams?: TeamId[];
}

export interface LifelineToastPayload {
  promptId: string;
  fromName: string;
}

/**
 * A spectator's OWN current lifeline-token count (Story 9.2). Delivered targeted
 * to exactly one socket — the earner — after a grant at round completion, and
 * re-sent on reconnect. Carries ONLY the recipient's own count: no playerId, no
 * map, no other spectator's data ever rides this event. The token map itself is
 * server-side only (Redis `lifelinesKey`) and never placed on SESSION_STATE.
 */
export interface LifelineTokensPayload {
  count: number;
}

export interface PauseResumePayload {
  reason: string;
}

export interface ErrorPayload {
  code: string;
  message: string;
  recoverable: boolean;
}

/**
 * Private identity packet (Story 2.7) sent to exactly one socket — the owner —
 * on create/join and on a successful reconnect-restore. The `reattachToken` is
 * a SECRET (the reconnect credential): it is never part of SessionState (which
 * the whole room receives) and is never logged. The client persists this to
 * sessionStorage and presents the token via the Socket.IO handshake `auth` on
 * (re)connect. `playerId` is the public, durable roster/authority key.
 */
export interface SessionIdentityPayload {
  sessionId: string;
  playerId: string;
  reattachToken: string;
}

/**
 * Notice sent to a client that the Facilitator removed from the session
 * (Story 2.7). The client clears its stored identity, drops to Landing, and
 * renders `message` verbatim (server-authored, human-readable).
 */
export interface SessionRemovedPayload {
  message: string;
}

/**
 * Seat reclaim (playtest 2026-12-22). A player who dropped and lost their tab has
 * no reattach token, so their seat is stranded. When someone joins by code while
 * seats sit dropped outside the lobby, the server holds the join and asks the
 * Facilitator instead — this is that question, unicast to the Facilitator only.
 *
 * `seatPlayerIds` are the roster seats nobody is connected to right now (never
 * the Facilitator's own), with seats whose name matches the joiner's listed
 * first; the client resolves names/teams/roles from SessionState. `canJoinAsNew`
 * is whether the session's phase would admit a brand-new player instead.
 * Re-sent with the same `requestId` when the seat list changes (upsert).
 */
export interface SeatReclaimRequestPayload {
  requestId: string;
  /** The name the joiner typed — untrusted, already length-bounded. */
  displayName: string;
  seatPlayerIds: string[];
  canJoinAsNew: boolean;
}

/** The Facilitator's answer: hand over a dropped seat, admit as a new player, or decline. */
export interface SeatReclaimDecidePayload {
  requestId: string;
  action: 'seat' | 'new' | 'decline';
  /** Required when `action` is `'seat'`: the dropped seat's durable playerId. */
  playerId?: string;
}

/** A reclaim request is no longer open (answered, cancelled, or the joiner left). */
export interface SeatReclaimClosedPayload {
  requestId: string;
}

/** Told to the joiner when they are not let in. `message` is rendered verbatim. */
export interface SeatReclaimDeclinedPayload {
  message: string;
}

/** SESSION_END options. `early` lets the Facilitator end before the relay is
 * finished (aborting a live round first); without it SESSION_END still requires
 * a completed relay, so the normal "End session" button can never end early. */
export interface SessionEndPayload {
  early?: boolean;
}

/**
 * Broadcast of an Expert's current manual position. `playerId` lets Story 9.4
 * resolve "most-recently-navigated Expert" when a team has several (GDD A3:
 * the spectator manual is LOCKED to the active Expert's current page).
 */
export interface ExpertManualPositionPayload {
  /** Chapter identifier in kebab-case, e.g. "wires". */
  chapterId: string;
  /** The navigating Expert's player id. */
  playerId: string;
}

/**
 * An Expert's OWN manual-chapter assignment for a restricted round (Story 9.1,
 * FR37). Delivered targeted to that Expert's socket only — NEVER on the
 * session-wide SESSION_STATE broadcast, so no Expert learns another Expert's
 * assignment. Carries only the recipient's own set (no other Expert's data, no
 * full map). Sent after BOMB_INIT at ROUND_START and re-sent on reconnect.
 */
export interface ExpertChapterAssignmentPayload {
  /** The round this assignment is for (matches SessionState.roundNumber). */
  roundNumber: number;
  /** The chapter/module ids this Expert may navigate. The rest render locked. */
  chapterIds: string[];
}

// ─── Voice (Story 3.1 — Role-Scoped LiveKit Token Minting) ───────────────────

/**
 * VOICE_TOKEN request. Intentionally empty: the requester supplies NO room and
 * NO role. The server derives both from the authoritative session state keyed
 * by the requesting socket — so a client can never ask for a room or a publish
 * grant its role does not allow (FR39: token-grant enforced, not UI-hidden).
 */
export interface VoiceTokenRequestPayload {
  // Reserved for future opt-in fields (e.g. requested device label). No
  // authority-bearing field may ever be added here.
  readonly _?: never;
}

/**
 * A single ICE server the client passes to LiveKit's `rtcConfig.iceServers`
 * (Story 3.6). Structurally a WebRTC `RTCIceServer`. For a TURN relay the
 * `username`/`credential` are short-TTL coturn TURN-REST credentials the server
 * derives from `TURN_SECRET` (HMAC-SHA1). NEVER log `credential` — like the
 * LiveKit token it is a secret (project-context Security).
 */
export interface IceServer {
  /** One or more ICE URLs (e.g. `turn:host:3478?transport=udp`). */
  urls: string[];
  /** TURN username (coturn TURN-REST: `<unixExpiry>:<identity>`). Absent for STUN. */
  username?: string;
  /** TURN credential (base64 HMAC-SHA1 of `username` under the static auth secret). Secret. */
  credential?: string;
}

/**
 * VOICE_TOKEN success response, delivered via the event's ack callback (the
 * requester needs a direct reply, not a broadcast). The `token` is a short-TTL
 * LiveKit JWT scoped to exactly `room` with exactly the caller's role grants.
 * NEVER log the `token` field (project-context Security).
 */
export interface VoiceTokenGrantPayload {
  /** LiveKit server URL the client connects to (from server Config). */
  url: string;
  /** Signed LiveKit access token (JWT). Secret — never logged. */
  token: string;
  /** The single room the token is scoped to (`bomb-room:…` or `spectator-lounge:…`). */
  room: string;
  /**
   * The AUTHORITATIVE publish right baked into the token's grant (Story 3.5).
   * The client must drive its mic-publish decision from THIS — not from its own
   * pre-request `publish` intent — so a scope change that resolves server-side
   * mid-request (e.g. a token requested as Defuser but granted as Spectator after
   * a reassignment) can never pair the server room with a stale client publish
   * flag (unexpected mic prompt for a listen-only spectator / a rejected publish
   * stranding the player). Mirrors the grant's `canPublish`.
   */
  canPublish: boolean;
  /** The participant identity baked into the token (the server-side player id). */
  identity: string;
  /**
   * TURN ICE servers for the corporate-NAT relay path (Story 3.6). Present only
   * when the server has `TURN_URL` configured; absent otherwise (the client then
   * connects with no explicit TURN — LiveKit's own ICE, unchanged pre-3.6
   * behavior). The `credential` fields are secrets — never logged.
   */
  iceServers?: IceServer[];
}

/** VOICE_TOKEN failure response (ack), used when no token can be minted. */
export interface VoiceTokenErrorPayload {
  error: string;
}

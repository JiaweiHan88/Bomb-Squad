import type {
  ModuleUpdate,
  RoundEndPayload,
  ScoreboardPayload,
  LifelineToastPayload,
  LifelineTokensPayload,
  PauseResumePayload,
  StrikePayload,
  ErrorPayload,
  SessionIdentityPayload,
  SessionRemovedPayload,
  ExpertChapterAssignmentPayload,
  ExpertManualPositionPayload,
  SeatReclaimRequestPayload,
  SeatReclaimClosedPayload,
  SeatReclaimDeclinedPayload,
} from '@bomb-squad/shared';
import type { TimerState } from '@bomb-squad/shared';
import type { AppClientSocket } from './socket.js';
import { noteTimerBroadcast, resetClockOffset } from './serverClock.js';
import { setIdentity, clearIdentity } from './identity.js';
import { useGameStore } from '../store/gameStore.js';
import { useSeatReclaimStore } from '../store/seatReclaimStore.js';
import { LIFELINE, PAUSE } from '../audio/cues.js';
import { playDefused, playExploded, playModuleUpdate, playStrike } from '../audio/gameSounds.js';
import { playSound } from '../audio/player.js';

/**
 * Registers typed handlers for all ServerToClientEvents on the given socket.
 * Returns an unsubscribe function that removes exactly the handlers registered
 * here — never listeners owned by other modules or socket.io internals.
 */
export function bindServerEvents(socket: AppClientSocket): () => void {
  const { setSession, setBomb, applyModuleUpdate, setTimer, setStrike, setResolution, setScoreboard, setConnection, clearSession, setMyPlayerId, setAssignedChapters, setLifelineTokens, pushLifelineToast, setExpertManualPosition } =
    useGameStore.getState();

  // Sounds hang off the live EVENTS, never off the snapshots: a reconnect replays
  // BOMB_INIT / SESSION_STATE, which must not replay an old strike or explosion.
  const onModuleUpdate = (update: ModuleUpdate) => {
    playModuleUpdate(useGameStore.getState().bomb, update.moduleIndex, update.state);
    applyModuleUpdate(update);
  };
  const onBombDefused = (payload: RoundEndPayload) => {
    playDefused();
    setResolution({ outcome: 'defused', elapsedMs: payload.elapsedMs });
  };
  // BOMB_EXPLODED covers both failure outcomes. DETONATED (3rd strike) vs TIME
  // EXPIRED (clock hit 0) is a client-side label — derived from the strike count
  // in the non-authoritative bomb snapshot, the simplest correct mapping with the
  // data on hand (no third event; Task 1). LIMITATION: this depends on the client
  // having received the terminal strike count; until Story 4.7's interaction
  // handler broadcasts the strike-3 bomb state, a 3rd-strike loss may fall back to
  // the TIME EXPIRED label. Acceptable for V1.
  const onBombExploded = (payload: RoundEndPayload) => {
    // A Facilitator abort: no detonation sound, its own banner label.
    if (payload.aborted === true) {
      setResolution({ outcome: 'aborted', elapsedMs: payload.elapsedMs });
      return;
    }
    const strikes = useGameStore.getState().bomb?.strikes ?? 0;
    const outcome = strikes >= 3 ? 'exploded' : 'time-expired';
    playExploded();
    setResolution({ outcome, elapsedMs: payload.elapsedMs });
  };
  // Between-rounds scoreboard preview (Story 8.6). The server emits this only on
  // entering 'between-rounds' (every team resolved), alongside a 'between-rounds'
  // SESSION_STATE — so it never arrives mid-round (AC-3). The Scoreboard surface
  // derives its render from session.teams (reconnect-safe); this populates the
  // explicit preview signal.
  const onScoreboard = (payload: ScoreboardPayload) => {
    setScoreboard(payload);
  };
  // Story 9.3: a Bomb-Room lifeline toast (Defuser + Experts of the active team).
  // Enqueue it for the 8s non-dismissable overlay; the wire carries only
  // promptId + fromName (LifelineToast resolves the text from the shared list).
  const onLifelineToast = (payload: LifelineToastPayload) => {
    playSound(LIFELINE);
    pushLifelineToast({ promptId: payload.promptId, fromName: payload.fromName });
  };
  // Story 9.2: this spectator's OWN token count (grant at round completion,
  // re-sent on reconnect). Server-authoritative — the client only mirrors it.
  const onLifelineTokens = (p: LifelineTokensPayload) => setLifelineTokens(p.count);
  const onPaused = (payload: PauseResumePayload) => {
    console.info('[socket] PAUSED', payload);
    playSound(PAUSE, { note: 0 });
  };
  // Refresh the server-clock offset before storing the segment, so the first
  // frame extrapolating the new TimerState already uses the new estimate.
  const onTimerUpdate = (timer: TimerState) => {
    noteTimerBroadcast(timer);
    setTimer(timer);
  };
  // A strike-driven rebase rides inside STRIKE (no separate TIMER_UPDATE), so the
  // freshly server-stamped `startedAt` it carries is the only offset refresh on a
  // strike-heavy round — feed it to the estimator (no-op when paused) before
  // storing, same posture as onTimerUpdate, or serverNow() drifts (decision 9).
  const onStrike = (payload: StrikePayload) => {
    noteTimerBroadcast(payload.timer);
    playStrike(useGameStore.getState().bomb?.strikes ?? 0, payload.strikes);
    setStrike(payload);
  };
  const onResumed = (payload: PauseResumePayload) => {
    console.info('[socket] RESUMED', payload);
    playSound(PAUSE, { note: 1 });
  };
  const onError = (payload: ErrorPayload) => {
    console.error('[socket] ERROR', payload);
  };
  // Story 9.1: this Expert's restricted manual-chapter set for the round. Arrives
  // right after BOMB_INIT when the round restricts (asymmetricExpertRoles + ≥2
  // Experts); an unrestricted round never sends it, so the store stays null (full
  // manual). Also re-sent on reconnect.
  const onExpertChapterAssignment = (payload: ExpertChapterAssignmentPayload) => {
    // Staleness guard (review 9.1): the payload carries its round for exactly
    // this — a late/replayed delivery from a PRIOR round must never restrict
    // the current one. SESSION_STATE always precedes the assignment on both
    // the ROUND_START and reattach paths, so a mismatch means stale → drop.
    const currentRound = useGameStore.getState().session?.roundNumber;
    if (currentRound !== undefined && payload.roundNumber !== currentRound) return;
    setAssignedChapters(payload.chapterIds);
  };
  // Story 9.4: an Expert's current manual chapter, for the Spectator Lounge
  // multiview. Broadcast session-wide on every Expert nav (spectators are in
  // sessionRoom) + replayed per-Expert to a mid-round joiner. Each frame updates
  // exactly one Expert's entry, keyed by durable playerId. No round-staleness guard
  // needed: the position is inherently current, and setBomb resets the map at the
  // new-round boundary (unlike the chapter ASSIGNMENT, which restricts and must be
  // round-gated).
  const onExpertManualPosition = (payload: ExpertManualPositionPayload) => {
    setExpertManualPosition(payload);
  };
  // Durable identity (Story 2.7): persist the private packet so a refresh can
  // re-attach via the handshake auth. AR15: the token is a secret — never log it.
  const onIdentity = (payload: SessionIdentityPayload) => {
    setIdentity(payload);
    // An identity packet is also how a held join learns it was let in.
    useSeatReclaimStore.getState().setHeld('none');
    // Reactively record the durable playerId so the "You" tag / role routing
    // update immediately on first join (a sessionStorage write is not reactive).
    setMyPlayerId(payload.playerId);
    // Keep the live socket's auth current so an auto-reconnect replays the token.
    socket.auth = { sessionId: payload.sessionId, reattachToken: payload.reattachToken };
  };
  // The facilitator removed this client: forget the identity, drop to Landing,
  // and carry the human-readable notice across the remount.
  const onRemoved = (payload: SessionRemovedPayload) => {
    clearIdentity();
    socket.auth = {};
    useSeatReclaimStore.getState().clearRequests();
    clearSession(payload.message);
  };

  // Seat reclaim. Facilitator side: held joins to answer (upsert — the server
  // re-sends one whenever its list of free seats changes) and their dismissal.
  const onSeatReclaimRequest = (payload: SeatReclaimRequestPayload) =>
    useSeatReclaimStore.getState().upsertRequest(payload);
  const onSeatReclaimClosed = (payload: SeatReclaimClosedPayload) =>
    useSeatReclaimStore.getState().closeRequest(payload.requestId);
  // Joiner side: our own SESSION_JOIN was held for the Facilitator, then either
  // SESSION_IDENTITY arrives (let in — see onIdentity) or this refusal does.
  const onSeatReclaimPending = () => useSeatReclaimStore.getState().setHeld('waiting');
  const onSeatReclaimDeclined = (payload: SeatReclaimDeclinedPayload) =>
    useSeatReclaimStore.getState().setHeld('declined', payload.message);

  const onConnect = () => setConnection('connected');
  // Drop the server-clock offset on disconnect so a reconnect can't carry a
  // stale (possibly ahead-of-server) estimate (Story 8.4).
  const onDisconnect = () => {
    resetClockOffset();
    setConnection('disconnected');
    // The server keeps held joins per socket: ours is gone with the connection
    // (say so rather than wait forever), and a Facilitator's prompts are re-sent
    // on reconnect, so drop the stale copies.
    const reclaim = useSeatReclaimStore.getState();
    reclaim.clearRequests();
    if (reclaim.held === 'waiting') reclaim.setHeld('lost');
  };
  const onConnectError = () => setConnection('disconnected');
  // Manager-level event: fires on every auto-reconnect attempt, so the UI
  // shows "connecting" during the retry window instead of "disconnected".
  const onReconnectAttempt = () => setConnection('connecting');

  socket.on('SESSION_STATE', setSession);
  socket.on('SESSION_IDENTITY', onIdentity);
  socket.on('SESSION_REMOVED', onRemoved);
  socket.on('SEAT_RECLAIM_REQUEST', onSeatReclaimRequest);
  socket.on('SEAT_RECLAIM_CLOSED', onSeatReclaimClosed);
  socket.on('SEAT_RECLAIM_PENDING', onSeatReclaimPending);
  socket.on('SEAT_RECLAIM_DECLINED', onSeatReclaimDeclined);
  socket.on('BOMB_INIT', setBomb);
  socket.on('MODULE_UPDATE', onModuleUpdate);
  socket.on('TIMER_UPDATE', onTimerUpdate);
  socket.on('STRIKE', onStrike);

  socket.on('BOMB_DEFUSED', onBombDefused);
  socket.on('BOMB_EXPLODED', onBombExploded);
  socket.on('SCOREBOARD', onScoreboard);
  socket.on('LIFELINE_TOAST', onLifelineToast);
  socket.on('LIFELINE_TOKENS', onLifelineTokens);
  socket.on('PAUSED', onPaused);
  socket.on('RESUMED', onResumed);
  socket.on('ERROR', onError);
  socket.on('EXPERT_CHAPTER_ASSIGNMENT', onExpertChapterAssignment);
  socket.on('EXPERT_MANUAL_POSITION', onExpertManualPosition);

  socket.on('connect', onConnect);
  socket.on('disconnect', onDisconnect);
  socket.on('connect_error', onConnectError);
  socket.io.on('reconnect_attempt', onReconnectAttempt);

  return () => {
    socket.off('SESSION_STATE', setSession);
    socket.off('SESSION_IDENTITY', onIdentity);
    socket.off('SESSION_REMOVED', onRemoved);
    socket.off('SEAT_RECLAIM_REQUEST', onSeatReclaimRequest);
    socket.off('SEAT_RECLAIM_CLOSED', onSeatReclaimClosed);
    socket.off('SEAT_RECLAIM_PENDING', onSeatReclaimPending);
    socket.off('SEAT_RECLAIM_DECLINED', onSeatReclaimDeclined);
    socket.off('BOMB_INIT', setBomb);
    socket.off('MODULE_UPDATE', onModuleUpdate);
    socket.off('TIMER_UPDATE', onTimerUpdate);
    socket.off('STRIKE', onStrike);
    socket.off('BOMB_DEFUSED', onBombDefused);
    socket.off('BOMB_EXPLODED', onBombExploded);
    socket.off('SCOREBOARD', onScoreboard);
    socket.off('LIFELINE_TOAST', onLifelineToast);
    socket.off('LIFELINE_TOKENS', onLifelineTokens);
    socket.off('PAUSED', onPaused);
    socket.off('RESUMED', onResumed);
    socket.off('ERROR', onError);
    socket.off('EXPERT_CHAPTER_ASSIGNMENT', onExpertChapterAssignment);
    socket.off('EXPERT_MANUAL_POSITION', onExpertManualPosition);
    socket.off('connect', onConnect);
    socket.off('disconnect', onDisconnect);
    socket.off('connect_error', onConnectError);
    socket.io.off('reconnect_attempt', onReconnectAttempt);
  };
}

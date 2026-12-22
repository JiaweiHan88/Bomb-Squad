/**
 * Facilitator abort (playtest 2026-12-22). Stops the live round by resolving every
 * still-playing team as `'aborted'` through the ordinary `resolveRound` ceremony,
 * so an aborted round is recorded, scored (full-timer penalty), announced and
 * made retryable exactly like a failed one — no second resolution path.
 *
 * A Facilitator pause is lifted first, so the between-rounds scoreboard the
 * ceremony broadcasts is not left frozen behind a pause overlay nobody asked for.
 * A disconnect pause is kept: the dropped players still need to come back.
 */
import type { RoundState, SessionState, TeamId, TimerState } from '@bomb-squad/shared';
import { roundKey, sessionKey, timerKey } from '../state/keys.js';
import { resumeSession } from '../session/pauseSession.js';
import { afterSessionCeremony } from './sessionChain.js';
import { resolveRound, type ResolveRoundDeps } from './resolveRound.js';

/**
 * Abort the session's live round. Returns the teams that were resolved; an empty
 * list means there was nothing live to stop (not active, or every team had
 * already resolved) and nothing was written.
 */
export async function abortRound(
  deps: ResolveRoundDeps,
  sessionId: string,
  now: number,
): Promise<TeamId[]> {
  const session = await deps.redis.getJSON<SessionState>(sessionKey(sessionId));
  if (session === null || session.status !== 'active') return [];
  const round = await deps.redis.getJSON<RoundState>(roundKey(sessionId, session.roundNumber));
  if (round === null) return [];

  const live: TeamId[] = [];
  for (const teamId of Object.keys(round.defusers) as TeamId[]) {
    if ((await deps.redis.getJSON<TimerState>(timerKey(sessionId, teamId))) !== null) live.push(teamId);
  }
  if (live.length === 0) return [];

  // Lift a Facilitator pause inside the per-session chain, so it cannot interleave
  // with a resolution already in flight. The frozen TimerState keeps the honest
  // remaining time for the announcement; resolveRound deletes it.
  if (session.pausedAt !== null && session.pauseKind === 'facilitator') {
    await afterSessionCeremony(sessionId, async () => {
      await deps.redis.updateJSON<SessionState, null>(sessionKey(sessionId), (current) =>
        current !== null && current.pauseKind === 'facilitator'
          ? { commit: true, value: resumeSession(current), result: null }
          : { commit: false, result: null },
      );
    });
  }

  // Sequential: the last team to resolve flips the session to between-rounds.
  for (const teamId of live) {
    await resolveRound(deps, sessionId, teamId, 'aborted', now);
  }
  return live;
}

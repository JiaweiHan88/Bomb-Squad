import type { ScoreboardPayload, SessionState, TeamState } from '@bomb-squad/shared';
import { standingsLeader } from '@bomb-squad/shared';

/**
 * Pure projection of a session's standings into a `ScoreboardPayload` (Story 8.6).
 * No I/O, no clock — derived entirely from `session.teams`, which now carries the
 * per-round breakdown (`roundTimesMs`) and the running total (`cumulativeTimeMs`).
 *
 * `winnerTeamId` here is the PROVISIONAL leader for the between-rounds preview,
 * chosen by the shared `standingsLeader` (lowest cumulative time; on equal time
 * the more modules solved — the same rule the final scoreboard uses). It is left
 * undefined on a full tie or when no team has played. The session winner is
 * authoritative only at session end (Story 8.10); the preview copy must read
 * "leading"/"standings", never "winner".
 */
export function buildScoreboard(session: SessionState): ScoreboardPayload {
  const teams: ScoreboardPayload['teams'] = {};
  for (const team of Object.values(session.teams) as TeamState[]) {
    teams[team.teamId] = {
      cumulativeTimeMs: team.cumulativeTimeMs,
      rounds: [...team.roundTimesMs],
    };
  }
  const leader = standingsLeader(Object.values(session.teams) as TeamState[]);
  return leader === undefined ? { teams } : { teams, winnerTeamId: leader };
}

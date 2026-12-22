import type { RoundModuleTally, RoundOutcome, SessionState, TeamId, TeamState } from '../types/index.js';

/**
 * Authoritative final scoring (Story 8.10, FR45). Pure projection of `SessionState`
 * — no I/O, no clock, no randomness. SHARED so the server (the archive writer + the
 * session-end SCOREBOARD emit) and the client (the final-scoreboard surface) compute
 * the SAME winner from the SAME per-team data and can never drift — the same
 * discipline `relay.ts` / `buildScoreboard.ts` follow.
 *
 * ── Scoring model ──────────────────────────────────────────────────────────
 * Time-only (no per-module points). Each team's `cumulativeTimeMs` is the sum of
 * its `roundTimesMs`, already maintained by `resolveRound` (a FAILED round
 * contributes a full-timer penalty — Story 8.10 Task 0; a defuse its real elapsed).
 * The WINNER is the best team by `compareStanding` among teams that played ≥1
 * round: lowest cumulative time, and on equal time the MORE modules solved
 * (playtest 2026-12-22 — two exploded bombs score the same full-timer penalty,
 * so how far each team got decides it). Still equal on both, or a single-team
 * session, yields NO winner — `winnerTeamId` undefined; `isDraw` distinguishes a
 * genuine two-team tie ("It's a draw") from a one-team / no-rounds session
 * ("session complete").
 *
 * `roundOutcomes[i]` pairs with `roundTimesMs[i]` (lock-step, Story 8.10) so the
 * round-by-round breakdown carries each turn's defused ✓ / detonated ✗ result.
 */

/** Total modules solved across a team's recorded rounds (unknown tallies count 0). */
export function totalModulesSolved(team: TeamState): number {
  return (team.roundModules ?? []).reduce((sum, m) => sum + (m?.solved ?? 0), 0);
}

/** Modules solved over a team's first `rounds` recorded rounds (unknown count 0). */
function modulesSolvedOver(team: TeamState, rounds: number): number {
  return (team.roundModules ?? []).slice(0, rounds).reduce((sum, m) => sum + (m?.solved ?? 0), 0);
}

/** Scored time over a team's first `rounds` recorded rounds. */
function timeOver(team: TeamState, rounds: number): number {
  return team.roundTimesMs.slice(0, rounds).reduce((sum, t) => sum + t, 0);
}

/**
 * The standings order, shared by the between-rounds preview (server payload +
 * client badge) and the final scoreboard so they can never disagree. Negative
 * when `a` ranks above `b`: lower time first; on equal time, more modules
 * solved first. 0 means a genuine tie.
 *
 * MATCHED ROUNDS: a team's k-th turn plays the same layout pair as the other
 * team's k-th turn, so when the round counts differ (mid-relay, or a game the
 * Facilitator ended early) only the rounds BOTH teams played are compared —
 * otherwise the team that has played less would look ahead. With equal counts
 * (every completed relay) this is the plain cumulative comparison.
 */
export function compareStanding(a: TeamState, b: TeamState): number {
  if (a.roundTimesMs.length === b.roundTimesMs.length) {
    if (a.cumulativeTimeMs !== b.cumulativeTimeMs) return a.cumulativeTimeMs - b.cumulativeTimeMs;
    return totalModulesSolved(b) - totalModulesSolved(a);
  }
  const n = Math.min(a.roundTimesMs.length, b.roundTimesMs.length);
  const timeDiff = timeOver(a, n) - timeOver(b, n);
  if (timeDiff !== 0) return timeDiff;
  return modulesSolvedOver(b, n) - modulesSolvedOver(a, n);
}

/**
 * The single best team among those that played ≥1 round, or undefined when no
 * team played or the top two tie under `compareStanding`. With one team playing
 * it returns that team — callers that need two contenders (the final winner)
 * check that themselves.
 */
export function standingsLeader(teams: readonly TeamState[]): TeamId | undefined {
  const ranked = teams.filter(hasPlayed).sort(compareStanding);
  if (ranked.length === 0) return undefined;
  if (ranked.length >= 2 && compareStanding(ranked[0]!, ranked[1]!) === 0) return undefined;
  return ranked[0]!.teamId;
}

/** One team's final result: cumulative time + the per-round (time, outcome) breakdown. */
export interface FinalTeamResult {
  teamId: TeamId;
  cumulativeTimeMs: number;
  /** Modules solved across all rounds — the tie-break on equal time. */
  modulesSolved: number;
  /** Per-round breakdown in turn order. `elapsedMs[i]` is the SCORED time (penalty
   * already applied for a failed round); `outcome[i]` its result. */
  rounds: { elapsedMs: number; outcome: RoundOutcome; modules: RoundModuleTally | null }[];
}

export interface FinalScoreboard {
  /** Present teams in standings order (`compareStanding`: time, then modules solved). */
  teams: FinalTeamResult[];
  /** The strictly-lowest-cumulative team; undefined on a tie or a single-team/no-rounds session. */
  winnerTeamId?: TeamId;
  /** True only when ≥2 teams played and the lowest cumulative is shared (a genuine draw). */
  isDraw: boolean;
  /** Set when the teams played different numbers of rounds (a game ended early):
   * the ranking compared only this many rounds — the ones both teams played. */
  matchedRounds?: number;
}

/** A team counts toward scoring once it has recorded at least one round. */
function hasPlayed(team: TeamState): boolean {
  return team.roundTimesMs.length > 0;
}

function teamResult(team: TeamState): FinalTeamResult {
  return {
    teamId: team.teamId,
    cumulativeTimeMs: team.cumulativeTimeMs,
    modulesSolved: totalModulesSolved(team),
    rounds: team.roundTimesMs.map((elapsedMs, i) => ({
      elapsedMs,
      // Lock-step invariant; fall back defensively to a defuse label if an older
      // session ever lacked the outcome at index i (never expected post-8.10).
      outcome: team.roundOutcomes[i] ?? 'defused',
      // Modules solved / total — display only (scoring stays time-only).
      modules: team.roundModules?.[i] ?? null,
    })),
  };
}

/**
 * Project the session's authoritative final scoreboard. Winner = strictly-lowest
 * cumulative time among teams that played; undefined on a tie or single-team session.
 */
export function buildFinalScoreboard(session: SessionState): FinalScoreboard {
  const played = (Object.values(session.teams) as TeamState[]).filter(hasPlayed).sort(compareStanding);
  const teams = played.map(teamResult);

  if (teams.length === 0) {
    return { teams, winnerTeamId: undefined, isDraw: false };
  }
  // One team that played alone is "session complete", not a win.
  if (teams.length < 2) {
    return { teams, winnerTeamId: undefined, isDraw: false };
  }
  const counts = played.map((t) => t.roundTimesMs.length);
  const matched =
    Math.min(...counts) !== Math.max(...counts) ? { matchedRounds: Math.min(...counts) } : {};
  const winnerTeamId = standingsLeader(played);
  return winnerTeamId !== undefined
    ? { teams, winnerTeamId, isDraw: false, ...matched }
    : { teams, winnerTeamId: undefined, isDraw: true, ...matched };
}

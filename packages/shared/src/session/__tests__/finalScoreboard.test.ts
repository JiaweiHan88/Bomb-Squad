import { describe, expect, it } from '@jest/globals';
import { buildFinalScoreboard } from '../finalScoreboard.js';
import type { RoundOutcome, SessionState, TeamId, TeamState } from '../../types/index.js';

/** A team with explicit per-round (time, outcome) history. cumulativeTimeMs = sum(times). */
function team(
  teamId: TeamId,
  rounds: { t: number; o: RoundOutcome }[],
): TeamState {
  return {
    teamId,
    relayOrder: rounds.map((_, i) => `${teamId}-p${i}`),
    currentDefuserIndex: rounds.length,
    cumulativeTimeMs: rounds.reduce((sum, r) => sum + r.t, 0),
    roundTimesMs: rounds.map((r) => r.t),
    roundOutcomes: rounds.map((r) => r.o),
    equalisationRoundsPlayed: 0,
  };
}

function session(...teams: TeamState[]): SessionState {
  const map: SessionState['teams'] = {};
  for (const t of teams) map[t.teamId] = t;
  return {
    sessionId: 's',
    joinCode: 'ABC123',
    status: 'between-rounds',
    config: { timerMs: 300_000 } as SessionState['config'],
    players: {},
    teams: map,
    roundNumber: teams.reduce((n, t) => n + t.roundTimesMs.length, 0),
    pausedAt: null,
    pauseKind: null,
    disconnectedPlayerIds: [],
  };
}

describe('buildFinalScoreboard (Story 8.10, FR45)', () => {
  it('the strictly-lowest cumulative time wins', () => {
    const fb = buildFinalScoreboard(
      session(
        team('A', [{ t: 40_000, o: 'defused' }, { t: 50_000, o: 'defused' }]), // 90k
        team('B', [{ t: 60_000, o: 'defused' }, { t: 60_000, o: 'defused' }]), // 120k
      ),
    );
    expect(fb.winnerTeamId).toBe('A');
    expect(fb.isDraw).toBe(false);
    // Standings sorted ascending by cumulative time.
    expect(fb.teams.map((t) => t.teamId)).toEqual(['A', 'B']);
    expect(fb.teams[0]!.cumulativeTimeMs).toBe(90_000);
  });

  it('a failed round (full-timer penalty already in the totals) can lose the session', () => {
    // B defused fast but A detonated once → A carries a 300k penalty round and loses.
    const fb = buildFinalScoreboard(
      session(
        team('A', [{ t: 300_000, o: 'exploded' }, { t: 20_000, o: 'defused' }]), // 320k
        team('B', [{ t: 50_000, o: 'defused' }, { t: 50_000, o: 'defused' }]), // 100k
      ),
    );
    expect(fb.winnerTeamId).toBe('B');
    // Round-by-round breakdown carries the per-turn outcome icons.
    expect(fb.teams.find((t) => t.teamId === 'A')!.rounds).toEqual([
      { elapsedMs: 300_000, outcome: 'exploded', modules: null },
      { elapsedMs: 20_000, outcome: 'defused', modules: null },
    ]);
  });

  it('carries the per-round module tally and breaks an equal-time tie on modules solved', () => {
    const a = team('A', [{ t: 300_000, o: 'exploded' }]);
    const b = team('B', [{ t: 300_000, o: 'time-expired' }]);
    const fb = buildFinalScoreboard(
      session(
        { ...a, roundModules: [{ solved: 5, total: 7 }] },
        { ...b, roundModules: [{ solved: 2, total: 7 }] },
      ),
    );
    expect(fb.teams.find((t) => t.teamId === 'A')!.rounds[0]!.modules).toEqual({ solved: 5, total: 7 });
    expect(fb.teams.find((t) => t.teamId === 'B')!.rounds[0]!.modules).toEqual({ solved: 2, total: 7 });
    // Both detonated → equal full-timer penalties; A got further, so A wins.
    expect(fb.winnerTeamId).toBe('A');
    expect(fb.isDraw).toBe(false);
    expect(fb.teams.map((t) => t.teamId)).toEqual(['A', 'B']);
    expect(fb.teams[0]!.modulesSolved).toBe(5);
  });

  it('time still beats modules: a faster team wins even with fewer modules solved', () => {
    const a = team('A', [{ t: 300_000, o: 'exploded' }]);
    const b = team('B', [{ t: 200_000, o: 'defused' }]);
    const fb = buildFinalScoreboard(
      session({ ...a, roundModules: [{ solved: 6, total: 7 }] }, { ...b, roundModules: [{ solved: 3, total: 3 }] }),
    );
    expect(fb.winnerTeamId).toBe('B');
  });

  it('equal time AND equal modules solved is still a draw', () => {
    const a = team('A', [{ t: 300_000, o: 'exploded' }]);
    const b = team('B', [{ t: 300_000, o: 'exploded' }]);
    const fb = buildFinalScoreboard(
      session({ ...a, roundModules: [{ solved: 2, total: 7 }] }, { ...b, roundModules: [{ solved: 2, total: 7 }] }),
    );
    expect(fb.winnerTeamId).toBeUndefined();
    expect(fb.isDraw).toBe(true);
  });

  it('unknown tallies (pre-tally rounds) count as 0 solved', () => {
    const a = team('A', [{ t: 300_000, o: 'exploded' }]);
    const b = team('B', [{ t: 300_000, o: 'exploded' }]);
    const fb = buildFinalScoreboard(session({ ...a, roundModules: [null] }, { ...b, roundModules: [{ solved: 1, total: 5 }] }));
    expect(fb.winnerTeamId).toBe('B');
  });

  it('a tie (equal lowest cumulative across two teams) declares NO winner — a draw', () => {
    const fb = buildFinalScoreboard(
      session(
        team('A', [{ t: 50_000, o: 'defused' }]),
        team('B', [{ t: 50_000, o: 'defused' }]),
      ),
    );
    expect(fb.winnerTeamId).toBeUndefined();
    expect(fb.isDraw).toBe(true);
  });

  it('a single-team session has no winner and is NOT a draw (session complete)', () => {
    const fb = buildFinalScoreboard(session(team('A', [{ t: 50_000, o: 'defused' }])));
    expect(fb.winnerTeamId).toBeUndefined();
    expect(fb.isDraw).toBe(false);
    expect(fb.teams).toHaveLength(1);
  });

  it('teams that never recorded a round are excluded; no winner when nobody played', () => {
    const fb = buildFinalScoreboard(session(team('A', []), team('B', [])));
    expect(fb.teams).toHaveLength(0);
    expect(fb.winnerTeamId).toBeUndefined();
    expect(fb.isDraw).toBe(false);
  });

  describe('unequal round counts (a game ended early)', () => {
    it('ranks on the rounds both teams played, not the raw totals', () => {
      // A played 2 rounds (slow 2nd), B only 1. Raw totals would favour B
      // (60k < 140k); on round 1 alone A was faster.
      const fb = buildFinalScoreboard(
        session(
          team('A', [{ t: 40_000, o: 'defused' }, { t: 100_000, o: 'defused' }]),
          team('B', [{ t: 60_000, o: 'defused' }]),
        ),
      );
      expect(fb.winnerTeamId).toBe('A');
      expect(fb.matchedRounds).toBe(1);
      expect(fb.teams.map((t) => t.teamId)).toEqual(['A', 'B']);
    });

    it('a matched-round tie is a draw', () => {
      const fb = buildFinalScoreboard(
        session(
          team('A', [{ t: 300_000, o: 'aborted' }, { t: 10_000, o: 'defused' }]),
          team('B', [{ t: 300_000, o: 'exploded' }]),
        ),
      );
      expect(fb.isDraw).toBe(true);
      expect(fb.matchedRounds).toBe(1);
    });

    it('equal counts leave matchedRounds unset', () => {
      const fb = buildFinalScoreboard(
        session(team('A', [{ t: 1, o: 'defused' }]), team('B', [{ t: 2, o: 'defused' }])),
      );
      expect(fb.matchedRounds).toBeUndefined();
    });
  });
});

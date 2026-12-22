import { describe, expect, it } from '@jest/globals';
import type { SessionState } from '@bomb-squad/shared';
import { selectActiveTeam } from '@bomb-squad/shared';
import { restartSession } from '../restartSession.js';
import { createSessionState } from '../createSession.js';

function ended(): SessionState {
  const base = createSessionState({
    sessionId: 's',
    joinCode: 'ABC123',
    facilitatorId: 'fac',
    config: { moduleCount: 5 },
  });
  return {
    ...base,
    status: 'ended',
    roundNumber: 4,
    pausedAt: 123,
    pauseKind: 'facilitator',
    disconnectedPlayerIds: ['b0'],
    retryDefuserId: 'a1',
    players: {
      ...base.players,
      a0: { playerId: 'a0', displayName: 'Ada', role: 'expert', teamId: 'A', isReady: true },
      a1: { playerId: 'a1', displayName: 'Al', role: 'defuser', teamId: 'A', isReady: true },
      b0: { playerId: 'b0', displayName: 'Bo', role: 'defuser', teamId: 'B', isReady: false },
    },
    teams: {
      A: {
        teamId: 'A',
        relayOrder: ['a0', 'a1'],
        currentDefuserIndex: 2,
        cumulativeTimeMs: 80_000,
        roundTimesMs: [40_000, 40_000],
        roundOutcomes: ['defused', 'defused'],
        equalisationRoundsPlayed: 0,
      },
      B: {
        teamId: 'B',
        relayOrder: ['b0'],
        currentDefuserIndex: 1,
        cumulativeTimeMs: 120_000,
        roundTimesMs: [60_000, 60_000],
        roundOutcomes: ['defused', 'exploded'],
        equalisationRoundsPlayed: 1,
        equalisationVolunteerId: 'b0',
      },
    },
  };
}

describe('restartSession', () => {
  it('ended → lobby, keeping identity, roster, teams and config', () => {
    const before = ended();
    const next = restartSession(before);
    expect(next.status).toBe('lobby');
    expect(next.sessionId).toBe('s');
    expect(next.joinCode).toBe('ABC123');
    expect(next.facilitatorPlayerId).toBe('fac');
    expect(next.config).toEqual(before.config);
    expect(Object.keys(next.players)).toEqual(Object.keys(before.players));
    // Al defused last; the seat returns to Ada so the new game runs in the same order.
    expect(next.players.a0).toMatchObject({ teamId: 'A', role: 'defuser', isReady: false });
    expect(next.players.a1).toMatchObject({ teamId: 'A', role: 'expert', isReady: false });
    expect(next.players.b0).toMatchObject({ teamId: 'B', role: 'defuser', isReady: false });
    expect(next.teams.A!.relayOrder).toEqual(['a0', 'a1']);
    expect(next.teams.B!.relayOrder).toEqual(['b0']);
  });

  it('clears every score, rotation and transient field of the finished game', () => {
    const next = restartSession(ended());
    expect(next.roundNumber).toBe(0);
    expect(next.teams.B).toEqual({
      teamId: 'B',
      relayOrder: ['b0'],
      currentDefuserIndex: 0,
      cumulativeTimeMs: 0,
      roundTimesMs: [],
      roundOutcomes: [],
      roundModules: [],
      equalisationRoundsPlayed: 0,
    });
    expect(next.pausedAt).toBeNull();
    expect(next.pauseKind).toBeNull();
    expect(next.disconnectedPlayerIds).toEqual([]);
    expect(next).not.toHaveProperty('retryDefuserId');
    expect(next).not.toHaveProperty('activeTeamId');
    expect(selectActiveTeam(next)).toBe('A'); // the relay is playable again from round 1
  });

  it('advances gameNumber once per restart (absent counts as game 1)', () => {
    const second = restartSession(ended());
    expect(second.gameNumber).toBe(2);
    expect(restartSession({ ...second, status: 'ended' }).gameNumber).toBe(3);
  });

  it.each(['lobby', 'preparation', 'active', 'between-rounds'] as const)(
    'is a same-reference no-op from %s',
    (status) => {
      const state = { ...ended(), status };
      expect(restartSession(state)).toBe(state);
    },
  );

  it('does not mutate its input', () => {
    const state = ended();
    const copy = structuredClone(state);
    restartSession(state);
    expect(state).toEqual(copy);
  });
});

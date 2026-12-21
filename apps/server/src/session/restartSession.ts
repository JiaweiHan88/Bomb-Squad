import type { PlayerInfo, SessionState, TeamId, TeamState } from '@bomb-squad/shared';

/**
 * Pure transition: ended → lobby for a NEW GAME with the same people. No I/O, no
 * clock, no randomness. Any other status returns the SAME reference.
 *
 * Kept: identity (session id, join code, facilitator authority), the roster, team
 * membership + `relayOrder`, roles, and the round config — the lobby reopens ready
 * to start, and the Facilitator can still change any of it there.
 *
 * Reset: everything the finished game accumulated — `roundNumber`, each team's
 * rotation pointer / times / outcomes / equalisation bookkeeping, ready flags, and
 * the transient pause / retry / active-team intent. `gameNumber` advances so the
 * new game gets its own seeds and archive row (see `gameScopeId`).
 */
export function restartSession(state: SessionState): SessionState {
  if (state.status !== 'ended') return state;

  const teams: Partial<Record<TeamId, TeamState>> = {};
  for (const team of Object.values(state.teams)) {
    // Rebuilt field by field (no spread) so a leftover `equalisationVolunteerId`
    // cannot survive into the new game.
    teams[team.teamId] = {
      teamId: team.teamId,
      relayOrder: [...team.relayOrder],
      currentDefuserIndex: 0,
      cumulativeTimeMs: 0,
      roundTimesMs: [],
      roundOutcomes: [],
      equalisationRoundsPlayed: 0,
    };
  }

  const players: Record<string, PlayerInfo> = {};
  for (const [playerId, player] of Object.entries(state.players)) {
    players[playerId] = { ...player, isReady: false };
  }

  const { activeTeamId: _active, retryingTeamId: _retrying, retryDefuserId: _retryDefuser, ...rest } = state;
  return {
    ...rest,
    status: 'lobby',
    gameNumber: (state.gameNumber ?? 1) + 1,
    roundNumber: 0,
    players,
    teams,
    pausedAt: null,
    pauseKind: null,
    disconnectedPlayerIds: [],
  };
}

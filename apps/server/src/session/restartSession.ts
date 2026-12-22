import type { PlayerInfo, SessionState, TeamId, TeamState } from '@bomb-squad/shared';

/**
 * Pure transition: ended → lobby for a NEW GAME with the same people. No I/O, no
 * clock, no randomness. Any other status returns the SAME reference.
 *
 * Kept: identity (session id, join code, facilitator authority), the roster, team
 * membership + `relayOrder`, and the round config — the lobby reopens with the same
 * line-up, and the Facilitator can still change any of it there.
 *
 * Roles: whoever defused LAST still holds 'defuser' here, and the lobby Defuser
 * starts the next game — so the seat returns to the front of each `relayOrder` and
 * the new game runs in the same order as the one that just finished.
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
      roundModules: [],
      equalisationRoundsPlayed: 0,
    };
  }

  const players: Record<string, PlayerInfo> = {};
  for (const [playerId, player] of Object.entries(state.players)) {
    const starts = player.teamId !== undefined && teams[player.teamId]?.relayOrder[0] === playerId;
    const role = starts ? 'defuser' : player.role === 'defuser' && player.teamId !== undefined ? 'expert' : player.role;
    players[playerId] = { ...player, role, isReady: false };
  }

  const {
    activeTeamId: _active,
    retryingTeamId: _retrying,
    retryDefuserId: _retryDefuser,
    endedEarly: _endedEarly,
    ...rest
  } = state;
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

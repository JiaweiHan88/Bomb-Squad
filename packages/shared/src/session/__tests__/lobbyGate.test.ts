import { describe, expect, it } from '@jest/globals';
import type { PlayerInfo, SessionState } from '../../types/index.js';
import { lobbyDefuserId, unreadyPlayers } from '../relay.js';

const player = (playerId: string, over: Partial<PlayerInfo> = {}): PlayerInfo => ({
  playerId,
  displayName: playerId,
  role: 'expert',
  isReady: false,
  ...over,
});

const session = (players: PlayerInfo[], relayOrder: string[] = []): SessionState =>
  ({
    facilitatorPlayerId: 'fac',
    players: Object.fromEntries(players.map((p) => [p.playerId, p])),
    teams: { A: { teamId: 'A', relayOrder } },
  }) as unknown as SessionState;

describe('unreadyPlayers', () => {
  it('lists unready players on a team only', () => {
    const state = session([
      player('waiting', { teamId: 'A' }),
      player('ready', { teamId: 'B', isReady: true }),
      player('unassigned'),
      player('watcher', { role: 'spectator' }),
    ]);
    expect(unreadyPlayers(state).map((p) => p.playerId)).toEqual(['waiting']);
  });

  it('never waits on the Facilitator, even one who plays', () => {
    expect(unreadyPlayers(session([player('fac', { teamId: 'A', role: 'defuser' })]))).toEqual([]);
  });
});

describe('lobbyDefuserId', () => {
  it('returns the seated Defuser, or undefined when nobody is picked', () => {
    const roster = [player('a', { teamId: 'A' }), player('b', { teamId: 'A', role: 'defuser' })];
    expect(lobbyDefuserId(session(roster, ['a', 'b']), 'A')).toBe('b');
    expect(lobbyDefuserId(session([player('a', { teamId: 'A' })], ['a']), 'A')).toBeUndefined();
    expect(lobbyDefuserId(session([]), 'B')).toBeUndefined();
  });
});

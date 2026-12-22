import { describe, expect, it } from '@jest/globals';
import type { PlayerInfo, SessionState } from '@bomb-squad/shared';
import { createSessionState } from '../createSession.js';
import {
  MAX_PENDING_RECLAIMS,
  admitsNewPlayers,
  connectedPlayerIds,
  createReclaimRegistry,
  droppedSeatIds,
  parseSeatReclaimDecidePayload,
} from '../seatReclaim.js';

const player = (playerId: string, displayName: string, extra: Partial<PlayerInfo> = {}): PlayerInfo => ({
  playerId,
  displayName,
  role: 'expert',
  isReady: false,
  ...extra,
});

/** A session whose Facilitator is `fac`, plus the given extra players. */
function sessionWith(players: PlayerInfo[], patch: Partial<SessionState> = {}): SessionState {
  const base = createSessionState({ sessionId: 's1', joinCode: 'ABC123', facilitatorId: 'fac' });
  return {
    ...base,
    players: { ...base.players, ...Object.fromEntries(players.map((p) => [p.playerId, p])) },
    ...patch,
  };
}

describe('droppedSeatIds', () => {
  it('lists rostered players with no live socket, in roster order', () => {
    const state = sessionWith([player('p1', 'Maya'), player('p2', 'Noor'), player('p3', 'Odo')]);
    expect(droppedSeatIds(state, new Set(['fac', 'p2']))).toEqual(['p1', 'p3']);
  });

  it("never offers the Facilitator's own seat, even when the Facilitator is gone", () => {
    const state = sessionWith([player('p1', 'Maya')]);
    expect(droppedSeatIds(state, new Set())).toEqual(['p1']);
  });

  it('puts a seat whose name matches the joiner first — ignoring case and spacing', () => {
    const state = sessionWith([player('p1', 'Maya'), player('p2', 'Noor  Ali'), player('p3', 'Odo')]);
    expect(droppedSeatIds(state, new Set(['fac']), '  noor ali ')).toEqual(['p2', 'p1', 'p3']);
  });

  it('an empty joiner name matches nothing', () => {
    const state = sessionWith([player('p1', ''), player('p2', 'Noor')]);
    expect(droppedSeatIds(state, new Set(['fac']), '   ')).toEqual(['p1', 'p2']);
  });
});

describe('connectedPlayerIds', () => {
  it('collects identified sockets of that session only', () => {
    const sockets = [
      { data: { sessionId: 's1', playerId: 'p1' } },
      { data: { sessionId: 's2', playerId: 'p9' } },
      { data: { sessionId: 's1' } }, // a held joiner: in no roster yet
      { data: {} },
    ];
    expect([...connectedPlayerIds(sockets, 's1')]).toEqual(['p1']);
  });
});

describe('admitsNewPlayers', () => {
  it.each([
    ['lobby', true],
    ['between-rounds', true],
    ['preparation', false],
    ['active', false],
    ['ended', false],
  ] as const)('%s → %s', (status, expected) => {
    expect(admitsNewPlayers(sessionWith([], { status }))).toBe(expected);
  });
});

describe('reclaim registry', () => {
  const ask = (socketId: string, sessionId = 's1', displayName = 'Maya') => ({
    sessionId,
    socketId,
    displayName,
    role: 'expert' as const,
  });

  it('opens, finds by id / socket / session, and closes', () => {
    const registry = createReclaimRegistry();
    const request = registry.open(ask('sock-1'))!;
    expect(registry.get(request.requestId)).toEqual(request);
    expect(registry.forSocket('sock-1')).toEqual(request);
    expect(registry.forSession('s1')).toEqual([request]);

    expect(registry.close(request.requestId)).toEqual(request);
    expect(registry.get(request.requestId)).toBeUndefined();
    expect(registry.forSocket('sock-1')).toBeUndefined();
    expect(registry.close(request.requestId)).toBeUndefined();
  });

  it('a socket asking again keeps its requestId and takes the new name', () => {
    const registry = createReclaimRegistry();
    const first = registry.open(ask('sock-1', 's1', 'Maya'))!;
    const second = registry.open(ask('sock-1', 's1', 'Maya R'))!;
    expect(second.requestId).toBe(first.requestId);
    expect(registry.forSession('s1')).toEqual([second]);
    expect(second.displayName).toBe('Maya R');
  });

  it('a socket asking for another session abandons the first request', () => {
    const registry = createReclaimRegistry();
    const first = registry.open(ask('sock-1', 's1'))!;
    const second = registry.open(ask('sock-1', 's2'))!;
    expect(second.requestId).not.toBe(first.requestId);
    expect(registry.get(first.requestId)).toBeUndefined();
    expect(registry.forSession('s1')).toEqual([]);
    expect(registry.forSocket('sock-1')).toEqual(second);
  });

  it('refuses past the per-session cap, but a held socket may still re-ask', () => {
    const registry = createReclaimRegistry();
    for (let i = 0; i < MAX_PENDING_RECLAIMS; i += 1) {
      expect(registry.open(ask(`sock-${i}`))).not.toBeNull();
    }
    expect(registry.open(ask('sock-late'))).toBeNull();
    expect(registry.open(ask('sock-0', 's1', 'Again'))).not.toBeNull();
    // Another session has its own budget.
    expect(registry.open(ask('sock-late', 's2'))).not.toBeNull();
  });
});

describe('parseSeatReclaimDecidePayload', () => {
  it('accepts the three actions and rebuilds a clean object', () => {
    expect(parseSeatReclaimDecidePayload({ requestId: 'r1', action: 'seat', playerId: 'p1', extra: 1 })).toEqual({
      ok: true,
      requestId: 'r1',
      action: 'seat',
      playerId: 'p1',
    });
    expect(parseSeatReclaimDecidePayload({ requestId: 'r1', action: 'new', playerId: 'ignored' })).toEqual({
      ok: true,
      requestId: 'r1',
      action: 'new',
    });
    expect(parseSeatReclaimDecidePayload({ requestId: 'r1', action: 'decline' })).toEqual({
      ok: true,
      requestId: 'r1',
      action: 'decline',
    });
  });

  it.each([
    null,
    'r1',
    {},
    { requestId: '', action: 'decline' },
    { requestId: 'x'.repeat(129), action: 'decline' },
    { requestId: 'r1', action: 'kick' },
    { requestId: 'r1', action: 'seat' },
    { requestId: 'r1', action: 'seat', playerId: 7 },
    { requestId: 'r1', action: 'seat', playerId: 'x'.repeat(129) },
  ])('rejects %j', (payload) => {
    expect(parseSeatReclaimDecidePayload(payload).ok).toBe(false);
  });
});

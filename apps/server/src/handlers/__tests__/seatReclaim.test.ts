/**
 * Seat reclaim, through real sockets: a player who dropped and lost their tab
 * (so has no reattach token) joins by code; the Facilitator hands their seat
 * back. See session/seatReclaim.ts for the why.
 */
import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import type {
  BombState,
  ErrorPayload,
  SeatReclaimClosedPayload,
  SeatReclaimDeclinedPayload,
  SeatReclaimRequestPayload,
  SessionCreatedPayload,
  SessionIdentityPayload,
  SessionState,
  TimerState,
} from '@bomb-squad/shared';
import { registerSessionHandlers } from '../sessionHandlers.js';
import { bombKey, reattachKey, sessionKey, timerKey } from '../../state/keys.js';
import {
  startTestSocketServer,
  createMemoryRedisStore,
  createTestScheduler,
  noopLog,
  fakeArchive,
  type TestSocketServer,
  type TestClientSocket,
  type MemoryRedisStore,
} from './testSocketServer.js';

/** Promise for the next emission of a server event on a client socket. */
function next<T = void>(socket: TestClientSocket, event: string): Promise<T> {
  return new Promise<T>((resolve) => {
    socket.once(event as never, ((payload: T) => resolve(payload)) as never);
  });
}

/** The next SESSION_STATE on `socket` that satisfies `pred` (earlier ones are skipped). */
function stateWhere(
  socket: TestClientSocket,
  pred: (s: SessionState) => boolean,
): Promise<SessionState> {
  return new Promise((resolve) => {
    const onState = (s: SessionState): void => {
      if (!pred(s)) return;
      socket.off('SESSION_STATE', onState);
      resolve(s);
    };
    socket.on('SESSION_STATE', onState);
  });
}

/** 'received' if `p` settles within `ms`, else 'timeout' — for asserting absence. */
const raceTimeout = (p: Promise<unknown>, ms: number): Promise<'received' | 'timeout'> =>
  Promise.race([
    p.then(() => 'received' as const),
    new Promise<'timeout'>((r) => setTimeout(() => r('timeout'), ms)),
  ]);

async function waitFor(cond: () => boolean, timeoutMs = 2000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!cond()) {
    if (Date.now() > deadline) throw new Error('waitFor timed out');
    await new Promise((r) => setTimeout(r, 5));
  }
}

const SAMPLE_BOMB: BombState = {
  context: { serialNumber: 'AB1', batteryCount: 2, indicators: [], ports: [] },
  modules: [],
  strikes: 0,
  solved: false,
};
const SAMPLE_TIMER: TimerState = {
  startedAt: 1000,
  remainingAtStart: 300_000,
  speedMultiplier: 1,
  pausedAt: null,
};

describe('seat reclaim', () => {
  let server: TestSocketServer;
  let store: MemoryRedisStore;
  let facilitator: TestClientSocket;

  beforeEach(async () => {
    store = createMemoryRedisStore();
    server = await startTestSocketServer((io) =>
      registerSessionHandlers(io, {
        redis: store,
        log: noopLog,
        timer: createTestScheduler({ redis: store, io, log: noopLog }),
        archive: fakeArchive,
        disconnectGraceMs: 200,
      }),
    );
    facilitator = await server.connectClient();
  });

  afterEach(async () => {
    await server.close();
  });

  const readState = (sessionId: string): SessionState =>
    JSON.parse(store.data.get(sessionKey(sessionId))!) as SessionState;

  /** Is any live server socket holding this durable id? */
  const isConnected = (playerId: string): boolean =>
    [...server.io.sockets.sockets.values()].some((s) => s.data.playerId === playerId);

  async function joinWithIdentity(
    joinCode: string,
    displayName: string,
  ): Promise<{ socket: TestClientSocket; identity: SessionIdentityPayload }> {
    const socket = await server.connectClient();
    const identity = next<SessionIdentityPayload>(socket, 'SESSION_IDENTITY');
    const state = next<SessionState>(socket, 'SESSION_STATE');
    socket.emit('SESSION_JOIN', { joinCode, displayName, role: 'expert' });
    await state;
    return { socket, identity: await identity };
  }

  interface Scene {
    ack: SessionCreatedPayload;
    facilitatorIdentity: SessionIdentityPayload;
    /** Team A defuser — the one who drops. */
    maya: { socket: TestClientSocket; identity: SessionIdentityPayload };
    /** Team A expert — stays connected throughout. */
    noor: { socket: TestClientSocket; identity: SessionIdentityPayload };
  }

  /**
   * Facilitator + Maya (Team A defuser) + Noor (Team A expert), forced into
   * `status`, then Maya's socket is dropped WITHOUT her token being reused —
   * the lost-tab case. For an active round the disconnect pause has landed.
   */
  async function sceneWithMayaDropped(status: SessionState['status']): Promise<Scene> {
    const facilitatorIdentityP = next<SessionIdentityPayload>(facilitator, 'SESSION_IDENTITY');
    const ack = await new Promise<SessionCreatedPayload>((resolve) =>
      facilitator.emit('SESSION_CREATE', {}, resolve),
    );
    const facilitatorIdentity = await facilitatorIdentityP;
    const maya = await joinWithIdentity(ack.joinCode, 'Maya');
    const noor = await joinWithIdentity(ack.joinCode, 'Noor');
    for (const [who, role] of [
      [maya, 'defuser'],
      [noor, 'expert'],
    ] as const) {
      const assigned = stateWhere(facilitator, (s) => s.players[who.identity.playerId]?.teamId === 'A');
      facilitator.emit('TEAM_ASSIGN', { playerId: who.identity.playerId, teamId: 'A', role });
      await assigned;
    }
    await store.setJSON(sessionKey(ack.sessionId), { ...readState(ack.sessionId), status });
    if (status === 'active') {
      await store.setJSON(bombKey(ack.sessionId, 'A'), SAMPLE_BOMB);
      await store.setJSON(timerKey(ack.sessionId, 'A'), SAMPLE_TIMER);
    }

    const paused =
      status === 'active'
        ? stateWhere(facilitator, (s) => s.pauseKind === 'disconnect')
        : Promise.resolve(null);
    maya.socket.disconnect();
    await paused;
    await waitFor(() => !isConnected(maya.identity.playerId));
    return { ack, facilitatorIdentity, maya, noor };
  }

  /** A fresh, token-less socket joins by code; resolves once the join is held. */
  async function holdJoin(
    joinCode: string,
    displayName = 'Maya',
  ): Promise<{ joiner: TestClientSocket; request: SeatReclaimRequestPayload }> {
    const joiner = await server.connectClient();
    const pending = next(joiner, 'SEAT_RECLAIM_PENDING');
    const request = next<SeatReclaimRequestPayload>(facilitator, 'SEAT_RECLAIM_REQUEST');
    joiner.emit('SESSION_JOIN', { joinCode, displayName, role: 'spectator' });
    await pending;
    return { joiner, request: await request };
  }

  // ── The case this exists for ───────────────────────────────────────────────
  it('mid-round: the dropped player rejoins by code, takes their seat back, and the stuck pause can resume', async () => {
    const { ack, maya, noor } = await sceneWithMayaDropped('active');
    const mayaId = maya.identity.playerId;
    expect(readState(ack.sessionId).disconnectedPlayerIds).toEqual([mayaId]);

    // Noor readies up, but the pause still waits on a seat nobody is behind.
    const noorReady = stateWhere(facilitator, (s) => s.players[noor.identity.playerId]!.isReady);
    noor.socket.emit('PLAYER_READY', { isReady: true });
    await noorReady;
    const stuck = next<ErrorPayload>(facilitator, 'ERROR');
    facilitator.emit('FACILITATOR_RESUME');
    expect((await stuck).code).toBe('PLAYERS_NOT_READY');

    // Maya comes back with nothing but the join code.
    const { joiner, request } = await holdJoin(ack.joinCode, ' maya ');
    expect(request.displayName).toBe('maya');
    expect(request.seatPlayerIds).toEqual([mayaId]); // not Noor (connected), not the Facilitator
    expect(request.canJoinAsNew).toBe(false);
    // Held means held: nothing was written and nobody was added.
    expect(Object.keys(readState(ack.sessionId).players)).toHaveLength(3);

    const identityP = next<SessionIdentityPayload>(joiner, 'SESSION_IDENTITY');
    const stateP = stateWhere(joiner, (s) => s.disconnectedPlayerIds.length === 0);
    const bombP = next<BombState>(joiner, 'BOMB_INIT');
    const timerP = next<TimerState>(joiner, 'TIMER_UPDATE');
    const closedP = next<SeatReclaimClosedPayload>(facilitator, 'SEAT_RECLAIM_CLOSED');
    facilitator.emit('SEAT_RECLAIM_DECIDE', {
      requestId: request.requestId,
      action: 'seat',
      playerId: mayaId,
    });

    // Same durable player, fresh secret; the lost tab's token is gone.
    const identity = await identityP;
    expect(identity.playerId).toBe(mayaId);
    expect(identity.sessionId).toBe(ack.sessionId);
    expect(identity.reattachToken).not.toBe(maya.identity.reattachToken);
    expect(store.data.get(reattachKey(ack.sessionId, maya.identity.reattachToken))).toBeUndefined();
    expect(JSON.parse(store.data.get(reattachKey(ack.sessionId, identity.reattachToken))!)).toEqual({
      playerId: mayaId,
      displayName: 'Maya',
      role: 'defuser',
    });

    // The seat is intact (team, role, original name) and the live round replays.
    const state = await stateP;
    expect(state.players[mayaId]).toMatchObject({ displayName: 'Maya', teamId: 'A', role: 'defuser' });
    expect(Object.keys(state.players)).toHaveLength(3);
    expect(await bombP).toEqual(SAMPLE_BOMB);
    expect((await timerP).pausedAt).not.toBeNull(); // still frozen until resumed
    expect((await closedP).requestId).toBe(request.requestId);

    // She readies up from the new tab — and now the Facilitator can resume.
    const mayaReady = stateWhere(facilitator, (s) => s.players[mayaId]!.isReady);
    joiner.emit('PLAYER_READY', { isReady: true });
    await mayaReady;
    const resumed = stateWhere(facilitator, (s) => s.pausedAt === null);
    facilitator.emit('FACILITATOR_RESUME');
    expect((await resumed).pauseKind).toBeNull();
  });

  it("after a handover the lost tab's old token no longer reattaches", async () => {
    const { ack, maya } = await sceneWithMayaDropped('preparation');
    const { joiner, request } = await holdJoin(ack.joinCode);
    const identityP = next<SessionIdentityPayload>(joiner, 'SESSION_IDENTITY');
    facilitator.emit('SEAT_RECLAIM_DECIDE', {
      requestId: request.requestId,
      action: 'seat',
      playerId: maya.identity.playerId,
    });
    const identity = await identityP;

    // The old tab wakes up and presents its (now dead) token: a stranger.
    const stale = await server.connectClientCapturing(
      { sessionId: ack.sessionId, reattachToken: maya.identity.reattachToken },
      ['SESSION_STATE'],
    );
    expect(await raceTimeout(stale.events.SESSION_STATE!, 150)).toBe('timeout');

    // The new tab's token does reattach — a refresh keeps the reclaimed seat.
    joiner.disconnect();
    await waitFor(() => !isConnected(maya.identity.playerId));
    const refreshed = await server.connectClientCapturingState({
      sessionId: ack.sessionId,
      reattachToken: identity.reattachToken,
    });
    expect(refreshed.state.players[maya.identity.playerId]).toBeDefined();
    expect(isConnected(maya.identity.playerId)).toBe(true);
  });

  // ── The Facilitator's other two answers ────────────────────────────────────
  it('decline: the joiner is told, nothing is written, the prompt closes', async () => {
    const { ack } = await sceneWithMayaDropped('preparation');
    const { joiner, request } = await holdJoin(ack.joinCode);
    const before = store.data.get(sessionKey(ack.sessionId));

    const declined = next<SeatReclaimDeclinedPayload>(joiner, 'SEAT_RECLAIM_DECLINED');
    const closed = next<SeatReclaimClosedPayload>(facilitator, 'SEAT_RECLAIM_CLOSED');
    facilitator.emit('SEAT_RECLAIM_DECIDE', { requestId: request.requestId, action: 'decline' });

    expect((await declined).message).toBe("The facilitator didn't let you in.");
    expect((await closed).requestId).toBe(request.requestId);
    expect(store.data.get(sessionKey(ack.sessionId))).toBe(before);

    // Answering it twice: the request is gone.
    const gone = next<ErrorPayload>(facilitator, 'ERROR');
    facilitator.emit('SEAT_RECLAIM_DECIDE', { requestId: request.requestId, action: 'decline' });
    expect((await gone).code).toBe('SEAT_RECLAIM_GONE');
  });

  it('between rounds: "new player" admits the joiner as a newcomer and leaves the dropped seat alone', async () => {
    const { ack, maya } = await sceneWithMayaDropped('between-rounds');
    const { joiner, request } = await holdJoin(ack.joinCode, 'Late');
    expect(request.canJoinAsNew).toBe(true);
    expect(request.seatPlayerIds).toEqual([maya.identity.playerId]);

    const identityP = next<SessionIdentityPayload>(joiner, 'SESSION_IDENTITY');
    const stateP = stateWhere(joiner, (s) => Object.keys(s.players).length === 4);
    const closed = next<SeatReclaimClosedPayload>(facilitator, 'SEAT_RECLAIM_CLOSED');
    facilitator.emit('SEAT_RECLAIM_DECIDE', { requestId: request.requestId, action: 'new' });

    const identity = await identityP;
    const state = await stateP;
    expect(identity.playerId).not.toBe(maya.identity.playerId);
    expect(state.players[identity.playerId]).toMatchObject({ displayName: 'Late', role: 'spectator' });
    expect(state.players[identity.playerId]!.teamId).toBeUndefined();
    expect(state.players[maya.identity.playerId]).toBeDefined(); // still there to be reclaimed
    expect((await closed).requestId).toBe(request.requestId);
  });

  it('mid-round: "new player" is refused to the Facilitator and the request stays open for a seat', async () => {
    const { ack, maya } = await sceneWithMayaDropped('preparation');
    const { joiner, request } = await holdJoin(ack.joinCode);

    const refused = next<ErrorPayload>(facilitator, 'ERROR');
    facilitator.emit('SEAT_RECLAIM_DECIDE', { requestId: request.requestId, action: 'new' });
    expect((await refused).code).toBe('SESSION_NOT_JOINABLE');

    const identityP = next<SessionIdentityPayload>(joiner, 'SESSION_IDENTITY');
    facilitator.emit('SEAT_RECLAIM_DECIDE', {
      requestId: request.requestId,
      action: 'seat',
      playerId: maya.identity.playerId,
    });
    expect((await identityP).playerId).toBe(maya.identity.playerId);
  });

  // ── Authority and seat guards ──────────────────────────────────────────────
  it('only the Facilitator may answer: a player gets NOT_FACILITATOR and the joiner stays held', async () => {
    const { ack, maya, noor } = await sceneWithMayaDropped('preparation');
    const { joiner, request } = await holdJoin(ack.joinCode);

    const identityP = next<SessionIdentityPayload>(joiner, 'SESSION_IDENTITY');
    const denied = next<ErrorPayload>(noor.socket, 'ERROR');
    noor.socket.emit('SEAT_RECLAIM_DECIDE', {
      requestId: request.requestId,
      action: 'seat',
      playerId: maya.identity.playerId,
    });
    expect((await denied).code).toBe('NOT_FACILITATOR');
    expect(await raceTimeout(identityP, 100)).toBe('timeout');
    expect(isConnected(maya.identity.playerId)).toBe(false);
  });

  it('refuses a connected seat, the Facilitator seat and an unknown seat — and re-sends the prompt', async () => {
    const { ack, facilitatorIdentity, noor } = await sceneWithMayaDropped('preparation');
    const { request } = await holdJoin(ack.joinCode);

    for (const [playerId, code] of [
      [noor.identity.playerId, 'SEAT_TAKEN'],
      [facilitatorIdentity.playerId, 'INVALID_SEAT'],
      ['no-such-player', 'INVALID_SEAT'],
    ] as const) {
      const error = next<ErrorPayload>(facilitator, 'ERROR');
      const again = next<SeatReclaimRequestPayload>(facilitator, 'SEAT_RECLAIM_REQUEST');
      facilitator.emit('SEAT_RECLAIM_DECIDE', { requestId: request.requestId, action: 'seat', playerId });
      expect((await error).code).toBe(code);
      expect((await again).requestId).toBe(request.requestId);
    }
    // No identity was rotated along the way.
    expect(store.data.get(reattachKey(ack.sessionId, noor.identity.reattachToken))).toBeDefined();
    expect(store.data.get(reattachKey(ack.sessionId, facilitatorIdentity.reattachToken))).toBeDefined();
  });

  it('two held joins cannot both take the same seat', async () => {
    const { ack, maya } = await sceneWithMayaDropped('preparation');
    const first = await holdJoin(ack.joinCode, 'Maya');
    const second = await holdJoin(ack.joinCode, 'Also Maya');

    const identityP = next<SessionIdentityPayload>(first.joiner, 'SESSION_IDENTITY');
    // Once the seat is taken, the other prompt refreshes with no seats left.
    const refreshed = new Promise<SeatReclaimRequestPayload>((resolve) => {
      const onRequest = (p: SeatReclaimRequestPayload): void => {
        if (p.requestId !== second.request.requestId || p.seatPlayerIds.length > 0) return;
        facilitator.off('SEAT_RECLAIM_REQUEST', onRequest);
        resolve(p);
      };
      facilitator.on('SEAT_RECLAIM_REQUEST', onRequest);
    });
    facilitator.emit('SEAT_RECLAIM_DECIDE', {
      requestId: first.request.requestId,
      action: 'seat',
      playerId: maya.identity.playerId,
    });
    await identityP;
    expect((await refreshed).seatPlayerIds).toEqual([]);

    const taken = next<ErrorPayload>(facilitator, 'ERROR');
    facilitator.emit('SEAT_RECLAIM_DECIDE', {
      requestId: second.request.requestId,
      action: 'seat',
      playerId: maya.identity.playerId,
    });
    expect((await taken).code).toBe('SEAT_TAKEN');
  });

  // ── Request lifecycle ──────────────────────────────────────────────────────
  it('a held join dies with the joiner: cancel or disconnect closes the prompt', async () => {
    const { ack, maya } = await sceneWithMayaDropped('preparation');

    const cancelled = await holdJoin(ack.joinCode);
    const closedByCancel = next<SeatReclaimClosedPayload>(facilitator, 'SEAT_RECLAIM_CLOSED');
    cancelled.joiner.emit('SEAT_RECLAIM_CANCEL');
    expect((await closedByCancel).requestId).toBe(cancelled.request.requestId);

    const left = await holdJoin(ack.joinCode);
    const closedByLeave = next<SeatReclaimClosedPayload>(facilitator, 'SEAT_RECLAIM_CLOSED');
    left.joiner.disconnect();
    expect((await closedByLeave).requestId).toBe(left.request.requestId);

    const gone = next<ErrorPayload>(facilitator, 'ERROR');
    facilitator.emit('SEAT_RECLAIM_DECIDE', {
      requestId: left.request.requestId,
      action: 'seat',
      playerId: maya.identity.playerId,
    });
    expect((await gone).code).toBe('SEAT_RECLAIM_GONE');
    expect(isConnected(maya.identity.playerId)).toBe(false);
  });

  it('a Facilitator who refreshes gets their open prompts back', async () => {
    const { ack, facilitatorIdentity, maya } = await sceneWithMayaDropped('preparation');
    const { request } = await holdJoin(ack.joinCode);

    const refreshed = await server.connectClientCapturing(
      { sessionId: ack.sessionId, reattachToken: facilitatorIdentity.reattachToken },
      ['SEAT_RECLAIM_REQUEST'],
    );
    expect(await refreshed.events.SEAT_RECLAIM_REQUEST).toEqual({
      requestId: request.requestId,
      displayName: 'Maya',
      seatPlayerIds: [maya.identity.playerId],
      canJoinAsNew: false,
    });
  });

  it('if the dropped player returns on their own token, the prompt refreshes with that seat gone', async () => {
    const { ack, maya } = await sceneWithMayaDropped('preparation');
    const { request } = await holdJoin(ack.joinCode, 'Somebody');

    const refreshed = next<SeatReclaimRequestPayload>(facilitator, 'SEAT_RECLAIM_REQUEST');
    await server.connectClient({ sessionId: ack.sessionId, reattachToken: maya.identity.reattachToken });
    expect(await refreshed).toMatchObject({ requestId: request.requestId, seatPlayerIds: [] });
  });

  // ── What must NOT change ───────────────────────────────────────────────────
  it('the lobby never holds a join: a dropped lobby seat is no obstacle to joining', async () => {
    const { ack } = await sceneWithMayaDropped('lobby');
    const joiner = await server.connectClient();
    const held = next(joiner, 'SEAT_RECLAIM_PENDING');
    const identity = next<SessionIdentityPayload>(joiner, 'SESSION_IDENTITY');
    joiner.emit('SESSION_JOIN', { joinCode: ack.joinCode, displayName: 'Maya', role: 'expert' });
    const mine = await identity;
    expect(readState(ack.sessionId).players[mine.playerId]).toMatchObject({ displayName: 'Maya' });
    expect(await raceTimeout(held, 50)).toBe('timeout');
  });

  it('with every seat connected, a mid-round join is still refused outright', async () => {
    const { ack, maya } = await sceneWithMayaDropped('preparation');
    // Maya is back on her own token: no dropped seats remain.
    await server.connectClient({ sessionId: ack.sessionId, reattachToken: maya.identity.reattachToken });
    await waitFor(() => isConnected(maya.identity.playerId));

    const joiner = await server.connectClient();
    const error = next<ErrorPayload>(joiner, 'ERROR');
    joiner.emit('SESSION_JOIN', { joinCode: ack.joinCode, displayName: 'Late', role: 'expert' });
    expect((await error).code).toBe('SESSION_NOT_JOINABLE');
  });

  it('closing the session tells anyone still held that there is nothing to join', async () => {
    const { ack } = await sceneWithMayaDropped('preparation');
    const { joiner } = await holdJoin(ack.joinCode);
    const declined = next<SeatReclaimDeclinedPayload>(joiner, 'SEAT_RECLAIM_DECLINED');
    facilitator.emit('SESSION_CLOSE');
    expect((await declined).message).toBe('The facilitator closed the session.');
  });
});

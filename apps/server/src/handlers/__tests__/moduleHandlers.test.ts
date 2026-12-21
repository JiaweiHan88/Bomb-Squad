import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import type {
  SessionState,
  SessionCreatedPayload,
  ErrorPayload,
  BombState,
  ModuleUpdate,
  StrikePayload,
  StrikeCount,
  BombContext,
  WireColor,
  TimerState,
  ButtonState,
} from '@bomb-squad/shared';
import { solveWires } from '@bomb-squad/shared';
import { registerSessionHandlers } from '../sessionHandlers.js';
import { registerModuleHandlers, actionInstant, MAX_CLIENT_LAG_MS } from '../moduleHandlers.js';
import { bombKey, sessionKey, timerKey } from '../../state/keys.js';
import {
  startTestSocketServer,
  createMemoryRedisStore,
  createTestScheduler,
  noopLog,
  fakeArchive,  type TestSocketServer,
  type TestClientSocket,
  type MemoryRedisStore,
  type TestScheduler,
  readyAll,
} from './testSocketServer.js';

/**
 * MODULE_INTERACT handler (Story 4.7) — integration tests through a real socket
 * round-trip. The session is driven to an active round via the real
 * SESSION_CREATE → JOIN → TEAM_ASSIGN → PREPARATION_OPEN → ROUND_START flow (so
 * roles are committed and team rooms joined), then each team's bomb is replaced
 * with a CONTROLLED single-wires bomb so defuse / strike / explosion are
 * deterministic. The pure bombReducer is exercised directly — never mocked.
 */

function nextEvent<T>(socket: TestClientSocket, event: string): Promise<T> {
  return new Promise<T>((resolve) => {
    socket.once(event as 'SESSION_STATE', ((payload: T) => resolve(payload)) as never);
  });
}

function createSession(socket: TestClientSocket): Promise<SessionCreatedPayload> {
  return new Promise((resolve) => socket.emit('SESSION_CREATE', {}, resolve));
}

const CTX_FIXED: BombContext = { serialNumber: 'AB1CD2', batteryCount: 0, indicators: [], ports: [] };

/**
 * Controlled bomb: one three-wire wires module whose GDD solution IS the given
 * index. The answer is no longer stored in state (Sprint 2 retro AI1) — the
 * reducer recomputes solveWires(colours, ctx) — so the layout, not a baked
 * field, must produce the wanted index. (3-wire rules can't yield index 0, so
 * 0 is only ever the "wrong cut".) Verified against solveWires below.
 */
function wiresBomb(correctIndex: number, strikes: StrikeCount = 0): BombState {
  const layoutByIndex: Record<number, readonly WireColor[]> = {
    1: ['blue', 'blue', 'blue'], // no red → rule 3① cut the 2nd
    2: ['red', 'blue', 'yellow'], // otherwise → rule 3④ cut the last
  };
  const colors = layoutByIndex[correctIndex];
  if (!colors || solveWires(colors, CTX_FIXED) !== correctIndex) {
    throw new Error(`wiresBomb: no 3-wire layout solving at index ${correctIndex}`);
  }
  return {
    context: CTX_FIXED,
    modules: [
      {
        moduleId: 'wires',
        status: 'armed',
        data: {
          wires: colors.map((color) => ({ color, cut: false })),
          ctx: CTX_FIXED,
        },
      },
    ],
    strikes,
    solved: false,
  };
}

/**
 * One simon-says module with a single-flash sequence, at the given team strike
 * count. CTX_FIXED serial 'AB1CD2' contains a vowel → Table A. At 0 strikes a
 * red flash maps to blue; at 1 strike it maps to yellow — used to prove the
 * server stamps the AUTHORITATIVE strike count (Story 7.2, AC4).
 */
function simonBomb(strikes: StrikeCount = 0): BombState {
  return {
    context: CTX_FIXED,
    modules: [
      {
        moduleId: 'simon-says',
        status: 'armed',
        data: { sequence: ['red'], stage: 1, progress: 0, ctx: CTX_FIXED },
      },
    ],
    strikes,
    solved: false,
  };
}

/**
 * One the-button module whose answer is HOLD (yellow → rule 5) with a blue
 * strip, so it solves only when held ≥ HOLD_THRESHOLD_MS and released while
 * the countdown shows a 4.
 */
function buttonBomb(): BombState {
  const data: ButtonState = {
    color: 'yellow',
    label: 'Press',
    stripColor: 'blue',
    held: false,
    heldSince: null,
    ctx: CTX_FIXED,
  };
  return { context: CTX_FIXED, modules: [{ moduleId: 'the-button', status: 'armed', data }], strikes: 0, solved: false };
}

describe('actionInstant — clamped client timing claim', () => {
  it('honours a claim within the lag window', () => {
    expect(actionInstant(9_800, 10_000)).toBe(9_800);
    expect(actionInstant(10_000 - MAX_CLIENT_LAG_MS, 10_000)).toBe(10_000 - MAX_CLIENT_LAG_MS);
  });
  it('clamps a claim further back than the window, or in the future', () => {
    expect(actionInstant(2_000, 10_000)).toBe(10_000 - MAX_CLIENT_LAG_MS);
    expect(actionInstant(99_999, 10_000)).toBe(10_000);
  });
  it('falls back to the arrival time for a missing / non-numeric claim', () => {
    for (const bad of [undefined, null, '9000', NaN, Infinity]) expect(actionInstant(bad, 10_000)).toBe(10_000);
  });
});

describe('MODULE_INTERACT handler (Story 4.7)', () => {
  let server: TestSocketServer;
  let store: MemoryRedisStore;
  let scheduler: TestScheduler;
  let facilitator: TestClientSocket;
  let maya: TestClientSocket;
  let devon: TestClientSocket;

  beforeEach(async () => {
    store = createMemoryRedisStore();
    server = await startTestSocketServer((io) => {
      scheduler = createTestScheduler({ redis: store, io, log: noopLog });
      registerSessionHandlers(io, { redis: store, log: noopLog, timer: scheduler, archive: fakeArchive });
      registerModuleHandlers(io, { redis: store, log: noopLog, timer: scheduler, archive: fakeArchive });
    });
    facilitator = await server.connectClient();
    maya = await server.connectClient();
    devon = await server.connectClient();
  });

  afterEach(async () => {
    await server.close();
  });

  function idOf(state: SessionState, displayName: string): string {
    return Object.values(state.players).find((p) => p.displayName === displayName)!.playerId;
  }

  function joinAs(socket: TestClientSocket, joinCode: string, displayName: string): Promise<SessionState> {
    const statePromise = nextEvent<SessionState>(socket, 'SESSION_STATE');
    socket.emit('SESSION_JOIN', { joinCode, displayName, role: 'expert' });
    return statePromise;
  }

  /**
   * Bring the session to an active round and replace Team A's bomb with `bomb`.
   * Maya (Defuser) + Devon (Expert) are BOTH on Team A — a valid 2-player team
   * (the min-team-size guard requires ≥2: one defuses, the other reads the
   * manual). A single-team session is allowed; these module tests only exercise
   * Team A's bomb. Returns once Maya has received all of ROUND_START's broadcasts
   * (TIMER_UPDATE is last to her) so a later listener can't race a stale snapshot.
   */
  async function activeRound(bomb: BombState): Promise<{ sessionId: string }> {
    const ack = await createSession(facilitator);
    const j1 = await joinAs(maya, ack.joinCode, 'Maya');
    const mayaId = idOf(j1, 'Maya');
    const j2 = await joinAs(devon, ack.joinCode, 'Devon');
    const devonId = idOf(j2, 'Devon');

    const everyone = () =>
      Promise.all([facilitator, maya, devon].map((s) => nextEvent<SessionState>(s, 'SESSION_STATE')));
    let done = everyone();
    facilitator.emit('TEAM_ASSIGN', { playerId: mayaId, teamId: 'A', role: 'expert' });
    await done;
    done = everyone();
    facilitator.emit('TEAM_ASSIGN', { playerId: devonId, teamId: 'A', role: 'expert' });
    await done;
    await readyAll(store, ack.sessionId);
    done = everyone();
    facilitator.emit('PREPARATION_OPEN');
    await done;

    const mayaTimer = nextEvent(maya, 'TIMER_UPDATE');
    facilitator.emit('ROUND_START');
    await mayaTimer;

    // Replace the generated bomb with the controlled one (team-private key).
    await store.setJSON(bombKey(ack.sessionId, 'A'), bomb);
    return { sessionId: ack.sessionId };
  }

  it('correct cut → MODULE_UPDATE solved to the team room + BOMB_DEFUSED', async () => {
    const { sessionId } = await activeRound(wiresBomb(1));

    const updatePromise = nextEvent<ModuleUpdate>(maya, 'MODULE_UPDATE');
    const defusedPromise = nextEvent<{ teamId: string; elapsedMs: number }>(maya, 'BOMB_DEFUSED');
    maya.emit('MODULE_INTERACT', { teamId: 'A', moduleIndex: 0, action: { type: 'CUT', wireIndex: 1 } });

    const update = await updatePromise;
    expect(update.moduleIndex).toBe(0);
    expect(update.state.status).toBe('solved');

    const defused = await defusedPromise;
    expect(defused.teamId).toBe('A');
    expect(typeof defused.elapsedMs).toBe('number');

    const persisted = JSON.parse(store.data.get(bombKey(sessionId, 'A'))!) as BombState;
    expect(persisted.solved).toBe(true);
    expect(persisted.modules[0].status).toBe('solved');
  });

  it('stamps the AUTHORITATIVE strike count onto the action, overriding a spoofed client value (Story 7.2, AC4)', async () => {
    // Team already has 1 strike. Simon Table A: at 0 strikes red→blue, at 1
    // strike red→yellow. The client spoofs strikeCount:0 while pressing yellow —
    // wrong under the spoofed table, CORRECT under the real strike count.
    await activeRound(simonBomb(1));

    const updatePromise = nextEvent<ModuleUpdate>(maya, 'MODULE_UPDATE');
    maya.emit('MODULE_INTERACT', {
      teamId: 'A',
      moduleIndex: 0,
      action: { type: 'PRESS', color: 'yellow', strikeCount: 0 },
    });

    // Server used bomb.strikes (1), not the client's 0 → the press solves.
    const update = await updatePromise;
    expect(update.state.status).toBe('solved');
  });

  it('wrong cut → MODULE_UPDATE armed (post struck rollup) + STRIKE, no defuse', async () => {
    await activeRound(wiresBomb(1));

    const updatePromise = nextEvent<ModuleUpdate>(maya, 'MODULE_UPDATE');
    const strikePromise = nextEvent<StrikePayload>(maya, 'STRIKE');
    const defusedSpy = jest.fn();
    maya.on('BOMB_DEFUSED', defusedSpy);
    maya.emit('MODULE_INTERACT', { teamId: 'A', moduleIndex: 0, action: { type: 'CUT', wireIndex: 0 } });

    const update = await updatePromise;
    // 'struck' is transient: the broadcast module state is the rolled-up 'armed'.
    expect(update.state.status).toBe('armed');

    const strike = await strikePromise;
    expect(strike).toMatchObject({ teamId: 'A', strikes: 1 });
    expect(strike.timer).toBeDefined();
    expect(defusedSpy).not.toHaveBeenCalled();
  });

  it('third strike → STRIKE(3) for the count, then BOMB_EXPLODED, timer key cleared', async () => {
    // Seed at 2 strikes so the next wrong cut is the terminal third.
    const { sessionId } = await activeRound(wiresBomb(1, 2));

    const updatePromise = nextEvent<ModuleUpdate>(maya, 'MODULE_UPDATE');
    const strikePromise = nextEvent<StrikePayload>(maya, 'STRIKE');
    const explodedPromise = nextEvent<{ teamId: string }>(maya, 'BOMB_EXPLODED');
    maya.emit('MODULE_INTERACT', { teamId: 'A', moduleIndex: 0, action: { type: 'CUT', wireIndex: 0 } });

    await updatePromise;
    // The terminal strike still broadcasts the count (3) so the client labels the
    // loss DETONATED (not TIME EXPIRED) and lights the 3rd strike dot. No timer
    // rebase happens (escalateOnStrike is skipped) — it carries the live timer.
    const strike = await strikePromise;
    expect(strike.strikes).toBe(3);
    const exploded = await explodedPromise;
    expect(exploded.teamId).toBe('A');
    // resolveRound deletes the team's live timer key (the per-team fence).
    expect(store.data.has(timerKey(sessionId, 'A'))).toBe(false);
  });

  it('out-of-range moduleIndex → ERROR, no broadcast', async () => {
    await activeRound(wiresBomb(1));

    const updateSpy = jest.fn();
    maya.on('MODULE_UPDATE', updateSpy);
    const errorPromise = nextEvent<ErrorPayload>(maya, 'ERROR');
    maya.emit('MODULE_INTERACT', { teamId: 'A', moduleIndex: 5, action: { type: 'CUT', wireIndex: 0 } });

    const error = await errorPromise;
    expect(error.code).toBe('INVALID_MODULE_INTERACT');
    expect(error.recoverable).toBe(true);
    await new Promise((r) => setTimeout(r, 80));
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it('a PAUSED round refuses MODULE_INTERACT (SESSION_PAUSED) — no cut, no detonate (Story 8.7, bug 2026-06-21)', async () => {
    const { sessionId } = await activeRound(wiresBomb(1, 2)); // 2 strikes — a cut here would detonate
    // Freeze the session as FACILITATOR_PAUSE does (pausedAt is orthogonal to status).
    const live = JSON.parse(store.data.get(sessionKey(sessionId))!) as SessionState;
    await store.setJSON(sessionKey(sessionId), { ...live, pausedAt: 1_000, pauseKind: 'facilitator' });

    const updateSpy = jest.fn();
    maya.on('MODULE_UPDATE', updateSpy);
    const explodeSpy = jest.fn();
    maya.on('BOMB_EXPLODED', explodeSpy);
    const errorPromise = nextEvent<ErrorPayload>(maya, 'ERROR');
    maya.emit('MODULE_INTERACT', { teamId: 'A', moduleIndex: 0, action: { type: 'CUT', wireIndex: 0 } });
    const error = await errorPromise;

    expect(error.code).toBe('SESSION_PAUSED');
    await new Promise((r) => setTimeout(r, 50));
    expect(updateSpy).not.toHaveBeenCalled();
    expect(explodeSpy).not.toHaveBeenCalled();
    // The bomb is untouched — still 2 strikes, not detonated.
    const bomb = JSON.parse(store.data.get(bombKey(sessionId, 'A'))!) as BombState;
    expect(bomb.strikes).toBe(2);
  });

  it("a socket interacting with a team it does not defuse → NOT_TEAM_DEFUSER", async () => {
    await activeRound(wiresBomb(1));

    const updateSpy = jest.fn();
    maya.on('MODULE_UPDATE', updateSpy);
    const errorPromise = nextEvent<ErrorPayload>(maya, 'ERROR');
    // Maya defuses Team A; claiming Team B is rejected.
    maya.emit('MODULE_INTERACT', { teamId: 'B', moduleIndex: 0, action: { type: 'CUT', wireIndex: 0 } });

    const error = await errorPromise;
    expect(error.code).toBe('NOT_TEAM_DEFUSER');
    await new Promise((r) => setTimeout(r, 80));
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it('malformed action (not an object) → ERROR, no broadcast, no throw', async () => {
    await activeRound(wiresBomb(1));

    const updateSpy = jest.fn();
    maya.on('MODULE_UPDATE', updateSpy);
    const errorPromise = nextEvent<ErrorPayload>(maya, 'ERROR');
    maya.emit('MODULE_INTERACT', {
      teamId: 'A',
      moduleIndex: 0,
      action: 'CUT',
    } as never);

    const error = await errorPromise;
    expect(error.code).toBe('INVALID_MODULE_INTERACT');
    await new Promise((r) => setTimeout(r, 80));
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it('a malformed-but-shaped action the reducer rejects is a silent no-op (no broadcast, no error)', async () => {
    await activeRound(wiresBomb(1));

    const updateSpy = jest.fn();
    const errorSpy = jest.fn();
    maya.on('MODULE_UPDATE', updateSpy);
    maya.on('ERROR', errorSpy);
    // Object action with an out-of-range wireIndex: the wires reducer no-ops
    // (returns same state) → bombReducer returns same ref → handler emits nothing.
    maya.emit('MODULE_INTERACT', {
      teamId: 'A',
      moduleIndex: 0,
      action: { type: 'CUT', wireIndex: 99 },
    });

    await new Promise((r) => setTimeout(r, 120));
    expect(updateSpy).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('interacting with an already-solved module is an inert no-op (no second MODULE_UPDATE)', async () => {
    await activeRound(wiresBomb(1));

    // First cut solves it.
    const firstUpdate = nextEvent<ModuleUpdate>(maya, 'MODULE_UPDATE');
    maya.emit('MODULE_INTERACT', { teamId: 'A', moduleIndex: 0, action: { type: 'CUT', wireIndex: 1 } });
    await firstUpdate;

    // A second interaction on the solved module is inert (solved-inert guard).
    const updateSpy = jest.fn();
    const errorSpy = jest.fn();
    maya.on('MODULE_UPDATE', updateSpy);
    maya.on('ERROR', errorSpy);
    maya.emit('MODULE_INTERACT', { teamId: 'A', moduleIndex: 0, action: { type: 'CUT', wireIndex: 0 } });

    await new Promise((r) => setTimeout(r, 120));
    expect(updateSpy).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('interacting with an already-detonated bomb (3 strikes) → ERROR, no stray broadcast', async () => {
    // resolveRound deletes the timer key but NOT the bombKey, and an exploded
    // bomb keeps its modules 'armed' — a late/queued cut must not reduce/broadcast
    // into an already-resolved round.
    await activeRound(wiresBomb(1, 3));

    const updateSpy = jest.fn();
    maya.on('MODULE_UPDATE', updateSpy);
    const errorPromise = nextEvent<ErrorPayload>(maya, 'ERROR');
    maya.emit('MODULE_INTERACT', { teamId: 'A', moduleIndex: 0, action: { type: 'CUT', wireIndex: 0 } });

    const error = await errorPromise;
    expect(error.code).toBe('NO_ACTIVE_BOMB');
    expect(error.recoverable).toBe(true);
    await new Promise((r) => setTimeout(r, 80));
    expect(updateSpy).not.toHaveBeenCalled();
  });

  describe('The Button — server-stamped timing', () => {
    /** Server instant at which the live countdown shows `remaining` ms. */
    async function instantShowing(sessionId: string, remaining: number): Promise<number> {
      const t = (await store.getJSON<TimerState>(timerKey(sessionId, 'A')))!;
      return t.startedAt + (t.remainingAtStart - remaining) / t.speedMultiplier;
    }

    async function interact(action: object): Promise<ModuleUpdate> {
      const update = nextEvent<ModuleUpdate>(maya, 'MODULE_UPDATE');
      maya.emit('MODULE_INTERACT', { teamId: 'A', moduleIndex: 0, action });
      return update;
    }

    it('a hold released while the timer shows the strip digit solves; client digits are ignored', async () => {
      const { sessionId } = await activeRound(buttonBomb());
      // "1:04" (64.5 s left) contains the blue strip's 4.
      const releaseAt = await instantShowing(sessionId, 64_500);
      scheduler.setNow(releaseAt - 1_000);
      const down = await interact({ type: 'PRESS', at: 0 }); // absurd claim → clamped
      expect((down.state.data as ButtonState).held).toBe(true);
      expect((down.state.data as ButtonState).heldSince).toBe(releaseAt - 1_000 - MAX_CLIENT_LAG_MS);
      scheduler.setNow(releaseAt);
      const up = await interact({ type: 'RELEASE', at: releaseAt, timerDigits: [9, 9, 9] });
      expect(up.state.status).toBe('solved');
    });

    it('a client faking the strip digit is struck: the server reads the timer itself', async () => {
      const { sessionId } = await activeRound(buttonBomb());
      // "1:02" — no 4 on the display.
      const releaseAt = await instantShowing(sessionId, 62_500);
      scheduler.setNow(releaseAt - 1_000);
      await interact({ type: 'PRESS', at: releaseAt - 1_000 });
      scheduler.setNow(releaseAt);
      const strike = nextEvent<StrikePayload>(maya, 'STRIKE');
      const up = await interact({ type: 'RELEASE', at: releaseAt, timerDigits: [4] });
      expect(up.state.status).toBe('armed'); // struck, rolled up
      expect((await strike).strikes).toBe(1);
    });

    it('back-dating a release to when a 4 was showing is clamped and struck', async () => {
      const { sessionId } = await activeRound(buttonBomb());
      const fourShowing = await instantShowing(sessionId, 64_500); // "1:04"
      const arrival = await instantShowing(sessionId, 62_500); // "1:02", 2 s later
      scheduler.setNow(fourShowing - 1_000);
      await interact({ type: 'PRESS', at: fourShowing - 1_000 });
      scheduler.setNow(arrival);
      const up = await interact({ type: 'RELEASE', at: fourShowing, timerDigits: [4] });
      expect(up.state.status).toBe('armed'); // clamped to arrival − 400 ms → "1:02" → strike
    });

    it('tapping a hold-answer button strikes, even on the strip digit', async () => {
      const { sessionId } = await activeRound(buttonBomb());
      const releaseAt = await instantShowing(sessionId, 64_500);
      scheduler.setNow(releaseAt - 100);
      await interact({ type: 'PRESS', at: releaseAt - 100 });
      scheduler.setNow(releaseAt);
      const up = await interact({ type: 'RELEASE', at: releaseAt, timerDigits: [] });
      expect(up.state.status).toBe('armed'); // struck: 100 ms is a tap
    });
  });

  it('a never-joined socket → NOT_IN_SESSION', async () => {
    const outsider = await server.connectClient();
    const errorPromise = nextEvent<ErrorPayload>(outsider, 'ERROR');
    outsider.emit('MODULE_INTERACT', { teamId: 'A', moduleIndex: 0, action: { type: 'CUT', wireIndex: 0 } });
    const error = await errorPromise;
    expect(error.code).toBe('NOT_IN_SESSION');
  });
});

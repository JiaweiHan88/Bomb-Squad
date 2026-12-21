import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BombState, ModuleState } from '@bomb-squad/shared';
import { useGameStore } from '../../store/gameStore.js';
import { useUiStore } from '../../store/uiStore.js';
import { setModuleInteractionReadOnly } from '../../modules/interaction.js';
import { bindServerEvents } from '../../net/bindServerEvents.js';
import type { AppClientSocket } from '../../net/socket.js';
import {
  playModuleUpdate,
  playMorseFlash,
  playSimonFlash,
  playStrike,
  playTick,
  soundForAction,
  tickLevel,
} from '../gameSounds.js';
import { playSound } from '../player.js';

vi.mock('../player.js', () => ({ playSound: vi.fn(), playHits: vi.fn(), unlockSound: vi.fn() }));

const mod = (moduleId: string, data: unknown = {}, status: ModuleState<unknown>['status'] = 'armed') =>
  ({ moduleId, status, data }) as ModuleState<unknown>;
const bombOf = (modules: ModuleState<unknown>[], strikes = 0) =>
  ({ modules, strikes, solved: false }) as unknown as BombState;
const played = () => vi.mocked(playSound).mock.calls.map(([cue]) => cue.id);

beforeEach(() => {
  vi.mocked(playSound).mockClear();
  setModuleInteractionReadOnly(false);
  useUiStore.setState({ activeModuleIndex: null });
  useGameStore.setState({ bomb: null, resolution: null, timer: null });
});

describe('soundForAction', () => {
  it('snips a live wire but not a severed one', () => {
    const wires = mod('wires', { wires: [{ cut: false }, { cut: true }] });
    expect(soundForAction(wires, { type: 'CUT', wireIndex: 0 })?.cue.id).toBe('snip');
    expect(soundForAction(wires, { type: 'CUT', wireIndex: 1 })).toBeNull();
  });

  it('finds Wire Sequences wires by their index across panels', () => {
    const seq = mod('wire-sequences', { panels: [{ wires: [{ cut: false }] }, { wires: [{ cut: true }] }] });
    expect(soundForAction(seq, { type: 'CUT', wireIndex: 0 })?.cue.id).toBe('snip');
    expect(soundForAction(seq, { type: 'CUT', wireIndex: 1 })).toBeNull();
    expect(soundForAction(seq, { type: 'NAV', direction: 'up' })?.cue.id).toBe('button');
  });

  it('splits The Button into press and release', () => {
    const button = mod('the-button');
    expect(soundForAction(button, { type: 'PRESS' })?.hits.map((h) => h.note)).toEqual([0]);
    expect(soundForAction(button, { type: 'RELEASE', timerDigits: [] })?.hits.map((h) => h.note)).toEqual([1]);
  });

  it('plays the pressed colour on Simon, a click elsewhere, nothing when solved', () => {
    const simon = soundForAction(mod('simon-says'), { type: 'PRESS', color: 'green' });
    expect([simon?.cue.id, simon?.hits[0]?.note]).toEqual(['simon', 2]);
    expect(soundForAction(mod('keypads'), { type: 'PRESS', keyIndex: 0 })?.cue.id).toBe('button');
    expect(soundForAction(mod('keypads', {}, 'solved'), { type: 'PRESS' })).toBeNull();
    expect(soundForAction(undefined, { type: 'PRESS' })).toBeNull();
  });
});

describe('game moments', () => {
  it('buzzes on strikes 1 and 2 only', () => {
    playStrike(0, 1);
    playStrike(1, 2);
    playStrike(2, 3);
    playStrike(2, 2);
    expect(played()).toEqual(['strike', 'strike']);
  });

  it('chimes once per solve, with the pitch of its module type', () => {
    const bomb = bombOf([mod('wires'), mod('mazes', {}, 'solved')]);
    playModuleUpdate(bomb, 0, mod('wires'));
    playModuleUpdate(bomb, 1, mod('mazes', {}, 'solved'));
    expect(played()).toEqual([]);
    playModuleUpdate(bomb, 0, mod('wires', {}, 'solved'));
    playModuleUpdate(bombOf([mod('mazes')]), 0, mod('mazes', {}, 'solved'));
    const notes = vi.mocked(playSound).mock.calls.map(([, options]) => options?.note);
    expect(notes[0]).not.toBe(notes[1]);
  });

  it('ticks louder under 30s and again under 10s, and never for a watcher', () => {
    expect(tickLevel(31_000)).toBeLessThan(tickLevel(29_000));
    expect(tickLevel(29_000)).toBeLessThan(tickLevel(9_000));
    playTick(20_000);
    playTick(0);
    setModuleInteractionReadOnly(true);
    playTick(20_000);
    expect(played()).toEqual(['tick']);
  });

  it('sounds Simon and Morse only for the module the Defuser is zoomed in on', () => {
    useGameStore.setState({ bomb: bombOf([mod('simon-says'), mod('morse-code')]) });
    playSimonFlash(0, 'red');
    expect(played()).toEqual([]);
    useUiStore.setState({ activeModuleIndex: 1 });
    playSimonFlash(0, 'red');
    playMorseFlash(1, 3);
    expect(played()).toEqual(['morse']);
    setModuleInteractionReadOnly(true);
    playMorseFlash(1, 3);
    expect(played()).toEqual(['morse']);
  });
});

describe('server events', () => {
  const handlers = new Map<string, (payload: unknown) => void>();
  const socket = {
    on: (event: string, handler: (payload: unknown) => void) => handlers.set(event, handler),
    off: () => {},
    io: { on: () => {}, off: () => {} },
  } as unknown as AppClientSocket;
  const timer = { startedAt: 0, remainingAtStart: 60_000, speedMultiplier: 1, pausedAt: null };

  it('plays live events but stays silent when a reconnect replays the bomb', () => {
    bindServerEvents(socket);
    handlers.get('BOMB_INIT')?.(bombOf([mod('wires', {}, 'solved'), mod('mazes')], 2));
    expect(played()).toEqual([]);
    handlers.get('STRIKE')?.({ teamId: 'A', strikes: 3, timer });
    handlers.get('BOMB_EXPLODED')?.({ teamId: 'A', elapsedMs: 1 });
    expect(played()).toEqual(['explosion']);
    expect(useGameStore.getState().resolution?.outcome).toBe('exploded');
  });
});

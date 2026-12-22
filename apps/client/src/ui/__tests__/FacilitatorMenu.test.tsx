import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionState } from '@bomb-squad/shared';
import { createMockSocket, type MockSocket } from '../../test/mockSocket.js';
import { makePlayer, makeSession } from '../../test/fixtures.js';
import { useGameStore } from '../../store/gameStore.js';

vi.mock('../../net/socket.js', () => ({ getSocket: vi.fn(), createSocket: vi.fn() }));
import { getSocket } from '../../net/socket.js';
import FacilitatorMenu from '../FacilitatorMenu.js';
import { ABORT_ROUND, CLOSE_SESSION, CONFIRM, END_GAME_NOW, FACILITATOR_MENU } from '../copy.js';

let mock: MockSocket;

function seed(overrides: Partial<SessionState> = {}, myPlayerId = 'fac') {
  const session = makeSession({
    players: {
      fac: makePlayer({ playerId: 'fac', displayName: 'Faci', role: 'facilitator' }),
      p1: makePlayer({ playerId: 'p1', displayName: 'Maya', role: 'defuser', teamId: 'A' }),
    },
    ...overrides,
  });
  useGameStore.setState({ session, myPlayerId });
}

const actionKeys = () =>
  within(screen.getByTestId('facilitator-menu-panel'))
    .getAllByTestId(/^facilitator-action-/)
    .map((el) => el.dataset.testid!.replace('facilitator-action-', ''));

async function openMenu(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: new RegExp(FACILITATOR_MENU) }));
}

beforeEach(() => {
  mock = createMockSocket();
  vi.mocked(getSocket).mockReturnValue(mock.socket);
  useGameStore.setState({ session: null, myPlayerId: null });
});

describe('FacilitatorMenu', () => {
  it('is hidden from players and when there is no session', () => {
    const { rerender } = render(<FacilitatorMenu />);
    expect(screen.queryByTestId('facilitator-menu')).not.toBeInTheDocument();
    seed({}, 'p1');
    rerender(<FacilitatorMenu />);
    expect(screen.queryByTestId('facilitator-menu')).not.toBeInTheDocument();
  });

  it.each([
    ['lobby', {}, ['close']],
    ['round-1 preparation', { status: 'preparation', roundNumber: 1 }, ['close']],
    ['round-2 preparation', { status: 'preparation', roundNumber: 2 }, ['end', 'close']],
    ['active', { status: 'active', roundNumber: 1 }, ['abort', 'end', 'close']],
    ['between-rounds', { status: 'between-rounds', roundNumber: 1 }, ['end', 'close']],
    ['ended', { status: 'ended', roundNumber: 2 }, ['close']],
  ] as const)('offers the right actions in the %s phase', async (_name, overrides, expected) => {
    const user = userEvent.setup();
    seed(overrides as Partial<SessionState>);
    render(<FacilitatorMenu />);
    await openMenu(user);
    expect(actionKeys()).toEqual(expected);
  });

  it.each([
    [ABORT_ROUND, 'abort', ['ROUND_ABORT']],
    [END_GAME_NOW, 'end', ['SESSION_END', { early: true }]],
    [CLOSE_SESSION, 'close', ['SESSION_CLOSE']],
  ] as const)('%s emits only after the confirm step', async (label, key, args) => {
    const user = userEvent.setup();
    seed({ status: 'active', roundNumber: 1 });
    render(<FacilitatorMenu />);
    await openMenu(user);
    const row = screen.getByTestId(`facilitator-action-${key}`);
    await user.click(within(row).getByRole('button', { name: label }));
    expect(mock.emit).not.toHaveBeenCalled();
    await user.click(within(row).getByRole('button', { name: CONFIRM }));
    expect(mock.emit).toHaveBeenCalledWith(...args);
  });

  it('shows a rejection inline and folds away when the phase changes', async () => {
    const user = userEvent.setup();
    seed({ status: 'active', roundNumber: 1 });
    render(<FacilitatorMenu />);
    await openMenu(user);
    act(() => mock.fire('ERROR', { code: 'ROUND_ABORT_FAILED', message: 'Could not abort.', recoverable: true }));
    expect(screen.getByRole('alert')).toHaveTextContent('Could not abort.');

    act(() => seed({ status: 'between-rounds', roundNumber: 1 }));
    expect(screen.queryByTestId('facilitator-menu-panel')).not.toBeInTheDocument();
  });

  it('closes on Escape', async () => {
    const user = userEvent.setup();
    seed();
    render(<FacilitatorMenu />);
    await openMenu(user);
    await user.keyboard('{Escape}');
    expect(screen.queryByTestId('facilitator-menu-panel')).not.toBeInTheDocument();
  });
});

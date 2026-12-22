import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockSocket, type MockSocket } from '../../test/mockSocket.js';
import { makePlayer, makeSession } from '../../test/fixtures.js';
import { useGameStore } from '../../store/gameStore.js';
import { useSeatReclaimStore } from '../../store/seatReclaimStore.js';

vi.mock('../../net/socket.js', () => ({ getSocket: vi.fn(), createSocket: vi.fn() }));
import { getSocket } from '../../net/socket.js';
import SeatReclaim from '../SeatReclaim.js';
import {
  HELD_LOST_BODY,
  HELD_WAITING_BODY,
  RECLAIM_NO_SEATS,
  reclaimMoreWaiting,
  reclaimTitle,
} from '../copy.js';

let mock: MockSocket;

const session = () =>
  makeSession({
    status: 'active',
    facilitatorPlayerId: 'fac',
    players: {
      fac: makePlayer({ playerId: 'fac', displayName: 'Faci', role: 'facilitator' }),
      maya: makePlayer({ playerId: 'maya', displayName: 'Maya', role: 'defuser', teamId: 'A' }),
      odo: makePlayer({ playerId: 'odo', displayName: 'Odo', role: 'spectator' }),
    },
  });

const request = (overrides: Partial<Parameters<ReturnType<typeof useSeatReclaimStore.getState>['upsertRequest']>[0]> = {}) => ({
  requestId: 'r1',
  displayName: 'maya',
  seatPlayerIds: ['maya', 'odo'],
  canJoinAsNew: false,
  ...overrides,
});

beforeEach(() => {
  mock = createMockSocket();
  vi.mocked(getSocket).mockReturnValue(mock.socket);
  useGameStore.setState({ session: null, myPlayerId: null });
  useSeatReclaimStore.setState({ requests: [], held: 'none', heldMessage: null });
});

describe('SeatReclaim — Facilitator prompt', () => {
  it('renders nothing with no held joins, and nothing for a non-facilitator', () => {
    useGameStore.setState({ session: session(), myPlayerId: 'fac' });
    const { container, rerender } = render(<SeatReclaim />);
    expect(container).toBeEmptyDOMElement();

    act(() => {
      useSeatReclaimStore.getState().upsertRequest(request());
      useGameStore.setState({ myPlayerId: 'maya' });
    });
    rerender(<SeatReclaim />);
    expect(screen.queryByTestId('seat-reclaim-prompt')).toBeNull();
  });

  it('offers each dropped seat with its team and role, and hands over the one clicked', async () => {
    useGameStore.setState({ session: session(), myPlayerId: 'fac' });
    useSeatReclaimStore.getState().upsertRequest(request());
    render(<SeatReclaim />);

    expect(screen.getByTestId('seat-reclaim-name')).toHaveTextContent(reclaimTitle('maya'));
    expect(screen.getByTestId('seat-reclaim-seat-maya')).toHaveTextContent(/Maya.*Team A · Defuser/);
    expect(screen.getByTestId('seat-reclaim-seat-odo')).toHaveTextContent(/Odo.*No team · Spectator/);
    // Mid-round: a new player cannot be admitted, so the option is not offered.
    expect(screen.queryByTestId('seat-reclaim-new')).toBeNull();

    await userEvent.click(screen.getByTestId('seat-reclaim-seat-maya'));
    expect(mock.emit).toHaveBeenCalledWith('SEAT_RECLAIM_DECIDE', {
      requestId: 'r1',
      action: 'seat',
      playerId: 'maya',
    });
  });

  it('between rounds: can admit as a new player, or decline', async () => {
    useGameStore.setState({ session: session(), myPlayerId: 'fac' });
    useSeatReclaimStore.getState().upsertRequest(request({ canJoinAsNew: true }));
    render(<SeatReclaim />);

    await userEvent.click(screen.getByTestId('seat-reclaim-new'));
    expect(mock.emit).toHaveBeenLastCalledWith('SEAT_RECLAIM_DECIDE', { requestId: 'r1', action: 'new' });
    await userEvent.click(screen.getByTestId('seat-reclaim-decline'));
    expect(mock.emit).toHaveBeenLastCalledWith('SEAT_RECLAIM_DECIDE', { requestId: 'r1', action: 'decline' });
  });

  it('shows a server refusal inline, and only for answers to a held join', () => {
    useGameStore.setState({ session: session(), myPlayerId: 'fac' });
    useSeatReclaimStore.getState().upsertRequest(request());
    render(<SeatReclaim />);

    act(() => mock.fire('ERROR', { code: 'NOT_PAUSED', message: 'Unrelated.', recoverable: true }));
    expect(screen.queryByRole('alert')).toBeNull();
    act(() => mock.fire('ERROR', { code: 'SEAT_TAKEN', message: 'Maya is already connected.', recoverable: true }));
    expect(screen.getByRole('alert')).toHaveTextContent('Maya is already connected.');
  });

  it('a refreshed request with no seats left says so; closing it reveals the next in line', () => {
    useGameStore.setState({ session: session(), myPlayerId: 'fac' });
    const store = useSeatReclaimStore.getState();
    store.upsertRequest(request());
    store.upsertRequest(request({ requestId: 'r2', displayName: 'Late' }));
    render(<SeatReclaim />);
    expect(screen.getByTestId('seat-reclaim-more')).toHaveTextContent(reclaimMoreWaiting(1));

    act(() => useSeatReclaimStore.getState().upsertRequest(request({ seatPlayerIds: [] })));
    expect(screen.getByTestId('seat-reclaim-name')).toHaveTextContent(reclaimTitle('maya')); // same slot, updated
    expect(screen.getByText(RECLAIM_NO_SEATS)).toBeInTheDocument();

    act(() => useSeatReclaimStore.getState().closeRequest('r1'));
    expect(screen.getByTestId('seat-reclaim-name')).toHaveTextContent(reclaimTitle('Late'));
    expect(screen.queryByTestId('seat-reclaim-more')).toBeNull();
  });
});

describe('SeatReclaim — held joiner', () => {
  it('waiting: says so, and "stop waiting" withdraws the request', async () => {
    useSeatReclaimStore.getState().setHeld('waiting');
    render(<SeatReclaim />);
    expect(screen.getByRole('status')).toHaveTextContent(HELD_WAITING_BODY);

    await userEvent.click(screen.getByTestId('held-join-stop'));
    expect(mock.emit).toHaveBeenCalledWith('SEAT_RECLAIM_CANCEL');
    expect(screen.queryByTestId('held-join')).toBeNull();
  });

  it("declined: shows the server's words until dismissed", async () => {
    useSeatReclaimStore.getState().setHeld('declined', "The facilitator didn't let you in.");
    render(<SeatReclaim />);
    expect(screen.getByRole('alert')).toHaveTextContent("The facilitator didn't let you in.");
    await userEvent.click(screen.getByTestId('held-join-dismiss'));
    expect(screen.queryByTestId('held-join')).toBeNull();
    expect(mock.emit).not.toHaveBeenCalled();
  });

  it('lost connection: explains the request is gone', () => {
    useSeatReclaimStore.getState().setHeld('lost');
    render(<SeatReclaim />);
    expect(screen.getByRole('alert')).toHaveTextContent(HELD_LOST_BODY);
  });

  it('once a session is on screen the held notice is gone (let in)', () => {
    useSeatReclaimStore.getState().setHeld('waiting');
    useGameStore.setState({ session: session(), myPlayerId: 'maya' });
    const { container } = render(<SeatReclaim />);
    expect(container).toBeEmptyDOMElement();
  });
});

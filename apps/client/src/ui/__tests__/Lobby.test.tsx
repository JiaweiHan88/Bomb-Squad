import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockSocket, type MockSocket } from '../../test/mockSocket.js';
import { makePlayer, makeSession, makeTeam } from '../../test/fixtures.js';
import { OPEN_PREPARATION, PREP_TEAM_TOO_SMALL, PREP_WAITING_READY, HOST_TAG } from '../copy.js';
import { useGameStore } from '../../store/gameStore.js';
import { useVoiceStore } from '../../store/voiceStore.js';

vi.mock('../../net/socket.js', () => ({ getSocket: vi.fn(), createSocket: vi.fn() }));
// LobbyMicCheck (rendered inside Lobby) drives the voice controller; mock the
// module so the component test asserts the affordance, not connect internals
// (those are covered by connectVoice.test.ts).
vi.mock('../../voice/connectVoice.js', () => ({
  connectVoice: vi.fn(() => Promise.resolve()),
  disconnectVoice: vi.fn(() => Promise.resolve()),
}));
import { getSocket } from '../../net/socket.js';
import { connectVoice } from '../../voice/connectVoice.js';
import Lobby from '../Lobby.js';

let mock: MockSocket;

/** A session where `fac` is the facilitator viewing the lobby, plus one player. */
function seedFacilitatorLobby() {
  const session = makeSession({
    players: {
      fac: makePlayer({ playerId: 'fac', displayName: 'Faci', role: 'facilitator' }),
      p1: makePlayer({ playerId: 'p1', displayName: 'Maya', role: 'defuser' }),
    },
  });
  useGameStore.setState({ session, myPlayerId: 'fac' });
}

beforeEach(() => {
  mock = createMockSocket();
  vi.mocked(getSocket).mockReturnValue(mock.socket);
  vi.mocked(connectVoice).mockClear();
  useGameStore.setState({ session: null, myPlayerId: null });
  useVoiceStore.setState({ status: 'idle', activeSpeakers: [] });
});

describe('Lobby', () => {
  it('renders nothing when there is no session', () => {
    const { container } = render(<Lobby />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders the roster with each player name', () => {
    seedFacilitatorLobby();
    render(<Lobby />);
    expect(screen.getByText('Maya')).toBeInTheDocument();
    expect(screen.getByText('Faci')).toBeInTheDocument();
  });

  it('emits TEAM_ASSIGN when the facilitator assigns a player to a team', async () => {
    const user = userEvent.setup();
    seedFacilitatorLobby();
    render(<Lobby />);

    const assignGroup = screen.getByRole('group', { name: 'Assign Maya to a team' });
    await user.click(within(assignGroup).getByRole('button', { name: 'A' }));

    expect(mock.emit).toHaveBeenCalledWith('TEAM_ASSIGN', {
      playerId: 'p1',
      teamId: 'A',
      role: 'defuser',
    });
  });
});

describe('Lobby — facilitator opt-in play (Story 9.5)', () => {
  it('the facilitator sees team chips on their OWN row and self-assign emits TEAM_ASSIGN{playerId: self}', async () => {
    const user = userEvent.setup();
    seedFacilitatorLobby();
    render(<Lobby />);

    // The host's own row now carries an assign group (opt-in affordance).
    const ownGroup = screen.getByRole('group', { name: 'Assign Faci to a team' });
    await user.click(within(ownGroup).getByRole('button', { name: 'A' }));

    // A still-'facilitator' role sanitises to an assignable default ('defuser').
    expect(mock.emit).toHaveBeenCalledWith('TEAM_ASSIGN', {
      playerId: 'fac',
      teamId: 'A',
      role: 'defuser',
    });
  });

  it('renders a Host chip on the facilitator row and hides Remove on the host\'s own row', () => {
    seedFacilitatorLobby();
    render(<Lobby />);
    expect(screen.getByText(HOST_TAG)).toBeInTheDocument();
    // Remove is available for a normal player but never for the host themselves.
    expect(screen.getByLabelText('Remove Maya')).toBeInTheDocument();
    expect(screen.queryByLabelText('Remove Faci')).toBeNull();
  });

  it('a non-facilitator viewer sees no assign controls (authority is the flag)', () => {
    // p1 is the viewer; the flag holder is still 'fac'.
    seedFacilitatorLobby();
    useGameStore.setState({ myPlayerId: 'p1' });
    render(<Lobby />);
    expect(screen.queryByRole('group', { name: 'Assign Maya to a team' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Assign Faci to a team' })).toBeNull();
  });

  it('a TEAMED facilitator (role=defuser, flag-keyed) still shows the Host chip and keeps assign controls', () => {
    const session = makeSession({
      players: {
        fac: makePlayer({ playerId: 'fac', displayName: 'Faci', role: 'defuser', teamId: 'A' }),
        p1: makePlayer({ playerId: 'p1', displayName: 'Maya', role: 'expert', teamId: 'A' }),
      },
      teams: { A: makeTeam('A', ['fac', 'p1']) },
    });
    useGameStore.setState({ session, myPlayerId: 'fac' });
    render(<Lobby />);
    expect(screen.getByText(HOST_TAG)).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Assign Faci to a team' })).toBeInTheDocument();
  });
});

describe('Lobby — min-team-size gate (Story 8.9 follow-up)', () => {
  it('a 1-player team disables Open Preparation and shows the min-size hint', () => {
    const session = makeSession({
      players: {
        fac: makePlayer({ playerId: 'fac', displayName: 'Faci', role: 'facilitator' }),
        p1: makePlayer({ playerId: 'p1', displayName: 'Maya', role: 'defuser', teamId: 'A' }),
      },
      teams: { A: makeTeam('A', ['p1']) },
    });
    useGameStore.setState({ session, myPlayerId: 'fac' });
    render(<Lobby />);

    expect(screen.getByText(PREP_TEAM_TOO_SMALL)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: OPEN_PREPARATION })).toBeDisabled();
  });

  it('a 2-player team enables Open Preparation (a single-team session is allowed)', () => {
    const session = makeSession({
      players: {
        fac: makePlayer({ playerId: 'fac', displayName: 'Faci', role: 'facilitator' }),
        p1: makePlayer({ playerId: 'p1', displayName: 'Maya', role: 'defuser', teamId: 'A', isReady: true }),
        p2: makePlayer({ playerId: 'p2', displayName: 'Mara', role: 'expert', teamId: 'A', isReady: true }),
      },
      teams: { A: makeTeam('A', ['p1', 'p2']) },
    });
    useGameStore.setState({ session, myPlayerId: 'fac' });
    render(<Lobby />);

    expect(screen.queryByText(PREP_TEAM_TOO_SMALL)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: OPEN_PREPARATION })).toBeEnabled();
  });
});

describe('Lobby — ready gate and Defuser seat', () => {
  function seedTeam(maraReady: boolean) {
    const session = makeSession({
      players: {
        fac: makePlayer({ playerId: 'fac', displayName: 'Faci', role: 'facilitator' }),
        p1: makePlayer({ playerId: 'p1', displayName: 'Maya', role: 'defuser', teamId: 'A', isReady: true }),
        p2: makePlayer({ playerId: 'p2', displayName: 'Mara', role: 'expert', teamId: 'A', isReady: maraReady }),
        p3: makePlayer({ playerId: 'p3', displayName: 'Devon', role: 'defuser' }),
      },
      teams: { A: makeTeam('A', ['p1', 'p2']) },
    });
    useGameStore.setState({ session, myPlayerId: 'fac' });
    render(<Lobby />);
  }

  it('disables Open Preparation and names who is not ready (unassigned players do not count)', () => {
    seedTeam(false);
    expect(screen.getByRole('button', { name: OPEN_PREPARATION })).toBeDisabled();
    expect(screen.getByTestId('prep-hint')).toHaveTextContent(PREP_WAITING_READY(['Mara']));
  });

  it('enables Open Preparation once every seated player is ready', () => {
    seedTeam(true);
    expect(screen.getByRole('button', { name: OPEN_PREPARATION })).toBeEnabled();
    expect(screen.queryByTestId('prep-hint')).not.toBeInTheDocument();
  });

  it('adding a player to a team with a Defuser seats them as Expert', async () => {
    const user = userEvent.setup();
    seedTeam(true);
    const chips = screen.getByRole('group', { name: 'Assign Devon to a team' });
    await user.click(within(chips).getByRole('button', { name: 'A' }));
    expect(mock.emit).toHaveBeenCalledWith('TEAM_ASSIGN', { playerId: 'p3', teamId: 'A', role: 'expert' });
    await user.click(within(chips).getByRole('button', { name: 'B' }));
    expect(mock.emit).toHaveBeenCalledWith('TEAM_ASSIGN', { playerId: 'p3', teamId: 'B', role: 'defuser' });
  });
});

describe('Lobby — ready state (AC 1)', () => {
  it('the self-ready strip shows a Mark ready button with aria-pressed from isReady', () => {
    seedFacilitatorLobby(); // self (fac) starts isReady:false
    render(<Lobby />);
    const strip = screen.getByTestId('self-ready');
    const toggle = within(strip).getByRole('button', { name: 'Mark ready' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
  });

  it('clicking Mark ready emits PLAYER_READY with the toggled value', async () => {
    const user = userEvent.setup();
    seedFacilitatorLobby();
    render(<Lobby />);
    await user.click(screen.getByRole('button', { name: 'Mark ready' }));
    expect(mock.emit).toHaveBeenCalledWith('PLAYER_READY', { isReady: true });
  });

  it('a ready viewer gets a pressed Undo ready button that emits false next', async () => {
    const user = userEvent.setup();
    const session = makeSession({
      players: {
        fac: makePlayer({ playerId: 'fac', displayName: 'Faci', role: 'facilitator', isReady: true }),
        p1: makePlayer({ playerId: 'p1', displayName: 'Maya', role: 'defuser' }),
      },
    });
    useGameStore.setState({ session, myPlayerId: 'fac' });
    render(<Lobby />);
    const toggle = screen.getByRole('button', { name: 'Undo ready' });
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await user.click(toggle);
    expect(mock.emit).toHaveBeenCalledWith('PLAYER_READY', { isReady: false });
  });

  it('every row shows its ready status from the snapshot, never as a control', () => {
    const session = makeSession({
      players: {
        fac: makePlayer({ playerId: 'fac', displayName: 'Faci', role: 'facilitator' }),
        p1: makePlayer({ playerId: 'p1', displayName: 'Maya', role: 'defuser', isReady: true }),
        p2: makePlayer({ playerId: 'p2', displayName: 'Devon', role: 'expert', isReady: false }),
      },
    });
    useGameStore.setState({ session, myPlayerId: 'fac' });
    render(<Lobby />);

    expect(screen.getByTestId('ready-p1')).toHaveTextContent('Ready');
    expect(screen.getByTestId('ready-p1')).not.toHaveTextContent('Not ready');
    expect(screen.getByTestId('ready-p2')).toHaveTextContent('Not ready');
    // The viewer's own row carries a status pill too; the toggle is only in the strip.
    expect(screen.getByTestId('ready-fac')).toHaveTextContent('Not ready');
    const facRow = screen.getByText('Faci').closest('li')!;
    expect(within(facRow).queryByRole('button', { name: /ready/i })).not.toBeInTheDocument();
  });
});

describe('Lobby — speaker dots (AC 2)', () => {
  it("lights the active speaker's dot and leaves others quiet; name shown beside it", () => {
    seedFacilitatorLobby();
    useVoiceStore.setState({ status: 'connected', activeSpeakers: ['p1'] });
    render(<Lobby />);

    expect(screen.getByLabelText('Maya speaking')).toBeInTheDocument();
    expect(screen.getByLabelText('Faci quiet')).toBeInTheDocument();
    // Name is present alongside the dot (colorblind floor — never icon-only).
    expect(screen.getByText('Maya')).toBeInTheDocument();
  });

  it('shows all dots quiet when the viewer has not joined the mic check', () => {
    seedFacilitatorLobby();
    useVoiceStore.setState({ status: 'idle', activeSpeakers: [] });
    render(<Lobby />);
    expect(screen.getByLabelText('Maya quiet')).toBeInTheDocument();
    expect(screen.getByLabelText('Faci quiet')).toBeInTheDocument();
  });
});

describe('Lobby — empty state (AC 3)', () => {
  it('a single-player session shows "Waiting for your team." and no roster row', () => {
    const session = makeSession({
      players: { fac: makePlayer({ playerId: 'fac', displayName: 'Faci', role: 'facilitator' }) },
    });
    useGameStore.setState({ session, myPlayerId: 'fac' });
    render(<Lobby />);

    expect(screen.getByText('Waiting for your team.')).toBeInTheDocument();
    expect(screen.queryByTestId('roster')).not.toBeInTheDocument();
    // Alone, the invite (code + link) is shown big in place of the roster.
    expect(screen.getByTestId('empty-join-code')).toHaveTextContent(session.joinCode);
  });

  it('a two-player session renders the roster and not the empty-state message', () => {
    seedFacilitatorLobby();
    render(<Lobby />);
    expect(screen.getByTestId('roster')).toBeInTheDocument();
    expect(screen.queryByText('Waiting for your team.')).not.toBeInTheDocument();
  });
});

describe('Lobby — mic-check affordance', () => {
  it('renders "Join mic check" when voice is idle and clicking it drives connectVoice', async () => {
    const user = userEvent.setup();
    seedFacilitatorLobby();
    useVoiceStore.setState({ status: 'idle', activeSpeakers: [] });
    render(<Lobby />);

    await user.click(screen.getByRole('button', { name: 'Join mic check' }));
    expect(connectVoice).toHaveBeenCalledTimes(1);
  });

  it('mirrors voiceStore status into the connect microcopy', () => {
    seedFacilitatorLobby();

    useVoiceStore.setState({ status: 'connecting' });
    const { rerender } = render(<Lobby />);
    expect(screen.getByText('Joining mic check…')).toBeInTheDocument();

    useVoiceStore.setState({ status: 'connected' });
    rerender(<Lobby />);
    expect(screen.getByText('Mic check connected.')).toBeInTheDocument();

    useVoiceStore.setState({ status: 'unavailable' });
    rerender(<Lobby />);
    expect(screen.getByText('Voice unavailable — game continues without it')).toBeInTheDocument();
  });
});

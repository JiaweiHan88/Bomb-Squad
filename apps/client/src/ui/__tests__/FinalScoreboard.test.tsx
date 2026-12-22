import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockSocket, type MockSocket } from '../../test/mockSocket.js';
import { makePlayer, makeSession, makeTeam } from '../../test/fixtures.js';
import { useGameStore } from '../../store/gameStore.js';

vi.mock('../../net/socket.js', () => ({ getSocket: vi.fn(), createSocket: vi.fn() }));
import { getSocket } from '../../net/socket.js';
import FinalScoreboard from '../FinalScoreboard.js';
import {
  FINAL_WINNER,
  FINAL_DRAW,
  FINAL_COMPLETE,
  NEW_GAME,
  NEW_GAME_WAITING,
  FINAL_ENDED_EARLY,
  ROUND_ABORTED_LABEL,
} from '../copy.js';

let mock: MockSocket;

/** An ended session. A finished faster than B; B detonated its 2nd round. */
function seedEnded(overrides?: { tie?: boolean; singleTeam?: boolean }) {
  const teams = overrides?.singleTeam
    ? {
        A: makeTeam('A', ['p1', 'p1b'], {
          currentDefuserIndex: 2,
          cumulativeTimeMs: 80_000,
          roundTimesMs: [40_000, 40_000],
          roundOutcomes: ['defused', 'defused'],
        }),
      }
    : {
        A: makeTeam('A', ['p1', 'p1b'], {
          currentDefuserIndex: 2,
          cumulativeTimeMs: overrides?.tie ? 120_000 : 80_000,
          roundTimesMs: overrides?.tie ? [60_000, 60_000] : [40_000, 40_000],
          roundOutcomes: ['defused', 'defused'],
        }),
        B: makeTeam('B', ['p2', 'p2b'], {
          currentDefuserIndex: 2,
          cumulativeTimeMs: 120_000,
          roundTimesMs: [60_000, 60_000],
          roundOutcomes: ['defused', 'exploded'],
        }),
      };
  const session = makeSession({
    status: 'ended',
    roundNumber: 4,
    players: {
      fac: makePlayer({ playerId: 'fac', displayName: 'Faci', role: 'facilitator' }),
      p1: makePlayer({ playerId: 'p1', displayName: 'Maya', role: 'defuser', teamId: 'A' }),
    },
    teams,
  });
  useGameStore.setState({ session, myPlayerId: 'fac', scoreboard: null });
}

beforeEach(() => {
  mock = createMockSocket();
  vi.mocked(getSocket).mockReturnValue(mock.socket);
  useGameStore.setState({ session: null, myPlayerId: null, scoreboard: null });
});

describe('FinalScoreboard (Story 8.10)', () => {
  it('headlines the winner (lowest cumulative time) in the display font', () => {
    seedEnded();
    render(<FinalScoreboard />);
    expect(screen.getByTestId('final-headline')).toHaveTextContent(FINAL_WINNER('Team A'));
    expect(screen.getByTestId('final-winner-A')).toBeInTheDocument();
    expect(screen.queryByTestId('final-winner-B')).not.toBeInTheDocument();
  });

  it('renders the round-by-round breakdown with defused ✓ / detonated ✗ icons', () => {
    seedEnded();
    render(<FinalScoreboard />);
    const teamB = screen.getByTestId('final-team-B');
    // B: round 1 defused (✓), round 2 detonated (✗).
    expect(within(screen.getByTestId('final-round-B-0')).getByText('✓')).toBeInTheDocument();
    expect(within(screen.getByTestId('final-round-B-1')).getByText('✗')).toBeInTheDocument();
    expect(within(teamB).getByText('2:00')).toBeInTheDocument(); // cumulative 120s
  });

  it('a tie declares a draw (no winner badge)', () => {
    seedEnded({ tie: true });
    render(<FinalScoreboard />);
    expect(screen.getByTestId('final-headline')).toHaveTextContent(FINAL_DRAW);
    expect(screen.queryByTestId('final-winner-A')).not.toBeInTheDocument();
    expect(screen.queryByTestId('final-winner-B')).not.toBeInTheDocument();
  });

  it('a single-team session reads "session complete", not a win', () => {
    seedEnded({ singleTeam: true });
    render(<FinalScoreboard />);
    expect(screen.getByTestId('final-headline')).toHaveTextContent(FINAL_COMPLETE);
    expect(screen.queryByTestId('final-winner-A')).not.toBeInTheDocument();
  });
});

describe('FinalScoreboard — new game', () => {
  it('the facilitator restarts with a two-step confirm', async () => {
    seedEnded();
    render(<FinalScoreboard />);
    await userEvent.click(screen.getByRole('button', { name: NEW_GAME }));
    expect(mock.emit).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: /confirm/i }));
    expect(mock.emit).toHaveBeenCalledWith('SESSION_RESTART');
  });

  it('a player sees a waiting line instead of the button', () => {
    seedEnded();
    useGameStore.setState({ myPlayerId: 'p1' });
    render(<FinalScoreboard />);
    expect(screen.queryByRole('button', { name: NEW_GAME })).not.toBeInTheDocument();
    expect(screen.getByText(NEW_GAME_WAITING)).toBeInTheDocument();
  });

  it('surfaces a server refusal as an alert', () => {
    seedEnded();
    render(<FinalScoreboard />);
    act(() => {
      mock.fire('ERROR', { code: 'SESSION_RESTART_FAILED', message: 'Could not start a new game. Try again.', recoverable: true });
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Could not start a new game');
  });

  it('an early end says so and names the rounds both teams played; aborted rounds show ⊘', () => {
    const session = makeSession({
      status: 'ended',
      endedEarly: true,
      roundNumber: 3,
      players: { fac: makePlayer({ playerId: 'fac', displayName: 'Faci', role: 'facilitator' }) },
      teams: {
        A: makeTeam('A', ['p1', 'p1b'], {
          currentDefuserIndex: 2,
          cumulativeTimeMs: 340_000,
          roundTimesMs: [40_000, 300_000],
          roundOutcomes: ['defused', 'aborted'],
        }),
        B: makeTeam('B', ['p2', 'p2b'], {
          currentDefuserIndex: 1,
          cumulativeTimeMs: 60_000,
          roundTimesMs: [60_000],
          roundOutcomes: ['defused'],
        }),
      },
    });
    useGameStore.setState({ session, myPlayerId: 'fac', scoreboard: null });
    render(<FinalScoreboard />);
    expect(screen.getByTestId('final-ended-early')).toHaveTextContent(FINAL_ENDED_EARLY(1));
    // Ranked on round 1 only: A (40s) beats B (60s) despite the bigger total.
    expect(screen.getByTestId('final-headline')).toHaveTextContent(FINAL_WINNER('Team A'));
    expect(within(screen.getByTestId('final-round-A-1')).getByLabelText(ROUND_ABORTED_LABEL)).toHaveTextContent('⊘');
  });

  it('a normal end shows no early-end note', () => {
    seedEnded();
    render(<FinalScoreboard />);
    expect(screen.queryByTestId('final-ended-early')).not.toBeInTheDocument();
  });
});

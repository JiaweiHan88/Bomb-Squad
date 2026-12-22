import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { makePlayer, makeSession } from '../../test/fixtures.js';
import { useGameStore } from '../../store/gameStore.js';
import SessionCodeChip from '../SessionCodeChip.js';

const players = { fac: makePlayer({ playerId: 'fac', displayName: 'Faci', role: 'facilitator' }) };

beforeEach(() => {
  useGameStore.setState({ session: null, myPlayerId: null });
});

describe('SessionCodeChip', () => {
  it('renders nothing without a session', () => {
    const { container } = render(<SessionCodeChip />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows the join code and a copy-link button in the lobby, for any viewer', () => {
    const session = makeSession({ players });
    useGameStore.setState({ session, myPlayerId: 'someone-else' });
    render(<SessionCodeChip />);
    expect(screen.getByTestId('join-code')).toHaveTextContent(session.joinCode);
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeInTheDocument();
  });

  it('hides once the session leaves the lobby (players can only join there)', () => {
    useGameStore.setState({ session: makeSession({ players, status: 'preparation' }), myPlayerId: 'fac' });
    const { container } = render(<SessionCodeChip />);
    expect(container).toBeEmptyDOMElement();
  });
});

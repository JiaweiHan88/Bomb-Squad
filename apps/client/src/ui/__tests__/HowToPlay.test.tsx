import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getIntroPage, type SessionState } from '@bomb-squad/shared';
import { useGameStore } from '../../store/gameStore.js';
import { useUiStore } from '../../store/uiStore.js';
import { createMockSocket } from '../../test/mockSocket.js';

vi.mock('../../net/socket.js', () => ({ getSocket: vi.fn(), createSocket: vi.fn() }));
import { getSocket } from '../../net/socket.js';
import HowToPlayButton from '../HowToPlay.js';
import Landing from '../Landing.js';

const en = getIntroPage('en');

beforeEach(() => {
  vi.mocked(getSocket).mockReturnValue(createMockSocket().socket);
  useUiStore.setState({ manualLocale: 'en' });
  useGameStore.setState({ session: null, removalNotice: null });
});

afterEach(() => {
  document.documentElement.style.overflow = '';
  document.body.style.overflow = '';
});

describe('How to play', () => {
  it('opens a labelled dialog with focus inside, and closes on the Close button with focus back on the trigger', async () => {
    const user = userEvent.setup();
    render(<HowToPlayButton />);
    const trigger = screen.getByRole('button', { name: 'How to play' });
    expect(trigger).toHaveAttribute('aria-haspopup', 'dialog');

    await user.click(trigger);
    const dialog = screen.getByRole('dialog', { name: en.chapterTitle });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(within(dialog).getByRole('heading', { name: 'The bomb' })).toBeInTheDocument();
    // The page behind is locked while the sheet is open.
    expect(document.documentElement.style.overflow).toBe('hidden');

    await user.click(within(dialog).getByRole('button', { name: /Close/ }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(document.documentElement.style.overflow).toBe('');
  });

  it('closes on Escape', async () => {
    const user = userEvent.setup();
    render(<HowToPlayButton />);
    await user.click(screen.getByRole('button', { name: 'How to play' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'How to play' })).toHaveFocus();
  });

  it('keeps Tab inside the dialog', async () => {
    const user = userEvent.setup();
    render(<HowToPlayButton />);
    await user.click(screen.getByRole('button', { name: 'How to play' }));
    const dialog = screen.getByRole('dialog');
    for (let i = 0; i < 8; i++) {
      await user.tab();
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
    await user.tab({ shift: true });
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it('switches language through the stored manual language', async () => {
    const user = userEvent.setup();
    render(<HowToPlayButton />);
    await user.click(screen.getByRole('button', { name: 'How to play' }));
    const group = screen.getByRole('group', { name: 'Introduction language' });
    await user.click(within(group).getByRole('button', { name: '中文' }));
    expect(useUiStore.getState().manualLocale).toBe('zh');
    expect(screen.getByRole('dialog', { name: getIntroPage('zh').chapterTitle })).toBeInTheDocument();
  });

  it('closes when the session changes phase under it', async () => {
    const user = userEvent.setup();
    useGameStore.setState({ session: { status: 'lobby' } as SessionState });
    render(<HowToPlayButton />);
    await user.click(screen.getByRole('button', { name: 'How to play' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    act(() => useGameStore.setState({ session: { status: 'preparation' } as SessionState }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens from Landing without disturbing what was typed', async () => {
    const user = userEvent.setup();
    render(<Landing />);
    await user.type(screen.getByLabelText('Your name'), 'Maya');
    await user.click(screen.getByRole('button', { name: 'How to play' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.getByLabelText('Your name')).toHaveValue('Maya');
  });
});

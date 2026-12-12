import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { WritingConflictModal } from './WritingConflictModal';

const conflict = {
  local: {
    date: '2026-12-12',
    text: '家で書いた。',
    secondsWritten: 300,
    updatedAt: 2,
  },
  remote: {
    date: '2026-12-12',
    text: '電車で書いた。',
    secondsWritten: 900,
    updatedAt: 1,
  },
};

describe('WritingConflictModal', () => {
  it('shows both versions of the day’s writing', () => {
    render(<WritingConflictModal conflict={conflict} onChoose={vi.fn()} />);

    expect(
      screen.getByRole('dialog', { name: '12月12日（土）' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'この端末' })).toHaveTextContent(
      '家で書いた。',
    );
    expect(screen.getByRole('region', { name: 'クラウド' })).toHaveTextContent(
      '電車で書いた。',
    );
  });

  describe('keeping the cloud’s version', () => {
    it('chooses the cloud', async () => {
      const onChoose = vi.fn();
      render(<WritingConflictModal conflict={conflict} onChoose={onChoose} />);

      await userEvent.click(
        within(screen.getByRole('region', { name: 'クラウド' })).getByRole(
          'button',
          { name: 'Keep' },
        ),
      );

      expect(onChoose).toHaveBeenCalledWith('remote');
    });
  });
});

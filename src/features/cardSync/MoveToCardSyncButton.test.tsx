import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MoveToCardSyncButton } from './MoveToCardSyncButton';
import type { MoveToCardSyncState } from './useMoveToCardSync';

const moveToCardSync = vi.fn(async () => {});
let mockMoveState: MoveToCardSyncState = { status: 'unavailable' };
vi.mock('./CardSyncContext', () => ({
  useCardSync: () => ({ moveState: mockMoveState, moveToCardSync }),
}));

describe('MoveToCardSyncButton', () => {
  beforeEach(() => {
    moveToCardSync.mockClear();
  });

  describe('on the first device to move', () => {
    beforeEach(() => {
      mockMoveState = {
        status: 'copy-needed',
        deviceCounts: { cards: 1664, schedules: 3410, orphanSchedules: 5 },
      };
    });

    it('asks before copying, showing how many cards it will copy', async () => {
      const user = userEvent.setup();
      render(<MoveToCardSyncButton />);

      await user.click(
        screen.getByRole('button', { name: '新しい同期に移行' }),
      );

      expect(
        screen.getByText('カード1664枚をクラウドにコピー？'),
      ).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'コピー' }));
      expect(moveToCardSync).toHaveBeenCalledTimes(1);
    });

    it('leaves everything as it is when cancelled', async () => {
      const user = userEvent.setup();
      render(<MoveToCardSyncButton />);
      await user.click(
        screen.getByRole('button', { name: '新しい同期に移行' }),
      );
      const cancel = screen.getByRole('button', { name: 'キャンセル' });

      await user.click(cancel);

      expect(cancel).not.toBeInTheDocument();
      expect(moveToCardSync).not.toHaveBeenCalled();
    });
  });

  describe('on a device moving after another one copied', () => {
    it('asks before replacing its cards with the cloud copy', async () => {
      mockMoveState = { status: 'replace-needed', cloudCardCount: 1664 };
      const user = userEvent.setup();
      render(<MoveToCardSyncButton />);

      await user.click(
        screen.getByRole('button', { name: '新しい同期に移行' }),
      );

      expect(
        screen.getByText('クラウドの1664枚で置き換え？'),
      ).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: '置き換え' }));
      expect(moveToCardSync).toHaveBeenCalledTimes(1);
    });
  });

  describe('while moving', () => {
    it('is disabled', () => {
      mockMoveState = { status: 'moving' };
      render(<MoveToCardSyncButton />);

      expect(
        screen.getByRole('button', { name: '新しい同期に移行' }),
      ).toBeDisabled();
    });
  });

  describe('once moved', () => {
    it('goes away', () => {
      mockMoveState = {
        status: 'copy-needed',
        deviceCounts: { cards: 1, schedules: 1, orphanSchedules: 0 },
      };
      const { rerender } = render(<MoveToCardSyncButton />);
      const button = screen.getByRole('button', { name: '新しい同期に移行' });

      mockMoveState = { status: 'moved' };
      rerender(<MoveToCardSyncButton />);

      expect(button).not.toBeInTheDocument();
    });
  });
});

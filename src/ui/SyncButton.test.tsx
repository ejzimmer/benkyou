import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../lib/db/schema';
import { SyncButton } from './SyncButton';

let mockAuth: { user: { uid: string } | null; offlineOnly: boolean };
vi.mock('../lib/auth/AuthContext', () => ({
  useAuth: () => mockAuth,
}));

const syncCardsNow = vi.fn(async () => {});
let mockMoveStatus = 'moved';
vi.mock('../features/cardSync/CardSyncContext', () => ({
  useCardSync: () => ({
    moveState: { status: mockMoveStatus },
    syncCardsNow,
  }),
}));

describe('SyncButton', () => {
  beforeEach(async () => {
    mockAuth = { user: { uid: 'u1' }, offlineOnly: false };
    mockMoveStatus = 'moved';
    syncCardsNow.mockClear();
    await db.queuedChanges.clear();
  });

  describe('when signed in on a device using card sync', () => {
    it('syncs on click', async () => {
      const user = userEvent.setup();
      render(<SyncButton />);

      await user.click(screen.getByRole('button', { name: '同期' }));

      expect(syncCardsNow).toHaveBeenCalledTimes(1);
    });

    it('says how many changes are waiting to be sent', async () => {
      await db.queuedChanges.put({
        key: 'cards/card-1',
        collection: 'cards',
        docId: 'card-1',
        deleted: false,
        queuedAt: 1,
        version: 'v1',
      });

      render(<SyncButton />);

      const button = screen.getByRole('button', { name: '同期' });
      await waitFor(() =>
        expect(button).toHaveAttribute('title', '未送信 1件'),
      );
    });

    it('says so when the sync fails', async () => {
      syncCardsNow.mockRejectedValueOnce(new Error('offline'));
      const user = userEvent.setup();
      render(<SyncButton />);

      await user.click(screen.getByRole('button', { name: '同期' }));

      expect(
        await screen.findByText('同期に失敗しました。'),
      ).toBeInTheDocument();
    });

    it('says when everything is sent', () => {
      render(<SyncButton />);

      expect(screen.getByRole('button', { name: '同期' })).toHaveAttribute(
        'title',
        '同期済み',
      );
    });
  });

  describe('when it has nothing to sync', () => {
    it.each([
      ['signed out', () => (mockAuth = { user: null, offlineOnly: false })],
      ['offline-only', () => (mockAuth = { user: null, offlineOnly: true })],
      ['not yet moved to card sync', () => (mockMoveStatus = 'copy-needed')],
    ])('renders nothing when %s', (_situation, arrange) => {
      arrange();

      const { container } = render(<SyncButton />);

      expect(container).toBeEmptyDOMElement();
    });
  });
});

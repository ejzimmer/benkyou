import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SyncButton } from './SyncButton';
import type { SyncProgress } from '../lib/sync/syncTypes';

const syncNow = vi.fn();

let mockAuth: { user: { uid: string } | null; offlineOnly: boolean } = {
  user: { uid: 'u1' },
  offlineOnly: false,
};
vi.mock('../lib/auth/AuthContext', () => ({
  useAuth: () => mockAuth,
}));

let mockSync = {
  syncing: false,
  syncProgress: null as SyncProgress | null,
  conflictActive: false,
  lastSyncedAt: null as number | null,
};
vi.mock('../lib/sync/SyncContext', () => ({
  useSync: () => ({
    syncNow: (...args: unknown[]) => syncNow(...args),
    ...mockSync,
  }),
}));

const syncCardsNow = vi.fn();
let mockMoveStatus = 'unavailable';
vi.mock('../features/cardSync/CardSyncContext', () => ({
  useCardSync: () => ({
    moveState: { status: mockMoveStatus },
    syncCardsNow: (...args: unknown[]) => syncCardsNow(...args),
  }),
}));

describe('SyncButton', () => {
  beforeEach(async () => {
    syncNow.mockReset();
    syncCardsNow.mockReset();
    mockMoveStatus = 'unavailable';
    const { db } = await import('../lib/db/schema');
    await db.queuedChanges.clear();
    mockAuth = { user: { uid: 'u1' }, offlineOnly: false };
    mockSync = {
      syncing: false,
      syncProgress: null,
      conflictActive: false,
      lastSyncedAt: null,
    };
  });

  describe('when signed in', () => {
    it('shows an enabled 同期 button', () => {
      render(<SyncButton />);
      const button = screen.getByRole('button', { name: /^同期$/ });
      expect(button).toBeInTheDocument();
      expect(button).not.toBeDisabled();
    });

    it('calls syncNow on click', async () => {
      const user = userEvent.setup();
      render(<SyncButton />);

      await user.click(screen.getByRole('button', { name: /^同期$/ }));

      expect(syncNow).toHaveBeenCalledTimes(1);
    });

    it('shows the sync error', async () => {
      syncNow.mockRejectedValue(new Error('network down'));
      const user = userEvent.setup();
      render(<SyncButton />);

      await user.click(screen.getByRole('button', { name: /^同期$/ }));

      expect(await screen.findByText('network down')).toBeInTheDocument();
    });
  });

  describe('while syncing', () => {
    it('is disabled and labelled as syncing', () => {
      mockSync = { ...mockSync, syncing: true };
      render(<SyncButton />);
      const button = screen.getByRole('button', { name: /同期中/ });
      expect(button).toBeDisabled();
    });

    it('shows which kind of data it is on', () => {
      mockSync = {
        ...mockSync,
        syncing: true,
        syncProgress: { stage: 'images', fraction: 0.5 },
      };
      render(<SyncButton />);

      expect(
        screen.getByRole('progressbar', { name: '画像' }),
      ).toBeInTheDocument();
    });
  });

  describe('when a conflict is active', () => {
    it('is disabled and labelled to resolve it', () => {
      mockSync = { ...mockSync, conflictActive: true };
      render(<SyncButton />);
      const button = screen.getByRole('button', { name: /競合を解決/ });
      expect(button).toBeDisabled();
    });
  });

  describe("when it can't sync", () => {
    it('renders nothing when offline-only', () => {
      mockAuth = { user: { uid: 'u1' }, offlineOnly: true };
      const { container } = render(<SyncButton />);
      expect(container).toBeEmptyDOMElement();
    });

    it('renders nothing when signed out', () => {
      mockAuth = { user: null, offlineOnly: false };
      const { container } = render(<SyncButton />);
      expect(container).toBeEmptyDOMElement();
    });
  });

  describe('once this device has moved to the new card sync', () => {
    beforeEach(() => {
      mockMoveStatus = 'moved';
    });

    it('runs the new sync on click', async () => {
      const user = userEvent.setup();
      render(<SyncButton />);

      await user.click(screen.getByRole('button', { name: '同期' }));

      expect(syncCardsNow).toHaveBeenCalledTimes(1);
      expect(syncNow).not.toHaveBeenCalled();
    });

    it('says how many changes are waiting to be sent', async () => {
      const { db } = await import('../lib/db/schema');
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

    it('says when everything is sent', async () => {
      render(<SyncButton />);

      expect(screen.getByRole('button', { name: '同期' })).toHaveAttribute(
        'title',
        '同期済み',
      );
    });
  });
});

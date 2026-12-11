import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useMoveToCardSync } from './useMoveToCardSync';

let cloudCardCount = 0;
vi.mock('../../lib/firebase', () => ({ getFirestoreDb: () => ({}) }));
vi.mock('../../lib/cardSync/firestoreCardSyncRemote', () => ({
  createFirestoreCardSyncRemote: () => ({
    countDocuments: async () => cloudCardCount,
  }),
}));

describe('useMoveToCardSync', () => {
  beforeEach(() => {
    localStorage.clear();
    cloudCardCount = 0;
  });

  describe('when the cloud has no cards yet', () => {
    it('offers to copy this device', async () => {
      const { result } = renderHook(() => useMoveToCardSync('erin'));

      await waitFor(() =>
        expect(result.current.moveState.status).toBe('copy-needed'),
      );
    });
  });

  describe('when another device has already copied its cards', () => {
    it('offers to replace this device with the cloud copy', async () => {
      cloudCardCount = 1664;
      const { result } = renderHook(() => useMoveToCardSync('erin'));

      await waitFor(() =>
        expect(result.current.moveState).toEqual({
          status: 'replace-needed',
          cloudCardCount: 1664,
        }),
      );
    });
  });

  describe('after moving', () => {
    it('stays moved when the device comes back online', async () => {
      const { result } = renderHook(() => useMoveToCardSync('erin'));
      await waitFor(() =>
        expect(result.current.moveState.status).toBe('copy-needed'),
      );
      await act(() => result.current.moveToCardSync());
      cloudCardCount = 1664;

      act(() => {
        window.dispatchEvent(new Event('online'));
      });

      expect(result.current.moveState.status).toBe('moved');
    });

    it('starts moved after a reload', () => {
      localStorage.setItem('benkyou.movedToCardSync.erin', 'true');

      const { result } = renderHook(() => useMoveToCardSync('erin'));

      expect(result.current.moveState.status).toBe('moved');
    });
  });
});

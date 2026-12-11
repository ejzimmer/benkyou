import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useAuth } from '../../lib/auth/AuthContext';
import { SyncConflictModal } from '../../lib/sync/SyncConflictModal';
import { ConfirmModal } from '../../ui/ConfirmModal';
import { useCardSyncPrompts } from './useCardSyncPrompts';
import {
  useMoveToCardSync,
  type MoveToCardSyncState,
} from './useMoveToCardSync';
import { useRunCardSync } from './useRunCardSync';

type CardSyncState = {
  moveState: MoveToCardSyncState;
  moveToCardSync: () => Promise<void>;
  /** Does nothing in a tab that isn't the one syncing. */
  syncCardsNow: () => Promise<void>;
  conflictResolutionVersion: number;
};

const CardSyncContext = createContext<CardSyncState | null>(null);

export function CardSyncProvider({ children }: { children: ReactNode }) {
  const { user, offlineOnly } = useAuth();
  const uid = offlineOnly ? null : (user?.uid ?? null);
  const { moveState, moveToCardSync } = useMoveToCardSync(uid);
  const prompts = useCardSyncPrompts();
  const runningSyncRef = useRunCardSync(
    moveState.status === 'moved' ? uid : null,
    prompts.handlers,
  );

  const state = useMemo<CardSyncState>(
    () => ({
      moveState,
      moveToCardSync,
      syncCardsNow: async () => runningSyncRef.current?.syncNow(),
      conflictResolutionVersion: prompts.conflictResolutionVersion,
    }),
    [
      moveState,
      moveToCardSync,
      runningSyncRef,
      prompts.conflictResolutionVersion,
    ],
  );

  return (
    <CardSyncContext.Provider value={state}>
      {children}
      {prompts.conflict && (
        <SyncConflictModal
          conflict={prompts.conflict}
          onChoose={prompts.chooseConflictVersion}
        />
      )}
      {prompts.pendingDeletionCount !== null && (
        <ConfirmModal
          message={`ほかの端末で消された${prompts.pendingDeletionCount}枚を削除？`}
          onConfirm={() => prompts.answerDeletions(true)}
          onCancel={() => prompts.answerDeletions(false)}
        />
      )}
    </CardSyncContext.Provider>
  );
}

export function useCardSync(): CardSyncState {
  const state = useContext(CardSyncContext);
  if (!state) throw new Error('useCardSync needs a CardSyncProvider');
  return state;
}

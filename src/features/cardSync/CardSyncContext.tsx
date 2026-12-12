import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useAuth } from '../../lib/auth/AuthContext';
import { CardConflictModal } from './CardConflictModal';
import { ConfirmModal } from '../../ui/ConfirmModal';
import { useCardSyncPrompts } from './useCardSyncPrompts';
import { useRunCardSync } from './useRunCardSync';

type CardSyncState = {
  /** Does nothing in a tab that isn't the one syncing. */
  syncCardsNow: () => Promise<void>;
  conflictResolutionVersion: number;
};

const CardSyncContext = createContext<CardSyncState | null>(null);

export function CardSyncProvider({ children }: { children: ReactNode }) {
  const { user, offlineOnly } = useAuth();
  const uid = offlineOnly ? null : (user?.uid ?? null);
  const prompts = useCardSyncPrompts();
  const runningSyncRef = useRunCardSync(uid, prompts.handlers);

  const state = useMemo<CardSyncState>(
    () => ({
      syncCardsNow: async () => runningSyncRef.current?.syncNow(),
      conflictResolutionVersion: prompts.conflictResolutionVersion,
    }),
    [runningSyncRef, prompts.conflictResolutionVersion],
  );

  return (
    <CardSyncContext.Provider value={state}>
      {children}
      {prompts.conflict && (
        <CardConflictModal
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

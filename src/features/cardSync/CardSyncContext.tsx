import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useAuth } from '../../lib/auth/AuthContext';
import { listImagesToDownload } from '../../lib/cardSync/transferCardImages';
import { db } from '../../lib/db/schema';
import { CardConflictModal } from './CardConflictModal';
import { ConfirmModal } from '../../ui/ConfirmModal';
import { useCardSyncPrompts } from './useCardSyncPrompts';
import { useRunCardSync } from './useRunCardSync';
import { WritingConflictModal } from './WritingConflictModal';

type CardSyncState = {
  /** Does nothing in a tab that isn't the one syncing. */
  syncCardsNow: () => Promise<void>;
  /** Syncs and downloads every card image, failing if any is left behind.
   *  Does nothing when not signed in, since all cards are then on this
   *  device already. */
  prepareCardsForFlight: () => Promise<void>;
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
      prepareCardsForFlight: async () => {
        if (!uid) return;
        const sync = runningSyncRef.current;
        if (!sync) throw new Error('Cards are syncing in another tab');
        await sync.syncNow();
        // A download already under way when this starts may have listed its
        // images before the sync found new ones, so a second pass picks those up.
        await sync.downloadImagesNow();
        await sync.downloadImagesNow();
        const leftBehind = await listImagesToDownload(db);
        if (leftBehind.length > 0) {
          throw new Error(`${leftBehind.length} card images didn't download`);
        }
      },
    }),
    [runningSyncRef, uid],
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
      {prompts.writingConflict && (
        <WritingConflictModal
          conflict={prompts.writingConflict}
          onChoose={prompts.chooseWritingVersion}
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

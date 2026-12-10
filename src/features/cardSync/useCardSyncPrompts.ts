import { useCallback, useMemo, useRef, useState } from 'react';
import type { Card } from '../../domain/types';
import type { CardSyncHandlers } from '../../lib/cardSync/cardSyncTypes';
import { buildCardDiffRows, summarizeCard } from '../../lib/sync/syncCompare';
import type {
  CardSyncConflict,
  SyncConflictChoice,
} from '../../lib/sync/syncTypes';

type PendingDeletions = {
  count: number;
  resolve: (confirmed: boolean) => void;
};

function buildCardConflict(local: Card, remote: Card): CardSyncConflict {
  return {
    key: `card:${local.id}`,
    entityType: 'card',
    entityId: local.id,
    localUpdatedAt: local.updatedAt,
    remoteUpdatedAt: remote.updatedAt,
    localSummary: summarizeCard(local),
    remoteSummary: summarizeCard(remote),
    contextLabel: summarizeCard(local),
    diffRows: buildCardDiffRows(local, remote, () => undefined),
    local,
    remote,
  };
}

export function useCardSyncPrompts() {
  const [conflict, setConflict] = useState<CardSyncConflict | null>(null);
  const [pendingDeletions, setPendingDeletions] =
    useState<PendingDeletions | null>(null);
  const [conflictResolutionVersion, setConflictResolutionVersion] = useState(0);
  const resolveConflictRef = useRef<
    ((choice: SyncConflictChoice) => void) | null
  >(null);
  const choiceForRemainingRef = useRef<SyncConflictChoice | null>(null);
  const conflictsAnsweredRef = useRef(0);

  const handlers = useMemo<CardSyncHandlers>(
    () => ({
      chooseCardVersion(local, remote) {
        conflictsAnsweredRef.current++;
        const presetChoice = choiceForRemainingRef.current;
        if (presetChoice) return Promise.resolve(presetChoice);
        return new Promise((resolve) => {
          resolveConflictRef.current = resolve;
          setConflict(buildCardConflict(local, remote));
        });
      },
      confirmDeletions(cards) {
        return new Promise((resolve) =>
          setPendingDeletions({ count: cards.length, resolve }),
        );
      },
      onSyncFinished() {
        choiceForRemainingRef.current = null;
        if (conflictsAnsweredRef.current === 0) return;
        conflictsAnsweredRef.current = 0;
        setConflictResolutionVersion((version) => version + 1);
      },
    }),
    [],
  );

  const chooseConflictVersion = useCallback(
    (choice: SyncConflictChoice, applyToAllRemaining: boolean) => {
      if (applyToAllRemaining) choiceForRemainingRef.current = choice;
      setConflict(null);
      resolveConflictRef.current?.(choice);
      resolveConflictRef.current = null;
    },
    [],
  );

  const answerDeletions = useCallback(
    (confirmed: boolean) => {
      pendingDeletions?.resolve(confirmed);
      setPendingDeletions(null);
    },
    [pendingDeletions],
  );

  return {
    handlers,
    conflict,
    chooseConflictVersion,
    pendingDeletionCount: pendingDeletions?.count ?? null,
    answerDeletions,
    conflictResolutionVersion,
  };
}

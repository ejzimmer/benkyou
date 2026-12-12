import { useCallback, useMemo, useRef, useState } from 'react';
import type { Card } from '../../domain/types';
import { getJapaneseWordForCard } from '../../domain/duplicates';
import { buildCardDiffRows } from '../../lib/cardSync/cardDiffRows';
import type {
  CardConflictChoice,
  CardSyncHandlers,
} from '../../lib/cardSync/cardSyncTypes';
import { db } from '../../lib/db/schema';
import type { CardConflict } from './CardConflictModal';

type PendingDeletions = {
  count: number;
  resolve: (confirmed: boolean) => void;
};

async function buildCardConflict(
  local: Card,
  remote: Card,
): Promise<CardConflict> {
  const dismissedIds = [
    ...new Set([
      ...(local.notDuplicateOf ?? []),
      ...(remote.notDuplicateOf ?? []),
    ]),
  ];
  const dismissedCards = await db.cards.bulkGet(dismissedIds).catch(() => []);
  const wordsById = new Map(
    dismissedCards.flatMap((card) =>
      card ? [[card.id, getJapaneseWordForCard(card)]] : [],
    ),
  );
  return {
    local,
    remote,
    diffRows: buildCardDiffRows(local, remote, (cardId) =>
      wordsById.get(cardId),
    ),
  };
}

export function useCardSyncPrompts() {
  const [conflict, setConflict] = useState<CardConflict | null>(null);
  const [pendingDeletions, setPendingDeletions] =
    useState<PendingDeletions | null>(null);
  const [conflictResolutionVersion, setConflictResolutionVersion] = useState(0);
  const resolveConflictRef = useRef<
    ((choice: CardConflictChoice) => void) | null
  >(null);
  const choiceForRemainingRef = useRef<CardConflictChoice | null>(null);
  const conflictsAnsweredRef = useRef(0);

  const handlers = useMemo<CardSyncHandlers>(
    () => ({
      chooseCardVersion(local, remote) {
        conflictsAnsweredRef.current++;
        const presetChoice = choiceForRemainingRef.current;
        if (presetChoice) return Promise.resolve(presetChoice);
        return buildCardConflict(local, remote).then(
          (cardConflict) =>
            new Promise((resolve) => {
              resolveConflictRef.current = resolve;
              setConflict(cardConflict);
            }),
        );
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
    (choice: CardConflictChoice, applyToAllRemaining: boolean) => {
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

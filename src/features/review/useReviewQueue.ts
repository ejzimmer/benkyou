import { useCallback, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { getDueQueue, type DueItem } from '../../services/review';
import { db } from '../../lib/db/schema';
import { getReviewModesForCard, type Card } from '../../domain/types';
import {
  resumeReviewSessionTimerIfPresent,
  startReviewSessionTimer,
} from './reviewSessionTimer';
import { buildDueItemKey } from './dueQueueOrder';
import { useWrongKeys } from './useWrongKeys';

type StoredCards = { cardIds: string[]; cards: (Card | undefined)[] };

/**
 * The queue as the cards stand now: an item whose card was edited shows the
 * edit, and one whose card was deleted, or no longer has the item's mode,
 * drops out. A card the stored read hasn't covered yet stays as queued.
 */
function applyStoredCards(
  queue: DueItem[],
  stored: StoredCards | undefined,
): DueItem[] {
  if (!stored) return queue;
  const storedById = new Map(
    stored.cardIds.map((cardId, index) => [cardId, stored.cards[index]]),
  );
  return queue.flatMap((item) => {
    if (!storedById.has(item.card.id)) return [item];
    const card = storedById.get(item.card.id);
    if (!card || !getReviewModesForCard(card).includes(item.modeId)) return [];
    return card.updatedAt === item.card.updatedAt
      ? [item]
      : [{ ...item, card }];
  });
}

/** The cards still to review this session, and the redo pile of ones
 *  answered wrong at least once. */
export function useReviewQueue(scopeKey: string) {
  const [queuedItems, setSessionQueue] = useState<DueItem[]>([]);
  const { wrongKeys, updateWrongKeys } = useWrongKeys();
  /**
   * Set once a load finds at least one due item this mount. Tells "the queue
   * emptied because the user finished" (show ReviewSessionComplete) apart
   * from "nothing was due to begin with"; both look like an empty queue.
   */
  const [hadDueItems, setHadDueItems] = useState(false);
  const timerStartedRef = useRef(false);

  const cardIds = useMemo(
    () => [...new Set(queuedItems.map((item) => item.card.id))],
    [queuedItems],
  );
  const storedCards = useLiveQuery(
    async () => ({ cardIds, cards: await db.cards.bulkGet(cardIds) }),
    [cardIds],
  );
  const sessionQueue = useMemo(
    () => applyStoredCards(queuedItems, storedCards),
    [queuedItems, storedCards],
  );

  const loadQueue = useCallback(async () => {
    const queue = await getDueQueue();
    if (queue.length > 0) {
      setHadDueItems(true);
      if (!timerStartedRef.current) {
        timerStartedRef.current = true;
        // Picks an in-progress session's timer back up across a refresh.
        // Only a new session (nothing stored, because the last one was
        // exited or completed) starts fresh.
        if (!resumeReviewSessionTimerIfPresent(scopeKey)) {
          startReviewSessionTimer(scopeKey);
        }
      }
    }
    setSessionQueue(queue);
  }, [scopeKey]);

  const wrongCount = useMemo(
    () =>
      sessionQueue.filter((item) => wrongKeys.has(buildDueItemKey(item)))
        .length,
    [sessionQueue, wrongKeys],
  );

  return {
    sessionQueue,
    setSessionQueue,
    wrongKeys,
    updateWrongKeys,
    wrongCount,
    hadDueItems,
    loadQueue,
  };
}

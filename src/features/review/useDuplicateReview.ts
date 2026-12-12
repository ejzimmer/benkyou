import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { Card } from '../../domain/types';
import type { DueItem } from '../../services/review';
import { applyDuplicateVerdicts } from '../../services/cards';
import { db } from '../../lib/db/schema';
import type { DuplicateChanges } from '../cards/DuplicateCardsModal';
import { useDuplicateCards } from '../cards/useDuplicateCards';

type DuplicateReviewCallbacks = {
  /** The duplicate list opened over the prompt. */
  onOpen: () => void;
  /** The duplicate list just closed. */
  onClose: () => void;
  /** `mergedCard` absorbed the cards in `removedCardIds`, which are gone. */
  onMerge: (mergedCard: Card, removedCardIds: Set<string>) => void;
};

/**
 * The duplicate-cards badge and modal for the card under review. Surfaced in
 * the session rather than only on the edit page, because a duplicate is
 * easiest to recognise while actually reviewing the card.
 */
export function useDuplicateReview(
  current: DueItem | undefined,
  callbacks: DuplicateReviewCallbacks,
) {
  const { matches, dismissed } = useDuplicateCards(current?.card);
  const [openForCardId, setOpenForCardId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const cardId = current?.card.id;
  const isOpen =
    cardId !== undefined &&
    openForCardId === cardId &&
    (matches.length > 0 || dismissed.length > 0);
  if (openForCardId !== null && !isOpen) setOpenForCardId(null);

  // After the modal has unmounted, so its focus trap has already handed
  // focus back to the badge that opened it.
  const notifyClosed = useEffectEvent(() => callbacks.onClose());
  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (wasOpenRef.current && !isOpen) notifyClosed();
    wasOpenRef.current = isOpen;
  }, [isOpen]);

  function open() {
    if (!cardId) return;
    setError(null);
    setOpenForCardId(cardId);
    callbacks.onOpen();
  }

  function close() {
    setOpenForCardId(null);
  }

  async function saveDuplicates(changes: DuplicateChanges) {
    if (!current) return;
    setError(null);
    setSaving(true);
    try {
      // The stored row, not the queue's copy: the queue snapshots its cards
      // when the session starts, so merging into that copy would write back
      // anything changed since (an edit, a sync, a dismissal) as it was.
      const target = (await db.cards.get(current.card.id)) ?? current.card;
      const merged = await applyDuplicateVerdicts(target, changes);
      if (changes.merge.length > 0) {
        callbacks.onMerge(
          merged,
          new Set(changes.merge.map((card) => card.id)),
        );
      }
      close();
    } catch (x) {
      setError(x instanceof Error ? x.message : '保存に失敗しました。');
    } finally {
      setSaving(false);
    }
  }

  return {
    matches,
    dismissed,
    isOpen,
    open,
    close,
    saving,
    error,
    saveDuplicates,
  };
}

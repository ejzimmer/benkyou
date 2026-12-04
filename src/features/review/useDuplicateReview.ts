import { useEffect, useRef, useState } from 'react';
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
  const [isOpen, setIsOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const callbacksRef = useRef(callbacks);
  callbacksRef.current = callbacks;
  const cardId = current?.card.id;

  // Close the modal when moving on to the next card, and when the last
  // remaining duplicate has just been dismissed: leaving it open on an empty
  // list would strand the user on a panel with nothing in it.
  useEffect(() => {
    setIsOpen(false);
    setError(null);
  }, [cardId]);

  useEffect(() => {
    if (matches.length === 0 && dismissed.length === 0) setIsOpen(false);
  }, [matches.length, dismissed.length]);

  const wasOpenRef = useRef(false);
  useEffect(() => {
    const justClosed = wasOpenRef.current && !isOpen;
    wasOpenRef.current = isOpen;
    if (isOpen) {
      // A failure from an earlier visit to this card's list is stale now.
      setError(null);
      callbacksRef.current.onOpen();
    } else if (justClosed) {
      callbacksRef.current.onClose();
    }
  }, [isOpen, current]);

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
        callbacksRef.current.onMerge(
          merged,
          new Set(changes.merge.map((card) => card.id)),
        );
      }
      setIsOpen(false);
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
    open: () => setIsOpen(true),
    close: () => setIsOpen(false),
    saving,
    error,
    saveDuplicates,
  };
}

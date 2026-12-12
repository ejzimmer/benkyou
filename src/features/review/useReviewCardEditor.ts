import { useEffect, useEffectEvent, useRef, useState } from 'react';

type EditedCard = { cardId: string; afterLeech: boolean };

type ReviewCardEditorCallbacks = {
  onOpen: () => void;
  /** Runs once the editor has unmounted, so its focus trap has already
   *  handed focus back to whatever opened it. */
  onClose: (afterLeech: boolean) => void;
};

/** Which card, if any, is open in the editor over the review. */
export function useReviewCardEditor(callbacks: ReviewCardEditorCallbacks) {
  const [editedCard, setEditedCard] = useState<EditedCard | null>(null);

  const notifyClosed = useEffectEvent((afterLeech: boolean) =>
    callbacks.onClose(afterLeech),
  );
  const openCardRef = useRef<EditedCard | null>(null);
  useEffect(() => {
    const closedCard = openCardRef.current;
    openCardRef.current = editedCard;
    if (closedCard && !editedCard) notifyClosed(closedCard.afterLeech);
  }, [editedCard]);

  function open(cardId: string, afterLeech = false) {
    setEditedCard({ cardId, afterLeech });
    callbacks.onOpen();
  }

  return {
    editedCardId: editedCard?.cardId ?? null,
    open,
    close: () => setEditedCard(null),
  };
}

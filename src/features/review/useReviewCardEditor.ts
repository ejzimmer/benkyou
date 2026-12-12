import { useEffect, useEffectEvent, useRef, useState } from 'react';

type EditedCard = { cardId: string; afterLeech: boolean };
type ClosedEditor = { afterLeech: boolean; saved: boolean };

type ReviewCardEditorCallbacks = {
  onOpen: () => void;
  /** Runs once the editor has unmounted, so its focus trap has already
   *  handed focus back to whatever opened it. */
  onClose: (closed: ClosedEditor) => void;
};

/** Which card, if any, is open in the editor over the review. */
export function useReviewCardEditor(callbacks: ReviewCardEditorCallbacks) {
  const [editedCard, setEditedCard] = useState<EditedCard | null>(null);
  const savedRef = useRef(false);

  const notifyClosed = useEffectEvent((closed: ClosedEditor) =>
    callbacks.onClose(closed),
  );
  const openCardRef = useRef<EditedCard | null>(null);
  useEffect(() => {
    const closedCard = openCardRef.current;
    openCardRef.current = editedCard;
    if (closedCard && !editedCard) {
      notifyClosed({
        afterLeech: closedCard.afterLeech,
        saved: savedRef.current,
      });
    }
  }, [editedCard]);

  function open(cardId: string, afterLeech = false) {
    savedRef.current = false;
    setEditedCard({ cardId, afterLeech });
    callbacks.onOpen();
  }

  return {
    editedCardId: editedCard?.cardId ?? null,
    open,
    close: () => setEditedCard(null),
    /** Closes the editor once the card is saved or deleted. */
    finish: () => {
      savedRef.current = true;
      setEditedCard(null);
    },
  };
}

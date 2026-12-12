import { useId } from 'react';
import { createPortal } from 'react-dom';
import { useModalPanelRef } from '../../ui/useModalPanelRef';
import { CloseIcon } from '../../ui/CloseIcon';
import { CardEditor } from '../cards/CardEditor';
import './ReviewCardEditModal.css';

type Props = {
  cardId: string;
  onClose: () => void;
  /** Called once the card is saved or deleted. */
  onDone: () => void;
};

/** The card editor over the review, so editing doesn't leave the session.
 *  Rendered into the body so the review screen's own styles (its blue
 *  primary buttons) don't reach the form. */
export function ReviewCardEditModal({ cardId, onClose, onDone }: Props) {
  const panelRef = useModalPanelRef<HTMLDivElement>();
  const headingId = useId();
  return createPortal(
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
    >
      <div ref={panelRef} className="modal-panel panel review-card-edit-panel">
        <header className="review-card-edit-header">
          <h2 id={headingId}>カード編集</h2>
          <button
            type="button"
            className="review-header-icon-btn"
            aria-label="閉じる"
            title="閉じる"
            onClick={onClose}
          >
            <CloseIcon className="review-header-icon" />
          </button>
        </header>
        <CardEditor cardId={cardId} onDone={onDone} />
      </div>
    </div>,
    document.body,
  );
}

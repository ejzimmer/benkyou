import { useModalPanelRef } from './useModalPanelRef';
import './ConfirmModal.css';

type Props = {
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
};

export function ConfirmModal({
  message,
  confirmLabel = '削除',
  onConfirm,
  onCancel,
}: Props) {
  const panelRef = useModalPanelRef<HTMLDivElement>();
  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      onClick={onCancel}
    >
      <div
        ref={panelRef}
        className="modal-panel confirm-modal-panel panel"
        onClick={(e) => e.stopPropagation()}
      >
        <p>{message}</p>
        <div className="toolbar">
          <button type="button" className="btn secondary" onClick={onCancel}>
            キャンセル
          </button>
          <button
            type="button"
            className="btn primary pink"
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { createPortal } from 'react-dom';
import { ConfirmModal } from '../../ui/ConfirmModal';
import { useCardSync } from './CardSyncContext';
import type { MoveToCardSyncState } from './useMoveToCardSync';

function describeMove(moveState: MoveToCardSyncState) {
  if (moveState.status === 'copy-needed') {
    return {
      message: `カード${moveState.deviceCounts.cards}枚をクラウドにコピー？`,
      confirmLabel: 'コピー',
    };
  }
  if (moveState.status === 'replace-needed') {
    return {
      message: `クラウドの${moveState.cloudCardCount}枚で置き換え？`,
      confirmLabel: '置き換え',
    };
  }
  return null;
}

export function MoveToCardSyncButton() {
  const { moveState, moveToCardSync } = useCardSync();
  const [confirming, setConfirming] = useState(false);
  const move = describeMove(moveState);
  if (!move && moveState.status !== 'moving') return null;

  return (
    <>
      <button
        type="button"
        className="btn secondary"
        disabled={moveState.status === 'moving'}
        onClick={() => setConfirming(true)}
      >
        新しい同期に移行
      </button>
      {confirming &&
        move &&
        createPortal(
          <ConfirmModal
            message={move.message}
            confirmLabel={move.confirmLabel}
            onConfirm={() => {
              setConfirming(false);
              moveToCardSync().catch(console.error);
            }}
            onCancel={() => setConfirming(false)}
          />,
          document.body,
        )}
    </>
  );
}

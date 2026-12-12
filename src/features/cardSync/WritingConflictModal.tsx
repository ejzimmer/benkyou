import type { WritingConflictChoice } from '../../lib/cardSync/cardSyncTypes';
import type { WritingEntryRow } from '../../lib/db/schema';
import { useModalPanelRef } from '../../ui/useModalPanelRef';
import { formatWritingDate } from '../writing/formatWritingDate';
import { WritingConflictVersion } from './WritingConflictVersion';
import './WritingConflictModal.css';

export type WritingConflict = {
  local: WritingEntryRow;
  remote: WritingEntryRow;
};

type WritingConflictModalProps = {
  conflict: WritingConflict;
  onChoose: (choice: WritingConflictChoice) => void;
};

export function WritingConflictModal({
  conflict,
  onChoose,
}: WritingConflictModalProps) {
  const panelRef = useModalPanelRef<HTMLDivElement>();
  const date = Temporal.PlainDate.from(conflict.local.date);

  return (
    <div
      className="sync-conflict-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="writing-conflict-title"
    >
      <div ref={panelRef} className="sync-conflict-panel panel">
        <h2 id="writing-conflict-title">{formatWritingDate(date)}</h2>
        <div className="writing-conflict-versions">
          <WritingConflictVersion
            heading="この端末"
            entry={conflict.local}
            onKeep={() => onChoose('local')}
          />
          <WritingConflictVersion
            heading="クラウド"
            entry={conflict.remote}
            onKeep={() => onChoose('remote')}
          />
        </div>
      </div>
    </div>
  );
}

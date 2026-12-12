import type { Card } from '../../domain/types';
import type { CardConflictChoice } from '../../lib/cardSync/cardSyncTypes';
import { summarizeCard, type DiffRow } from '../../lib/cardSync/cardDiffRows';
import { formatDateTimeJa } from '../../lib/formatDate';
import { SrsStageDiagram } from '../../ui/SrsStageDiagram';
import { useModalPanelRef } from '../../ui/useModalPanelRef';
import './CardConflictModal.css';

export type CardConflict = {
  local: Card;
  remote: Card;
  diffRows: DiffRow[];
};

type Props = {
  conflict: CardConflict;
  onChoose: (choice: CardConflictChoice, applyToAllRemaining: boolean) => void;
};

type DiffValueProps = {
  kind: DiffRow['kind'];
  value: DiffRow['local'];
};

function DiffValue({ kind, value }: DiffValueProps) {
  switch (kind) {
    case 'date':
      return <>{formatDateTimeJa(value as number | undefined)}</>;
    case 'stage':
      return <SrsStageDiagram state={value as number} />;
    case 'decimal':
      return <>{(value as number).toFixed(2)}</>;
    default:
      return <>{value}</>;
  }
}

export function CardConflictModal({ conflict, onChoose }: Props) {
  const { local, remote } = conflict;
  const rows: DiffRow[] = [
    {
      label: '最終更新日時',
      kind: 'date',
      local: local.updatedAt,
      remote: remote.updatedAt,
    },
    ...conflict.diffRows,
  ];
  const panelRef = useModalPanelRef<HTMLDivElement>();
  const localIsNewer = local.updatedAt >= remote.updatedAt;

  return (
    <div className="sync-conflict-backdrop" role="dialog" aria-modal="true">
      <div ref={panelRef} className="sync-conflict-panel panel">
        <h2>カードの競合</h2>
        <p className="small">
          <strong>{summarizeCard(local)}</strong>
        </p>
        <div className="sync-conflict-table-scroll">
          <table className="sync-conflict-table">
            <thead>
              <tr>
                <th scope="col"></th>
                <th scope="col">この端末</th>
                <th scope="col">クラウド</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const nowrap = row.kind !== 'text';
                return (
                  <tr key={row.label}>
                    <th scope="row">{row.label}</th>
                    <td className={nowrap ? 'sync-conflict-nowrap' : undefined}>
                      <DiffValue kind={row.kind} value={row.local} />
                    </td>
                    <td className={nowrap ? 'sync-conflict-nowrap' : undefined}>
                      <DiffValue kind={row.kind} value={row.remote} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="sync-conflict-actions">
          <div className="stack">
            <button
              type="button"
              className={localIsNewer ? 'btn primary blue' : 'btn secondary'}
              onClick={() => onChoose('local', false)}
            >
              デバイス優先
            </button>
            <button
              type="button"
              className="btn secondary white"
              onClick={() => onChoose('local', true)}
            >
              すべてデバイス優先
            </button>
          </div>
          <div className="stack">
            <button
              type="button"
              className={localIsNewer ? 'btn secondary' : 'btn primary blue'}
              onClick={() => onChoose('remote', false)}
            >
              クラウド優先
            </button>
            <button
              type="button"
              className="btn secondary white"
              onClick={() => onChoose('remote', true)}
            >
              すべてクラウド優先
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

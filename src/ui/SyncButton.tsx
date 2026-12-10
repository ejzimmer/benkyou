import { useState } from 'react';
import { useAuth } from '../lib/auth/AuthContext';
import { useSync } from '../lib/sync/SyncContext';
import { useCardSync } from '../features/cardSync/CardSyncContext';
import { CardSyncButton } from './CardSyncButton';
import { useSessionEditedCardIds } from '../lib/sync/sessionEdits';
import { formatDateTimeJa } from '../lib/formatDate';
import { RefreshIcon } from './RefreshIcon';
import { SyncProgressIndicator } from './SyncProgressIndicator';

/**
 * Full two-way sync button, rendered inline in every page's header next to
 * the user menu; the only manual sync trigger in the app. Pulls remote changes, resolves conflicts, and pushes local ones.
 * Turns green whenever this session has created/edited cards still pending
 * push, reverting to white once they're synced. While a sync runs, shows
 * which kind of data it's on underneath.
 */
export function SyncButton() {
  const { user, offlineOnly } = useAuth();
  const { syncNow, syncing, syncProgress, conflictActive, lastSyncedAt } =
    useSync();
  const editedCardIds = useSessionEditedCardIds();
  const [error, setError] = useState<string | null>(null);
  const { moveState } = useCardSync();

  if (offlineOnly || !user) return null;
  if (moveState.status === 'moved') return <CardSyncButton />;

  const hasEdits = editedCardIds.length > 0;

  async function onClick() {
    setError(null);
    try {
      await syncNow();
    } catch (e) {
      setError(e instanceof Error ? e.message : '同期に失敗しました。');
    }
  }

  const label = conflictActive ? '競合を解決…' : syncing ? '同期中…' : '同期';

  return (
    <span className="sync-inline">
      <button
        type="button"
        className={
          hasEdits
            ? 'btn secondary green sync-btn'
            : 'btn secondary white sync-btn'
        }
        onClick={() => void onClick()}
        disabled={syncing || conflictActive}
        aria-label={label}
        title={
          lastSyncedAt
            ? `最終同期: ${formatDateTimeJa(lastSyncedAt)}`
            : undefined
        }
      >
        {syncing ? (
          <span className="import-spinner" aria-hidden="true" />
        ) : (
          <RefreshIcon className="sync-icon" />
        )}
      </button>
      {syncProgress && <SyncProgressIndicator progress={syncProgress} />}
      {error && <span className="error small">{error}</span>}
    </span>
  );
}

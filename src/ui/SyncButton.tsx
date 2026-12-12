import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { useCardSync } from '../features/cardSync/CardSyncContext';
import { useAuth } from '../lib/auth/AuthContext';
import { db } from '../lib/db/schema';
import { RefreshIcon } from './RefreshIcon';

function useIsOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const updateOnline = () => setOnline(navigator.onLine);
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
    return () => {
      window.removeEventListener('online', updateOnline);
      window.removeEventListener('offline', updateOnline);
    };
  }, []);
  return online;
}

async function countWaitingChanges(): Promise<number> {
  const [changes, images] = await Promise.all([
    db.queuedChanges.count(),
    db.queuedImageUploads.count(),
  ]);
  return changes + images;
}

export function SyncButton() {
  const { user, offlineOnly } = useAuth();
  const { moveState, syncCardsNow } = useCardSync();
  const online = useIsOnline();
  const waitingCount = useLiveQuery(countWaitingChanges, []) ?? 0;
  const [syncing, setSyncing] = useState(false);
  const [failed, setFailed] = useState(false);

  async function syncWhenPressed() {
    setSyncing(true);
    setFailed(false);
    try {
      await syncCardsNow();
    } catch {
      setFailed(true);
    } finally {
      setSyncing(false);
    }
  }

  if (offlineOnly || !user || moveState.status !== 'moved') return null;

  const status = !online
    ? 'オフライン'
    : waitingCount > 0
      ? `未送信 ${waitingCount}件`
      : '同期済み';

  return (
    <span className="sync-inline">
      <button
        type="button"
        className={
          waitingCount > 0
            ? 'btn secondary green sync-btn'
            : 'btn secondary white sync-btn'
        }
        onClick={() => void syncWhenPressed()}
        disabled={syncing || !online}
        aria-label={syncing ? '同期中…' : '同期'}
        title={status}
      >
        {syncing ? (
          <span className="import-spinner" aria-hidden="true" />
        ) : (
          <RefreshIcon className="sync-icon" />
        )}
      </button>
      {failed && <span className="error small">同期に失敗しました。</span>}
    </span>
  );
}

import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../lib/auth/AuthContext';
import { getImageUrl } from '../services/media';
import { RefreshIcon } from './RefreshIcon';
import './CardImage.css';

export function CardImage({ mediaId }: { mediaId: string }) {
  const { user, offlineOnly } = useAuth();
  const [loaded, setLoaded] = useState<{
    mediaId: string;
    url: string | null;
  } | null>(null);
  const [syncing, setSyncing] = useState(false);
  const objectUrlRef = useRef<string | null>(null);
  const url = loaded?.mediaId === mediaId ? loaded.url : null;
  const missing = loaded?.mediaId === mediaId && loaded.url === null;

  useEffect(() => {
    let alive = true;
    (async () => {
      const u = await getImageUrl(mediaId, offlineOnly ? null : user);
      if (!alive) return;
      objectUrlRef.current = u;
      setLoaded({ mediaId, url: u });
    })();
    return () => {
      alive = false;
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, [mediaId, user, offlineOnly]);

  async function onSyncClick() {
    setSyncing(true);
    try {
      const u = await getImageUrl(mediaId, user);
      if (u) {
        objectUrlRef.current = u;
        setLoaded({ mediaId, url: u });
      }
    } finally {
      setSyncing(false);
    }
  }

  if (missing) {
    return (
      <span className="muted sync-inline">
        画像が見つかりません
        {user && !offlineOnly && (
          <button
            type="button"
            className="btn secondary white sync-btn"
            onClick={() => void onSyncClick()}
            disabled={syncing}
            aria-label="画像を同期"
            title="画像を同期"
          >
            {syncing ? (
              <span className="import-spinner" aria-hidden="true" />
            ) : (
              <RefreshIcon className="sync-icon" />
            )}
          </button>
        )}
      </span>
    );
  }
  if (!url) return <span className="muted">読み込み中…</span>;
  return <img src={url} alt="" className="card-image" />;
}

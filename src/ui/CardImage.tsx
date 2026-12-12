import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useAuth } from '../lib/auth/AuthContext';
import { db } from '../lib/db/schema';
import { downloadImageNow } from '../services/media';
import { RefreshIcon } from './RefreshIcon';
import './CardImage.css';

export function CardImage({ mediaId }: { mediaId: string }) {
  const { user, offlineOnly } = useAuth();
  const signedInUser = offlineOnly ? null : user;
  const image = useLiveQuery(() => db.media.get(mediaId), [mediaId], 'loading');
  const [triedDownloadOf, setTriedDownloadOf] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const imageRef = useRef<HTMLImageElement>(null);
  const blob = image === 'loading' ? undefined : image?.blob;
  const needsDownload = image === undefined && triedDownloadOf !== mediaId;

  useEffect(() => {
    if (!needsDownload || !signedInUser) return;
    let cancelled = false;
    void downloadImageNow(mediaId, signedInUser).finally(() => {
      if (!cancelled) setTriedDownloadOf(mediaId);
    });
    return () => {
      cancelled = true;
    };
  }, [needsDownload, signedInUser, mediaId]);

  useEffect(() => {
    const imageElement = imageRef.current;
    if (!blob || !imageElement) return;
    const url = URL.createObjectURL(blob);
    imageElement.src = url;
    return () => URL.revokeObjectURL(url);
  }, [blob]);

  async function retryDownload() {
    if (!signedInUser) return;
    setRetrying(true);
    try {
      await downloadImageNow(mediaId, signedInUser);
    } finally {
      setRetrying(false);
    }
  }

  if (image === undefined && (!signedInUser || !needsDownload)) {
    return (
      <span className="muted sync-inline">
        画像が見つかりません
        {signedInUser && (
          <button
            type="button"
            className="btn secondary white sync-btn"
            onClick={() => void retryDownload()}
            disabled={retrying}
            aria-label="画像を同期"
            title="画像を同期"
          >
            {retrying ? (
              <span className="import-spinner" aria-hidden="true" />
            ) : (
              <RefreshIcon className="sync-icon" />
            )}
          </button>
        )}
      </span>
    );
  }
  if (!blob) return <span className="muted">読み込み中…</span>;
  return <img ref={imageRef} alt="" className="card-image" />;
}

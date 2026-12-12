import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useAuth } from '../lib/auth/AuthContext';
import { MISSING_IMAGE_RECHECK_MS } from '../lib/cardSync/transferCardImages';
import { db } from '../lib/db/schema';
import { downloadImageNow } from '../services/media';
import { RefreshIcon } from './RefreshIcon';
import './CardImage.css';

async function findImageOnDevice(mediaId: string) {
  const [image, missing] = await Promise.all([
    db.media.get(mediaId),
    db.missingImages.get(mediaId),
  ]);
  const recentlyMissing =
    missing !== undefined &&
    missing.checkedAt >
      Temporal.Now.instant().epochMilliseconds - MISSING_IMAGE_RECHECK_MS;
  return {
    mediaId,
    blob: image && image.blob.size !== 0 ? image.blob : undefined,
    recentlyMissing,
  };
}

export function CardImage({ mediaId }: { mediaId: string }) {
  const { user, offlineOnly } = useAuth();
  const signedInUser = offlineOnly ? null : user;
  const found = useLiveQuery(() => findImageOnDevice(mediaId), [mediaId]);
  const [triedDownloadOf, setTriedDownloadOf] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const imageRef = useRef<HTMLImageElement>(null);
  const current = found?.mediaId === mediaId ? found : undefined;
  const blob = current?.blob;
  const isMissing =
    current !== undefined &&
    !blob &&
    (!signedInUser || current.recentlyMissing || triedDownloadOf === mediaId);
  const needsDownload = current !== undefined && !blob && !isMissing;

  useEffect(() => {
    if (!needsDownload || !signedInUser) return;
    let cancelled = false;
    void downloadImageNow(mediaId, signedInUser).then((result) => {
      if (!cancelled && result !== 'downloaded') setTriedDownloadOf(mediaId);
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
    await downloadImageNow(mediaId, signedInUser);
    setRetrying(false);
  }

  if (isMissing) {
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

import type { BenkyouDB } from '../db/schema';
import { applyRemoteChanges } from './applyRemoteChanges';
import { advanceCursor, readCatchUpStart } from './cardSyncCursors';
import {
  SYNCED_COLLECTIONS,
  type CardImageRemote,
  type CardSyncHandlers,
  type CardSyncRemote,
  type SyncedCollection,
} from './cardSyncTypes';
import { logCardSync } from './logCardSync';
import { subscribeToQueuedChanges } from './queuedChanges';
import { sendQueuedChanges } from './sendQueuedChanges';
import {
  downloadMissingImages,
  uploadQueuedImages,
} from './transferCardImages';

export const SEND_DELAY_MS = 3000;
const FIRST_RETRY_MS = 1000;
const LONGEST_RETRY_MS = 60_000;

export type CardSync = {
  start: () => Promise<void>;
  syncNow: () => Promise<void>;
  downloadImagesNow: () => Promise<void>;
  stop: () => void;
};

type CreateCardSyncOptions = {
  database: BenkyouDB;
  remote: CardSyncRemote;
  images: CardImageRemote;
  handlers: CardSyncHandlers;
};

/** Keeps this device's cards and schedules in step with the cloud. Every sync
 *  first applies what changed in the cloud since the newest change already
 *  seen, then sends what's queued here, so a queued change is always checked
 *  against the cloud before it's sent. Once started, a sync runs a few seconds
 *  after a local change and as soon as the cloud reports a change. */
export function createCardSync({
  database,
  remote,
  images,
  handlers,
}: CreateCardSyncOptions): CardSync {
  let downloading: Promise<void> | undefined;
  let imagesMayBeMissing = true;
  let cancelled = false;
  let running: Promise<void> | undefined;
  let rerunRequested = false;
  let syncTimer: ReturnType<typeof setTimeout> | undefined;
  let syncTimerDueAt = Infinity;
  let retryDelayMs = FIRST_RETRY_MS;
  let stopped = true;
  const cleanups: (() => void)[] = [];

  async function catchUp(collection: SyncedCollection) {
    const since = await readCatchUpStart(database, collection);
    const changes = await remote.fetchChangesSince(collection, since);
    if (changes.length === 0) return;
    const counts = await applyRemoteChanges(database, changes, handlers);
    await advanceCursor(database, collection, changes);
    if (collection === 'cards' && counts.saved > 0) imagesMayBeMissing = true;
    logCardSync(`received ${collection}`, {
      changes: changes.length,
      ...counts,
    });
  }

  /** A card change is only sent once the card's images are uploaded, so
   *  another device never gets a card whose image isn't in the cloud yet. */
  async function catchUpAndSend() {
    for (const collection of SYNCED_COLLECTIONS) await catchUp(collection);
    await uploadQueuedImages(database, images);
    await sendQueuedChanges(database, remote);
  }

  function downloadImagesNow(): Promise<void> {
    imagesMayBeMissing = false;
    downloading ??= downloadMissingImages(database, images, () => cancelled)
      .then(() => {})
      .finally(() => {
        downloading = undefined;
      });
    return downloading;
  }

  function syncNow(): Promise<void> {
    if (running) {
      rerunRequested = true;
      return running;
    }
    running = (async () => {
      try {
        do {
          rerunRequested = false;
          await catchUpAndSend();
        } while (rerunRequested);
      } finally {
        running = undefined;
        handlers.onSyncFinished?.();
      }
    })();
    return running;
  }

  function scheduleSync(delayMs: number) {
    if (stopped) return;
    const dueAt = performance.now() + delayMs;
    if (dueAt >= syncTimerDueAt) return;
    clearTimeout(syncTimer);
    syncTimerDueAt = dueAt;
    syncTimer = setTimeout(() => {
      syncTimerDueAt = Infinity;
      void syncWithRetry();
    }, delayMs);
  }

  async function syncWithRetry() {
    try {
      await syncNow();
      retryDelayMs = FIRST_RETRY_MS;
      if (imagesMayBeMissing) {
        void downloadImagesNow().catch((error) =>
          logCardSync('downloading images failed', { error: String(error) }),
        );
      }
    } catch (error) {
      logCardSync('sync failed, will retry', {
        error: String(error),
        retryInMs: retryDelayMs,
      });
      scheduleSync(retryDelayMs);
      retryDelayMs = Math.min(retryDelayMs * 2, LONGEST_RETRY_MS);
    }
  }

  function listenForChanges(collection: SyncedCollection, retryMs: number) {
    if (stopped) return;
    let stopListening = () => {};
    const cleanup = () => stopListening();
    cleanups.push(cleanup);
    stopListening = remote.watchForChanges(
      collection,
      () => scheduleSync(0),
      (error) => {
        logCardSync('listening failed, will listen again', {
          collection,
          error: String(error),
        });
        cleanups.splice(cleanups.indexOf(cleanup), 1);
        const timer = setTimeout(() => {
          scheduleSync(0);
          listenForChanges(collection, Math.min(retryMs * 2, LONGEST_RETRY_MS));
        }, retryMs);
        cleanups.push(() => clearTimeout(timer));
      },
    );
  }

  async function start() {
    stopped = false;
    cancelled = false;
    imagesMayBeMissing = true;
    cleanups.push(subscribeToQueuedChanges(() => scheduleSync(SEND_DELAY_MS)));
    const onOnline = () => scheduleSync(0);
    window.addEventListener('online', onOnline);
    cleanups.push(() => window.removeEventListener('online', onOnline));
    for (const collection of SYNCED_COLLECTIONS) {
      listenForChanges(collection, FIRST_RETRY_MS);
    }
    await syncWithRetry();
  }

  function stop() {
    stopped = true;
    cancelled = true;
    clearTimeout(syncTimer);
    syncTimerDueAt = Infinity;
    for (const cleanup of cleanups.splice(0)) cleanup();
  }

  return { start, syncNow, downloadImagesNow, stop };
}

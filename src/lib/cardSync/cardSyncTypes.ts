import type { Card } from '../../domain/types';
import type { SchedulingRow, WritingEntryRow } from '../db/schema';

export type SyncedCollection = 'cards' | 'scheduling' | 'writing';

export const SYNCED_COLLECTIONS: readonly SyncedCollection[] = [
  'cards',
  'scheduling',
  'writing',
];

export type SyncedDocument = Card | SchedulingRow | WritingEntryRow;

export function findSyncedDocumentId(document: SyncedDocument): string {
  return 'date' in document ? document.date : document.id;
}

/** A local change waiting to be sent. Only the latest change per document is
 *  kept: the row itself is read from the device when the change is sent. */
export type QueuedChange = {
  key: string;
  collection: SyncedCollection;
  docId: string;
  deleted: boolean;
  queuedAt: number;
  /** New for every queueing, so a change queued again while the previous
   *  one was being sent is never mistaken for the one that was sent. */
  version: string;
};

export type CardSyncCursor = {
  collection: SyncedCollection;
  changedAtMs: number;
};

/** The last version of a document this device sent or received, so a cloud
 *  copy this device already knew about isn't mistaken for a change made
 *  elsewhere. */
export type SyncedVersion = {
  key: string;
  fingerprint: string;
};

export type OutgoingChange =
  | { collection: 'cards'; docId: string; deleted: false; data: Card }
  | {
      collection: 'scheduling';
      docId: string;
      deleted: false;
      data: SchedulingRow;
    }
  | {
      collection: 'writing';
      docId: string;
      deleted: false;
      data: WritingEntryRow;
    }
  | { collection: SyncedCollection; docId: string; deleted: true };

export type IncomingChange = {
  collection: SyncedCollection;
  docId: string;
  deleted: boolean;
  /** Absent on a deletion of a document whose contents never reached the
   *  cloud. */
  data?: SyncedDocument;
  changedAtMs: number;
};

/** The cloud side of card sync. Firestore in the app, in memory in tests. */
export type CardSyncRemote = {
  sendChanges: (changes: OutgoingChange[]) => Promise<void>;
  fetchChangesSince: (
    collection: SyncedCollection,
    sinceMs: number,
  ) => Promise<IncomingChange[]>;
  /** Calls `onChange` whenever a document in the collection changes. */
  watchForChanges: (
    collection: SyncedCollection,
    onChange: () => void,
    onError: (error: unknown) => void,
  ) => () => void;
};

export type CardConflictChoice = 'local' | 'remote';

export type WritingConflictChoice = 'local' | 'remote';

export type CardSyncHandlers = {
  chooseCardVersion: (local: Card, remote: Card) => Promise<CardConflictChoice>;
  chooseWritingVersion: (
    local: WritingEntryRow,
    remote: WritingEntryRow,
  ) => Promise<WritingConflictChoice>;
  /** Asked before a large number of cards is deleted. Refusing keeps them on
   *  this device and restores them in the cloud. */
  confirmDeletions: (cards: Card[]) => Promise<boolean>;
  onSyncFinished?: () => void;
};

export function buildQueuedChangeKey(
  collection: SyncedCollection,
  docId: string,
): string {
  return `${collection}/${docId}`;
}

/** A new image on this device waiting to be uploaded. */
export type QueuedImageUpload = {
  mediaId: string;
  queuedAt: number;
};

/** An image some card uses that the cloud doesn't have. Recorded so it isn't
 *  asked for again on every sync. */
export type MissingImage = {
  mediaId: string;
  checkedAt: number;
};

export type DownloadedImage = { blob: Blob; mimeType: string };

/** Where card images live in the cloud. Firebase Storage in the app, in
 *  memory in tests. */
export type CardImageRemote = {
  uploadImage: (mediaId: string, blob: Blob, mimeType: string) => Promise<void>;
  /** Resolves to null when the cloud has no such image. */
  downloadImage: (mediaId: string) => Promise<DownloadedImage | null>;
};

import type { BenkyouDB } from '../db/schema';
import { normalizeForCompare } from './firestoreData';
import {
  buildQueuedChangeKey,
  findSyncedDocumentId,
  type SyncedCollection,
  type SyncedDocument,
} from './cardSyncTypes';

/** FNV-1a over the document's stable JSON: a short stand-in for its
 *  contents. */
export function fingerprintDocument(document: unknown): string {
  const text = JSON.stringify(normalizeForCompare(document));
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `${text.length}-${hash.toString(36)}`;
}

export async function rememberSyncedVersions(
  database: BenkyouDB,
  collection: SyncedCollection,
  documents: SyncedDocument[],
): Promise<void> {
  await database.syncedVersions.bulkPut(
    documents.map((document) => ({
      key: buildQueuedChangeKey(collection, findSyncedDocumentId(document)),
      fingerprint: fingerprintDocument(document),
    })),
  );
}

export async function isKnownVersion(
  database: BenkyouDB,
  collection: SyncedCollection,
  document: SyncedDocument,
): Promise<boolean> {
  const known = await database.syncedVersions.get(
    buildQueuedChangeKey(collection, findSyncedDocumentId(document)),
  );
  return known?.fingerprint === fingerprintDocument(document);
}

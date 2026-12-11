import { describe, expect, it } from 'vitest';
import type { DocumentSnapshot } from 'firebase-admin/firestore';
import { buildSyncedDocument, readSyncedData } from './syncedDocuments';

function createSnapshot(id: string, document: unknown): DocumentSnapshot {
  return { id, data: () => document } as unknown as DocumentSnapshot;
}

describe('readSyncedData', () => {
  it('returns the data of a document that is not deleted, with its id', () => {
    const snapshot = createSnapshot('card-1', {
      data: { kind: 'vocabulary' },
      deleted: false,
    });

    expect(readSyncedData(snapshot)).toEqual({
      id: 'card-1',
      kind: 'vocabulary',
    });
  });

  it('treats a deleted document as missing', () => {
    const snapshot = createSnapshot('card-1', {
      data: { kind: 'vocabulary' },
      deleted: true,
    });

    expect(readSyncedData(snapshot)).toBeUndefined();
  });
});

describe('buildSyncedDocument', () => {
  it('drops undefined fields and marks the document as not deleted', () => {
    expect(buildSyncedDocument({ due: 1, isLeech: undefined })).toMatchObject({
      data: { due: 1 },
      deleted: false,
    });
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Firestore } from 'firebase/firestore';

const firestoreCalls = vi.hoisted(() => ({
  batchSets: [] as { path: string; data: unknown; options?: unknown }[],
  queries: [] as unknown[][],
  snapshotDocs: [] as { id: string; data: () => unknown }[],
}));

vi.mock('firebase/firestore', () => ({
  collection: (_firestore: unknown, ...path: string[]) => ({
    path: path.join('/'),
  }),
  doc: (collectionRef: { path: string }, id: string) => ({
    path: `${collectionRef.path}/${id}`,
  }),
  writeBatch: () => ({
    set: (ref: { path: string }, data: unknown, options?: unknown) =>
      firestoreCalls.batchSets.push({ path: ref.path, data, options }),
    commit: async () => {},
  }),
  serverTimestamp: () => 'server time',
  Timestamp: {
    fromMillis: (ms: number) => ({ ms }),
  },
  where: (...args: unknown[]) => ['where', ...args],
  orderBy: (...args: unknown[]) => ['orderBy', ...args],
  query: (...args: unknown[]) => {
    firestoreCalls.queries.push(args);
    return args;
  },
  getDocsFromServer: async () => ({ docs: firestoreCalls.snapshotDocs }),
  onSnapshot: () => () => {},
}));

const { createFirestoreCardSyncRemote } =
  await import('./firestoreCardSyncRemote');

const card = {
  id: 'c1',
  deckId: 'd',
  kind: 'vocabulary' as const,
  content: {
    wordJa: '猫',
    reading: undefined,
    definitionsEn: ['cat'],
    images: [],
    exampleSentences: [],
  },
  updatedAt: 1,
};

describe('createFirestoreCardSyncRemote', () => {
  beforeEach(() => {
    firestoreCalls.batchSets.length = 0;
    firestoreCalls.queries.length = 0;
    firestoreCalls.snapshotDocs.length = 0;
  });

  const remote = createFirestoreCardSyncRemote({} as Firestore, 'user1');

  describe('sending a saved card', () => {
    it('writes the whole card, without empty fields, to the new cards collection', async () => {
      await remote.sendChanges([
        { collection: 'cards', docId: 'c1', deleted: false, data: card },
      ]);

      expect(firestoreCalls.batchSets).toEqual([
        {
          path: 'users/user1/cardsV2/c1',
          data: {
            data: {
              ...card,
              content: {
                wordJa: '猫',
                definitionsEn: ['cat'],
                images: [],
                exampleSentences: [],
              },
            },
            deleted: false,
            changedAt: 'server time',
          },
          options: undefined,
        },
      ]);
    });
  });

  describe('sending a deletion', () => {
    it('only marks the document deleted, keeping its contents', async () => {
      await remote.sendChanges([
        { collection: 'scheduling', docId: 's1', deleted: true },
      ]);

      expect(firestoreCalls.batchSets).toEqual([
        {
          path: 'users/user1/schedulesV2/s1',
          data: { deleted: true, changedAt: 'server time' },
          options: { merge: true },
        },
      ]);
    });
  });

  describe('fetching changes', () => {
    it('asks for documents changed after the given time, oldest first', async () => {
      await remote.fetchChangesSince('cards', 5000);

      expect(firestoreCalls.queries[0]).toEqual([
        { path: 'users/user1/cardsV2' },
        ['where', 'changedAt', '>', { ms: 5000 }],
        ['orderBy', 'changedAt'],
      ]);
    });

    it('returns each document as a change', async () => {
      firestoreCalls.snapshotDocs.push({
        id: 'c1',
        data: () => ({
          data: card,
          deleted: false,
          changedAt: { toMillis: () => 7000 },
        }),
      });

      expect(await remote.fetchChangesSince('cards', 0)).toEqual([
        {
          collection: 'cards',
          docId: 'c1',
          deleted: false,
          data: card,
          changedAtMs: 7000,
        },
      ]);
    });
  });
});

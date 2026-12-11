import type {
  CardSyncRemote,
  IncomingChange,
  SyncedCollection,
} from '../lib/cardSync/cardSyncTypes';

type StoredDocument = Omit<IncomingChange, 'collection' | 'docId'>;

type ChangeListener = {
  collection: SyncedCollection;
  onChange: () => void;
};

export type InMemoryCardSyncRemote = CardSyncRemote & {
  documents: Record<SyncedCollection, Map<string, StoredDocument>>;
  /** While offline every call fails, as Firestore's would. */
  setOffline: (offline: boolean) => void;
};

/** A cloud shared by every simulated device in a test. Like a Firestore
 *  batch, every change sent together gets the same server time; server time
 *  moves on a second per batch. */
export function createInMemoryCardSyncRemote(): InMemoryCardSyncRemote {
  const documents: InMemoryCardSyncRemote['documents'] = {
    cards: new Map(),
    scheduling: new Map(),
  };
  const listeners = new Set<ChangeListener>();
  let serverTimeMs = Temporal.Instant.from(
    '2026-12-01T00:00:00Z',
  ).epochMilliseconds;
  let offline = false;

  function failIfOffline() {
    if (offline) throw new Error('offline');
  }

  function toIncomingChange(
    collection: SyncedCollection,
    docId: string,
    stored: StoredDocument,
  ): IncomingChange {
    return { collection, docId, ...structuredClone(stored) };
  }

  return {
    documents,
    setOffline(nextOffline) {
      offline = nextOffline;
    },

    async sendChanges(changes) {
      failIfOffline();
      const written: IncomingChange[] = [];
      serverTimeMs += 1000;
      for (const change of changes) {
        const existing = documents[change.collection].get(change.docId);
        const stored: StoredDocument = change.deleted
          ? { deleted: true, data: existing?.data, changedAtMs: serverTimeMs }
          : {
              deleted: false,
              data: structuredClone(change.data),
              changedAtMs: serverTimeMs,
            };
        documents[change.collection].set(change.docId, stored);
        written.push(toIncomingChange(change.collection, change.docId, stored));
      }
      for (const listener of listeners) {
        if (
          written.some((change) => change.collection === listener.collection)
        ) {
          queueMicrotask(listener.onChange);
        }
      }
    },

    async fetchChangesSince(collection, sinceMs) {
      failIfOffline();
      return [...documents[collection].entries()]
        .filter(([, stored]) => stored.changedAtMs > sinceMs)
        .sort(([, a], [, b]) => a.changedAtMs - b.changedAtMs)
        .map(([docId, stored]) => toIncomingChange(collection, docId, stored));
    },

    watchForChanges(collection, onChange) {
      const listener = { collection, onChange };
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    async countDocuments(collection) {
      failIfOffline();
      return documents[collection].size;
    },
  };
}

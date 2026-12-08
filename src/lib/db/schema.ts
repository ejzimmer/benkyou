import Dexie, { type EntityTable } from 'dexie';
import type { Card, Deck, ReviewModeId } from '../../domain/types';
import type { Card as FsrsCard } from 'ts-fsrs';
import type { Tombstone } from '../sync/syncTypes';
import type {
  CardSyncCursor,
  MissingImage,
  QueuedChange,
  QueuedImageUpload,
  SyncedVersion,
} from '../cardSync/cardSyncTypes';

export type SchedulingRow = {
  id: string;
  cardId: string;
  modeId: ReviewModeId;
  /** Serialized FSRS card (dates as epoch ms in JSON) */
  fsrs: SerializedFsrsCard;
  due: number;
  updatedAt: number;
  /** Set once the user dismisses the leech prompt with "除外" (keep reviewing
   *  as normal). See `lib/srs/leech.ts`. Cleared when the card is next edited
   *  (`ensureSchedulingForCard`), since editing is the user's intervention,
   *  or automatically after enough correct answers in a row (`commitJudgement`).
   *  Every way of clearing it also resets `fsrs.lapses` to 0. */
  isLeech?: boolean;
  /** Consecutive correct answers since this row was flagged as a leech (or
   *  since its last wrong answer). Reaching `LEECH_CLEAR_STREAK` clears the
   *  flag automatically. Meaningless while `isLeech` is unset. */
  leechCorrectStreak?: number;
};

export type SerializedFsrsCard = Omit<FsrsCard, 'due' | 'last_review'> & {
  due: number;
  last_review?: number;
};

export type ReviewEventRow = {
  id: string;
  ts: number;
  cardId: string;
  deckId: string;
  modeId: ReviewModeId;
  /** Prompt shown → “Show answer” (ms); used for FSRS grade heuristic */
  responseMs: number | null;
  outcome: 'correct' | 'incorrect';
  grade: number;
  undone: boolean;
};

export type ReviewUndoRow = {
  id: string;
  ts: number;
  /** Snapshot of scheduling row before judgement (JSON) */
  schedulingSnapshot: string;
  /** Present on rows created after schema fix — undo deletes this event exactly */
  linkedEventId?: string;
  cardId?: string;
  modeId?: ReviewModeId;
};

export type MediaRow = {
  id: string;
  blob: Blob;
  mimeType: string;
  updatedAt: number;
  /** SHA-256 hex digest of `blob`, cached so sync can compare content without
   *  re-hashing (or re-downloading) unchanged media every run. */
  digest?: string;
};

export type SyncOutboxRow = {
  id: string;
  collection: string;
  docId: string;
  payload: string;
  updatedAt: number;
};

/**
 * Raw prompt→reveal timing sample, kept deliberately separate from
 * cards/scheduling/reviewEvents (no cardId/deckId) so the whole table can be
 * bulk-deleted once thresholds are calibrated from it (see
 * lib/srs/time-to-rating.ts) without touching real review data.
 */
export type TimingSampleRow = {
  id: string;
  ts: number;
  modeId: ReviewModeId;
  responseMs: number;
  correct: boolean;
};

export class BenkyouDB extends Dexie {
  decks!: EntityTable<Deck, 'id'>;
  cards!: EntityTable<Card, 'id'>;
  scheduling!: EntityTable<SchedulingRow, 'id'>;
  reviewEvents!: EntityTable<ReviewEventRow, 'id'>;
  reviewUndo!: EntityTable<ReviewUndoRow, 'id'>;
  media!: EntityTable<MediaRow, 'id'>;
  tombstones!: EntityTable<Tombstone, 'id'>;
  syncOutbox!: EntityTable<SyncOutboxRow, 'id'>;
  timingSamples!: EntityTable<TimingSampleRow, 'id'>;
  queuedChanges!: EntityTable<QueuedChange, 'key'>;
  cardSyncCursors!: EntityTable<CardSyncCursor, 'collection'>;
  syncedVersions!: EntityTable<SyncedVersion, 'key'>;
  queuedImageUploads!: EntityTable<QueuedImageUpload, 'mediaId'>;
  missingImages!: EntityTable<MissingImage, 'mediaId'>;

  constructor(name = 'benkyou') {
    super(name);
    this.version(1).stores({
      decks: 'id, name, updatedAt',
      cards: 'id, deckId, kind, updatedAt',
      scheduling: 'id, cardId, modeId, due, updatedAt',
      reviewEvents: 'id, ts, cardId, modeId',
      reviewUndo: 'id, ts',
      media: 'id',
      syncOutbox: 'id, collection, updatedAt',
    });
    this.version(2).stores({
      decks: 'id, name, updatedAt',
      cards: 'id, deckId, kind, updatedAt',
      scheduling: 'id, cardId, modeId, due, updatedAt',
      reviewEvents: 'id, ts, cardId, modeId',
      reviewUndo: 'id, ts, cardId, modeId',
      media: 'id',
      syncOutbox: 'id, collection, updatedAt',
    });
    this.version(3).stores({
      decks: 'id, name, updatedAt',
      cards: 'id, deckId, kind, updatedAt',
      scheduling: 'id, cardId, modeId, due, updatedAt',
      reviewEvents: 'id, ts, cardId, modeId',
      reviewUndo: 'id, ts, cardId, modeId',
      media: 'id, updatedAt',
      tombstones: 'id, entityType, entityId, deletedAt',
      syncOutbox: 'id, collection, updatedAt',
    });
    this.version(3).upgrade((tx) =>
      tx
        .table('media')
        .toCollection()
        .modify((row: MediaRow) => {
          if (row.updatedAt == null)
            row.updatedAt = Temporal.Now.instant().epochMilliseconds;
        }),
    );
    this.version(4).stores({
      decks: 'id, name, updatedAt',
      cards: 'id, deckId, kind, updatedAt',
      scheduling: 'id, cardId, modeId, due, updatedAt',
      reviewEvents: 'id, ts, cardId, modeId',
      reviewUndo: 'id, ts, cardId, modeId',
      media: 'id, updatedAt',
      tombstones: 'id, entityType, entityId, deletedAt',
      syncOutbox: 'id, collection, updatedAt',
      timingSamples: 'id, ts, modeId',
    });
    this.version(5).stores({
      queuedChanges: 'key, queuedAt',
      cardSyncCursors: 'collection',
      syncedVersions: 'key',
    });
    this.version(6).stores({
      queuedImageUploads: 'mediaId, queuedAt',
      missingImages: 'mediaId, checkedAt',
    });
  }
}

export const db = new BenkyouDB();

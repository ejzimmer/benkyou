import Dexie, { type EntityTable } from 'dexie';
import type { Card, ReviewModeId } from '../../domain/types';
import type { WritingCorrection } from '../../domain/writing';
import type { Card as FsrsCard } from 'ts-fsrs';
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
  /** The review event this judgement wrote, which undo deletes. */
  linkedEventId: string;
  cardId?: string;
  modeId?: ReviewModeId;
};

export type MediaRow = {
  id: string;
  blob: Blob;
  mimeType: string;
  updatedAt: number;
};

/**
 * Raw prompt→reveal timing sample, kept deliberately separate from
 * cards/scheduling/reviewEvents (no cardId) so the whole table can be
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

export type WritingEntryRow = {
  /** The local calendar date the writing belongs to, as `YYYY-MM-DD`. */
  date: string;
  text: string;
  secondsWritten: number;
  /** The earlier day whose writing this day's piece was copied from, as
   *  `YYYY-MM-DD`. */
  continuedFrom?: string;
  corrections?: WritingCorrection[];
  updatedAt: number;
};

export class BenkyouDB extends Dexie {
  cards!: EntityTable<Card, 'id'>;
  scheduling!: EntityTable<SchedulingRow, 'id'>;
  reviewEvents!: EntityTable<ReviewEventRow, 'id'>;
  reviewUndo!: EntityTable<ReviewUndoRow, 'id'>;
  media!: EntityTable<MediaRow, 'id'>;
  timingSamples!: EntityTable<TimingSampleRow, 'id'>;
  queuedChanges!: EntityTable<QueuedChange, 'key'>;
  cardSyncCursors!: EntityTable<CardSyncCursor, 'collection'>;
  syncedVersions!: EntityTable<SyncedVersion, 'key'>;
  queuedImageUploads!: EntityTable<QueuedImageUpload, 'mediaId'>;
  missingImages!: EntityTable<MissingImage, 'mediaId'>;
  writingEntries!: EntityTable<WritingEntryRow, 'date'>;

  constructor(name = 'benkyou') {
    super(name);
    this.version(8).stores({
      cards: 'id, kind, updatedAt',
      scheduling: 'id, cardId, modeId, due, updatedAt',
      reviewEvents: 'id, ts, cardId, modeId',
      reviewUndo: 'id, ts, cardId, modeId',
      media: 'id, updatedAt',
      timingSamples: 'id, ts, modeId',
      queuedChanges: 'key, queuedAt',
      cardSyncCursors: 'collection',
      syncedVersions: 'key',
      queuedImageUploads: 'mediaId, queuedAt',
      missingImages: 'mediaId, checkedAt',
      writingEntries: 'date',
    });
  }
}

export const db = new BenkyouDB();

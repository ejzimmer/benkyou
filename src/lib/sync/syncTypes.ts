import type { Card, Deck } from '../../domain/types';
import type { MediaRow, SchedulingRow } from '../db/schema';
import type { DiffRow } from './syncCompare';

export type SyncEntityType = 'deck' | 'card' | 'scheduling' | 'media';

export type SyncConflictChoice = 'local' | 'remote';

export type SyncConflictBase = {
  key: string;
  entityType: SyncEntityType;
  entityId: string;
  localUpdatedAt: number;
  remoteUpdatedAt: number;
  localSummary: string;
  remoteSummary: string;
  /** Human-readable label identifying what the conflicting row belongs to,
   *  e.g. the card a scheduling conflict's review schedule is for. */
  contextLabel?: string;
};

export type DeckSyncConflict = SyncConflictBase & {
  entityType: 'deck';
  local: Deck;
  remote: Deck;
};

export type CardSyncConflict = SyncConflictBase & {
  entityType: 'card';
  local: Card;
  remote: Card;
  /** Per-field breakdown of what differs between the two cards, for the
   *  conflict modal's table — only fields that actually differ. */
  diffRows: DiffRow[];
};

export type SchedulingSyncConflict = SyncConflictBase & {
  entityType: 'scheduling';
  local: SchedulingRow;
  remote: SchedulingRow;
  /** Per-field breakdown of what differs between the two scheduling rows,
   *  for the conflict modal's table — only fields that actually differ. */
  diffRows: DiffRow[];
};

export type MediaSyncConflict = SyncConflictBase & {
  entityType: 'media';
  local: MediaRow;
  remote: MediaRow;
  localPreviewUrl: string;
  remotePreviewUrl: string;
};

export type SyncConflict =
  | DeckSyncConflict
  | CardSyncConflict
  | SchedulingSyncConflict
  | MediaSyncConflict;

export type Tombstone = {
  id: string;
  entityType: SyncEntityType;
  entityId: string;
  deletedAt: number;
  /** Set after Storage object delete succeeded or was already absent. */
  storagePurgedAt?: number;
};

export type RemoteMediaMeta = {
  id: string;
  mimeType: string;
  updatedAt: number;
  /** SHA-256 hex digest of the blob's bytes; absent on entries written before
   *  hash tracking was added — sync backfills it the next time it has to
   *  download that item anyway. */
  digest?: string;
};

export const LAST_SYNCED_AT_KEY = 'benkyou:lastSyncedAt';

/**
 * Separate from `LAST_SYNCED_AT_KEY`: that marker advances on every
 * successful sync pass, including short-circuited ones, so it can't be used
 * to bound "how long has it actually been since the full pipeline last
 * ran" — a device that's foregrounded every few minutes would never let it
 * accumulate. This one only advances when the full pipeline actually runs.
 */
export const LAST_FULL_SYNC_AT_KEY = 'benkyou:lastFullSyncAt';

export const SYNC_STAGES = ['cards', 'images', 'upload'] as const;

export type SyncStage = (typeof SYNC_STAGES)[number];

export type SyncProgress = {
  stage: SyncStage;
  /** 0–1 through the current stage, or null while its size isn't known yet. */
  fraction: number | null;
};

export type SyncProgressListener = (progress: SyncProgress) => void;

export type StepProgressListener = (done: number, total: number) => void;

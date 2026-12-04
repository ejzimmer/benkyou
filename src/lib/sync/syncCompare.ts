import type { Card, Deck } from '../../domain/types';
import type { MediaRow, SchedulingRow } from '../db/schema';
import { compareJsonStably } from './firestoreData';
import type {
  RemoteMediaMeta,
  SyncConflictChoice,
  Tombstone,
} from './syncTypes';

export function buildTombstoneId(
  entityType: Tombstone['entityType'],
  entityId: string,
): string {
  return `${entityType}:${entityId}`;
}

function buildDeckPayload(deck: Deck) {
  return { name: deck.name };
}

function buildCardPayload(card: Card) {
  return {
    deckId: card.deckId,
    kind: card.kind,
    content: card.content,
    // Sorted so two devices that dismissed the same duplicate pairs in a
    // different order don't read as a conflicting edit.
    notDuplicateOf: [...(card.notDuplicateOf ?? [])].sort(),
    meta: card.meta ?? null,
  };
}

function buildSchedulingPayload(row: SchedulingRow) {
  return {
    cardId: row.cardId,
    modeId: row.modeId,
    fsrs: row.fsrs,
    due: row.due,
    // Normalized so a field Firestore dropped as undefined compares equal to
    // its local default, and a leech flag change alone still syncs.
    isLeech: row.isLeech === true,
    leechCorrectStreak: row.isLeech ? (row.leechCorrectStreak ?? 0) : null,
  };
}

export function deckChanged(local: Deck, remote: Deck): boolean {
  return !compareJsonStably(buildDeckPayload(local), buildDeckPayload(remote));
}

export function cardChanged(local: Card, remote: Card): boolean {
  return !compareJsonStably(buildCardPayload(local), buildCardPayload(remote));
}

export function schedulingChanged(
  local: SchedulingRow,
  remote: SchedulingRow,
): boolean {
  return !compareJsonStably(
    buildSchedulingPayload(local),
    buildSchedulingPayload(remote),
  );
}

export function resolveByTimestamp<T extends { updatedAt: number }>(
  local: T,
  remote: T,
  lastSyncedAt: number | null,
  changed: boolean,
): SyncConflictChoice | 'conflict' {
  if (!changed) {
    return remote.updatedAt >= local.updatedAt ? 'remote' : 'local';
  }
  if (lastSyncedAt == null) {
    return remote.updatedAt >= local.updatedAt ? 'remote' : 'local';
  }
  const localChanged = local.updatedAt > lastSyncedAt;
  const remoteChanged = remote.updatedAt > lastSyncedAt;
  if (localChanged && remoteChanged) return 'conflict';
  if (remoteChanged) return 'remote';
  if (localChanged) return 'local';
  return remote.updatedAt >= local.updatedAt ? 'remote' : 'local';
}

/** Pick a side without prompting when payloads match (only timestamps / metadata differ). */
export function resolveEntityMerge<T extends { updatedAt: number }>(
  local: T,
  remote: T,
  lastSyncedAt: number | null,
  payloadEqual: boolean,
): SyncConflictChoice | 'conflict' {
  if (payloadEqual) {
    return remote.updatedAt >= local.updatedAt ? 'remote' : 'local';
  }
  return resolveByTimestamp(local, remote, lastSyncedAt, true);
}

export function summariesLookIdentical(
  localSummary: string,
  remoteSummary: string,
): boolean {
  return localSummary.trim() === remoteSummary.trim();
}

export function summarizeDeck(deck: Deck): string {
  return `Deck “${deck.name}”`;
}

export function summarizeCard(card: Card): string {
  if (card.kind === 'vocabulary') {
    const w = card.content.wordJa || '(empty)';
    const defs = card.content.definitionsEn.filter(Boolean).join('; ');
    return defs ? `${w} — ${defs}` : w;
  }
  return card.content.construction || card.content.sentenceWithGap;
}

/** A vocabulary card with a blank Japanese word can't have come from a
 *  completed save — `validateVocabulary` blocks that at the form. Reaching
 *  one here means a stale/partial write, not a real edit worth asking the
 *  user to arbitrate. */
function isEmptyVocabularyCard(card: Card): boolean {
  return card.kind === 'vocabulary' && !card.content.wordJa.trim();
}

/** When exactly one side of a card conflict is an empty vocabulary card,
 *  the other side is the only one that can possibly be right — auto-resolve
 *  to it instead of asking the user to choose. Returns `null` when both
 *  sides are equally (in)valid, so the normal conflict flow still applies. */
export function preferNonEmptyCard(
  local: Card,
  remote: Card,
): SyncConflictChoice | null {
  const localEmpty = isEmptyVocabularyCard(local);
  const remoteEmpty = isEmptyVocabularyCard(remote);
  if (localEmpty === remoteEmpty) return null;
  return localEmpty ? 'remote' : 'local';
}

export function summarizeScheduling(row: SchedulingRow): string {
  const due = Temporal.Instant.fromEpochMilliseconds(row.due).toLocaleString();
  return `Review mode ${row.modeId} · due ${due}`;
}

/** FSRS card states, in the order a card progresses through them. */
export const FSRS_STATE_ORDER = ['新規', '学習中', '復習中', '再学習中'];

export function getFsrsStateLabel(state: number): string {
  return FSRS_STATE_ORDER[state];
}

/** Two decimal places is enough precision to describe FSRS drift to a user. */
function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export type DiffKind = 'text' | 'date' | 'stage' | 'integer' | 'decimal';

export type DiffRow = {
  label: string;
  kind: DiffKind;
  local: string | number | undefined;
  remote: string | number | undefined;
};

/** Per-field breakdown of what differs between two scheduling rows, for the
 *  conflict modal's table — only fields that actually differ, so the table
 *  doesn't repeat values both sides already agree on. */
export function buildSchedulingDiffRows(
  local: SchedulingRow,
  remote: SchedulingRow,
): DiffRow[] {
  const rows: DiffRow[] = [];
  if (local.due !== remote.due) {
    rows.push({
      label: '期日',
      kind: 'date',
      local: local.due,
      remote: remote.due,
    });
  }
  if (local.fsrs.state !== remote.fsrs.state) {
    rows.push({
      label: '復習段階',
      kind: 'stage',
      local: local.fsrs.state,
      remote: remote.fsrs.state,
    });
  }
  if (local.fsrs.reps !== remote.fsrs.reps) {
    rows.push({
      label: '完了レビュー数',
      kind: 'integer',
      local: local.fsrs.reps,
      remote: remote.fsrs.reps,
    });
  }
  if (local.fsrs.lapses !== remote.fsrs.lapses) {
    rows.push({
      label: '間違い数',
      kind: 'integer',
      local: local.fsrs.lapses,
      remote: remote.fsrs.lapses,
    });
  }
  if (round2(local.fsrs.stability) !== round2(remote.fsrs.stability)) {
    rows.push({
      label: '定着度',
      kind: 'decimal',
      local: local.fsrs.stability,
      remote: remote.fsrs.stability,
    });
  }
  if (round2(local.fsrs.difficulty) !== round2(remote.fsrs.difficulty)) {
    rows.push({
      label: '難易度',
      kind: 'decimal',
      local: local.fsrs.difficulty,
      remote: remote.fsrs.difficulty,
    });
  }
  if (local.fsrs.last_review !== remote.fsrs.last_review) {
    rows.push({
      label: '最終復習日',
      kind: 'date',
      local: local.fsrs.last_review,
      remote: remote.fsrs.last_review,
    });
  }
  if (local.fsrs.learning_steps !== remote.fsrs.learning_steps) {
    rows.push({
      label: '学習ステップ',
      kind: 'integer',
      local: local.fsrs.learning_steps,
      remote: remote.fsrs.learning_steps,
    });
  }
  if (round2(local.fsrs.elapsed_days) !== round2(remote.fsrs.elapsed_days)) {
    rows.push({
      label: '経過日数',
      kind: 'decimal',
      local: local.fsrs.elapsed_days,
      remote: remote.fsrs.elapsed_days,
    });
  }
  if (
    round2(local.fsrs.scheduled_days) !== round2(remote.fsrs.scheduled_days)
  ) {
    rows.push({
      label: '予定日数',
      kind: 'decimal',
      local: local.fsrs.scheduled_days,
      remote: remote.fsrs.scheduled_days,
    });
  }
  return rows;
}

function arraysEqual(a: string[] = [], b: string[] = []): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

function mapsEqual(
  a: Record<string, string> = {},
  b: Record<string, string> = {},
): boolean {
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  return aKeys.length === bKeys.length && aKeys.every((k) => a[k] === b[k]);
}

function formatList(items: string[] = []): string {
  const list = items.filter((s) => s.trim());
  return list.length ? list.join('; ') : '—';
}

/** Names the dismissed cards where they can still be found, so the two
 *  sides read differently; falls back to a count for ids that resolve to
 *  nothing (a card deleted since, or one this device never had). */
function formatNotDuplicateOf(
  ids: string[],
  cardLabel: (cardId: string) => string | undefined,
): string {
  if (ids.length === 0) return '—';
  const labels = ids
    .map((id) => cardLabel(id))
    .filter((label): label is string => !!label);
  const unresolved = ids.length - labels.length;
  if (unresolved > 0) labels.push(`ほか${unresolved}件`);
  return labels.join('、');
}

function formatMap(map: Record<string, string> = {}): string {
  const entries = Object.entries(map);
  return entries.length ? entries.map(([k, v]) => `${k}=${v}`).join(', ') : '—';
}

/** Per-field breakdown of what differs between two cards, for the conflict
 *  modal's table — only fields that actually differ, so the table doesn't
 *  repeat values both sides already agree on. Falls back to the coarse
 *  summary in the (very rare) case a card's `kind` itself differs between
 *  local and remote, since there's no shared field set to diff in that case. */
export function buildCardDiffRows(
  local: Card,
  remote: Card,
  /** Card id → the Japanese word to show for it. Ids alone are meaningless
   *  to the user, so without this the "not a duplicate" row can only count,
   *  and two sides that each dismissed one different pair both read "1件". */
  cardLabel: (cardId: string) => string | undefined = () => undefined,
): DiffRow[] {
  const rows: DiffRow[] = [];

  // Card-level rather than content, so it applies to both kinds. Without the
  // row, two sides differing only here produce a conflict whose table is
  // empty but for the timestamp, leaving the user to arbitrate between two
  // identical-looking cards.
  const localNotDuplicate = [...(local.notDuplicateOf ?? [])].sort();
  const remoteNotDuplicate = [...(remote.notDuplicateOf ?? [])].sort();
  if (!arraysEqual(localNotDuplicate, remoteNotDuplicate)) {
    rows.push({
      label: '重複ではないとマーク済み',
      kind: 'text',
      local: formatNotDuplicateOf(localNotDuplicate, cardLabel),
      remote: formatNotDuplicateOf(remoteNotDuplicate, cardLabel),
    });
  }

  if (local.kind === 'vocabulary' && remote.kind === 'vocabulary') {
    const l = local.content;
    const r = remote.content;
    if (l.wordJa !== r.wordJa) {
      rows.push({
        label: '日本語で',
        kind: 'text',
        local: l.wordJa,
        remote: r.wordJa,
      });
    }
    if ((l.reading ?? '') !== (r.reading ?? '')) {
      rows.push({
        label: 'ひらがなで',
        kind: 'text',
        local: l.reading || '—',
        remote: r.reading || '—',
      });
    }
    if (!mapsEqual(l.readingParts, r.readingParts)) {
      rows.push({
        label: '読み方（内訳）',
        kind: 'text',
        local: formatMap(l.readingParts),
        remote: formatMap(r.readingParts),
      });
    }
    if (!mapsEqual(l.readings, r.readings)) {
      rows.push({
        label: 'ふりがな',
        kind: 'text',
        local: formatMap(l.readings),
        remote: formatMap(r.readings),
      });
    }
    if (!arraysEqual(l.definitionsEn, r.definitionsEn)) {
      rows.push({
        label: '意味',
        kind: 'text',
        local: formatList(l.definitionsEn),
        remote: formatList(r.definitionsEn),
      });
    }
    if (!arraysEqual(l.exampleSentences, r.exampleSentences)) {
      rows.push({
        label: '例文',
        kind: 'text',
        local: formatList(l.exampleSentences),
        remote: formatList(r.exampleSentences),
      });
    }
    if (!arraysEqual(l.images, r.images)) {
      rows.push({
        label: '画像',
        kind: 'text',
        local: `${l.images.length}枚`,
        remote: `${r.images.length}枚`,
      });
    }
    if (!arraysEqual(l.confusedWith, r.confusedWith)) {
      rows.push({
        label: '紛らわしい言葉',
        kind: 'text',
        local: formatList(l.confusedWith),
        remote: formatList(r.confusedWith),
      });
    }
    if (!arraysEqual(l.alternateAnswers, r.alternateAnswers)) {
      rows.push({
        label: '他の正解',
        kind: 'text',
        local: formatList(l.alternateAnswers),
        remote: formatList(r.alternateAnswers),
      });
    }
  } else if (local.kind === 'grammar' && remote.kind === 'grammar') {
    const l = local.content;
    const r = remote.content;
    if (l.sentenceWithGap !== r.sentenceWithGap) {
      rows.push({
        label: '問題文',
        kind: 'text',
        local: l.sentenceWithGap,
        remote: r.sentenceWithGap,
      });
    }
    if (l.construction !== r.construction) {
      rows.push({
        label: '答え',
        kind: 'text',
        local: l.construction,
        remote: r.construction,
      });
    }
    if ((l.constructionReading ?? '') !== (r.constructionReading ?? '')) {
      rows.push({
        label: 'ひらがなで',
        kind: 'text',
        local: l.constructionReading || '—',
        remote: r.constructionReading || '—',
      });
    }
    if (!mapsEqual(l.constructionReadingParts, r.constructionReadingParts)) {
      rows.push({
        label: '読み方（内訳）',
        kind: 'text',
        local: formatMap(l.constructionReadingParts),
        remote: formatMap(r.constructionReadingParts),
      });
    }
    if (l.translationEn !== r.translationEn) {
      rows.push({
        label: '意味',
        kind: 'text',
        local: l.translationEn || '—',
        remote: r.translationEn || '—',
      });
    }
    if (!mapsEqual(l.readings, r.readings)) {
      rows.push({
        label: 'ふりがな',
        kind: 'text',
        local: formatMap(l.readings),
        remote: formatMap(r.readings),
      });
    }
    if (!arraysEqual(l.images, r.images)) {
      rows.push({
        label: '画像',
        kind: 'text',
        local: `${l.images.length}枚`,
        remote: `${r.images.length}枚`,
      });
    }
    if (Boolean(l.singleSided) !== Boolean(r.singleSided)) {
      rows.push({
        label: 'テスト',
        kind: 'text',
        local: l.singleSided ? '片面' : '両面',
        remote: r.singleSided ? '片面' : '両面',
      });
    }
    if (!arraysEqual(l.confusedWith, r.confusedWith)) {
      rows.push({
        label: '紛らわしい言葉',
        kind: 'text',
        local: formatList(l.confusedWith),
        remote: formatList(r.confusedWith),
      });
    }
    if (!arraysEqual(l.alternateAnswers, r.alternateAnswers)) {
      rows.push({
        label: '他の正解',
        kind: 'text',
        local: formatList(l.alternateAnswers),
        remote: formatList(r.alternateAnswers),
      });
    }
  } else {
    rows.push({
      label: '内容',
      kind: 'text',
      local: summarizeCard(local),
      remote: summarizeCard(remote),
    });
  }

  return rows;
}

export function summarizeMedia(meta: {
  mimeType: string;
  updatedAt: number;
}): string {
  return `${meta.mimeType} · ${Temporal.Instant.fromEpochMilliseconds(meta.updatedAt).toLocaleString()}`;
}

export async function digestMediaBlob(blob: Blob): Promise<string> {
  const buf = await blob.arrayBuffer();
  const hash = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(hash)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function mediaChanged(
  local: MediaRow,
  remote: RemoteMediaMeta,
  localDigest: string,
  remoteDigest: string,
): boolean {
  return localDigest !== remoteDigest || local.mimeType !== remote.mimeType;
}

import type { Card, ReviewModeId } from '../domain/types';
import { reviewModesForCard } from '../domain/types';
import {
  db,
  type ReviewEventRow,
  type ReviewUndoRow,
  type SchedulingRow,
} from '../lib/db/schema';
import { newId } from '../lib/db/id';
import {
  applyGrade,
  deserializeFsrs,
  serializeFsrs,
} from '../lib/srs/schedule';
import { crossedLeechThreshold, LEECH_CLEAR_STREAK } from '../lib/srs/leech';
import { responseTimeToGrade } from '../lib/srs/time-to-rating';
import { recordTimingSample } from '../lib/srs/timingSamples';
import { markCardEdited } from '../lib/sync/sessionEdits';
import type { Grade } from 'ts-fsrs';
import { loadSchedulingRow, updateSchedulingRow } from './cards';

export type DueItem = {
  card: Card;
  modeId: ReviewModeId;
  due: number;
  /** Already flagged as a leech (see `lib/srs/leech.ts`) — badge it wherever it shows up. */
  isLeech: boolean;
};

type RandomSource = () => number;

function shuffle<T>(items: T[], random: RandomSource): T[] {
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const current = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = current;
  }
  return shuffled;
}

export function randomizeDueQueue(
  dueItems: DueItem[],
  random: RandomSource = Math.random,
): DueItem[] {
  const groups = new Map<string, DueItem[]>();
  for (const item of shuffle(dueItems, random)) {
    const group = groups.get(item.card.id);
    if (group) {
      group.push(item);
    } else {
      groups.set(item.card.id, [item]);
    }
  }

  const queues = [...groups.entries()].map(([cardId, items]) => ({
    cardId,
    items,
  }));
  const ordered: DueItem[] = [];

  while (queues.length > 0) {
    const previousCardId = ordered[ordered.length - 1]?.card.id;
    const candidates = queues.filter(
      (queue) => queue.cardId !== previousCardId,
    );
    const pool = candidates.length > 0 ? candidates : queues;
    const mostRemaining = Math.max(...pool.map((queue) => queue.items.length));
    const tied = pool.filter((queue) => queue.items.length === mostRemaining);
    const queue = tied[Math.floor(random() * tied.length)];
    const next = queue.items.pop();

    if (!next) continue;

    ordered.push(next);

    if (queue.items.length === 0) {
      const idx = queues.indexOf(queue);
      if (idx >= 0) queues.splice(idx, 1);
    }
  }

  return ordered;
}

/**
 * Where to reinsert a wrongly-answered item so it comes back later in the
 * same session without landing right next to another due item for the same
 * card — e.g. that card's other review mode already sitting at the end of
 * `rest`. Searches backward from the end for the latest slot where neither
 * neighbour shares the card, so the item stays as late as possible (same
 * intent as just appending it) while preserving the "never adjacent"
 * invariant `randomizeDueQueue` establishes for the initial queue. Falls
 * back to the end if the card dominates the remaining queue and no safe
 * slot exists.
 */
export function requeueAfterIncorrect(
  rest: DueItem[],
  item: DueItem,
): DueItem[] {
  for (let i = rest.length; i >= 0; i -= 1) {
    if (rest[i - 1]?.card.id === item.card.id) continue;
    if (rest[i]?.card.id === item.card.id) continue;
    return [...rest.slice(0, i), item, ...rest.slice(i)];
  }
  return [...rest, item];
}

/**
 * Last instant of the calendar day containing `timestamp`, expressed in the
 * user's local timezone.
 *
 * `setHours` and friends operate in the runtime's local timezone, which in the
 * browser is the user's current timezone. Anchoring the due window to the end
 * of the local day means every card due at any point today — morning, the
 * moment of review, or later this evening — is included, regardless of what
 * time of day the review session is started.
 */
export const endOfLocalDay = (timestamp: number) => {
  const date = new Date(timestamp);
  date.setHours(23);
  date.setMinutes(59);
  date.setSeconds(59);
  date.setMilliseconds(999);
  return date.getTime();
};

async function loadDueItems(now: number): Promise<DueItem[]> {
  const rows = await db.scheduling.where('due').belowOrEqual(now).toArray();
  // Fetch only the cards the due rows actually reference — a collection can
  // have thousands of cards while only a handful are due, and this used to
  // load every card regardless, making each recompute cost scale with total
  // collection size instead of due-item count.
  const cardIds = [...new Set(rows.map((r) => r.cardId))];
  const cards = await db.cards.bulkGet(cardIds);
  const byId = new Map<string, Card>();
  for (const card of cards) if (card) byId.set(card.id, card);
  const list: DueItem[] = [];
  for (const r of rows) {
    const card = byId.get(r.cardId);
    if (!card) continue;
    const allowed = new Set(reviewModesForCard(card));
    if (!allowed.has(r.modeId)) continue;
    list.push({
      card,
      modeId: r.modeId,
      due: r.due,
      isLeech: r.isLeech === true,
    });
  }
  return list;
}

export async function getDueQueue(
  now = endOfLocalDay(Date.now()),
): Promise<DueItem[]> {
  return randomizeDueQueue(await loadDueItems(now));
}

export type JudgementSnapshot = {
  schedulingRow: SchedulingRow;
};

export async function prepareJudgement(
  cardId: string,
  modeId: ReviewModeId,
): Promise<JudgementSnapshot | null> {
  const row = await loadSchedulingRow(cardId, modeId);
  if (!row) return null;
  return { schedulingRow: structuredClone(row) };
}

export async function commitJudgement(
  cardId: string,
  modeId: ReviewModeId,
  /** Prompt → reveal latency (ms); graded per `modeId` thresholds */
  promptToRevealMs: number | null,
  selfCorrect: boolean,
  snapshot: JudgementSnapshot | null,
): Promise<{ becameLeech: boolean }> {
  const row = await loadSchedulingRow(cardId, modeId);
  if (!row) return { becameLeech: false };

  if (promptToRevealMs != null && promptToRevealMs > 0) {
    await recordTimingSample(modeId, promptToRevealMs, selfCorrect);
  }

  const grade = responseTimeToGrade(
    modeId,
    promptToRevealMs,
    selfCorrect,
  ) as Grade;
  const now = new Date();
  const prevCard = deserializeFsrs(row.fsrs);
  const nextCard = applyGrade(prevCard, now, grade);
  const becameLeech =
    !row.isLeech && crossedLeechThreshold(prevCard.lapses, nextCard.lapses);

  let leechFields: Pick<SchedulingRow, 'isLeech' | 'leechCorrectStreak'> = {};
  if (row.isLeech) {
    const streak = selfCorrect ? (row.leechCorrectStreak ?? 0) + 1 : 0;
    if (streak >= LEECH_CLEAR_STREAK) {
      // Recovered — drop the flag and start the lapse count over, so the row
      // can be offered up as a leech again if it starts slipping later
      // (`crossedLeechThreshold` only fires on the way up past the threshold).
      leechFields = { isLeech: false, leechCorrectStreak: undefined };
      nextCard.lapses = 0;
    } else {
      leechFields = { leechCorrectStreak: streak };
    }
  }

  const updated: SchedulingRow = {
    ...row,
    ...leechFields,
    fsrs: serializeFsrs(nextCard),
    due: nextCard.due.getTime(),
    updatedAt: Date.now(),
  };
  await updateSchedulingRow(updated);
  // Grading isn't a "card edit", but it changes a scheduling row that needs
  // to reach other devices — flag it the same way so the sync-edits button
  // (and the auto-push on the review-complete screen) actually pick it up.
  markCardEdited(cardId);

  const card = await db.cards.get(cardId);
  const eventId = newId();
  const event: ReviewEventRow = {
    id: eventId,
    ts: Date.now(),
    cardId,
    deckId: card?.deckId ?? '',
    modeId,
    responseMs: promptToRevealMs,
    outcome: selfCorrect ? 'correct' : 'incorrect',
    grade,
    undone: false,
  };
  await db.reviewEvents.put(event);

  if (snapshot) {
    const undo: ReviewUndoRow = {
      id: newId(),
      ts: Date.now(),
      cardId,
      modeId,
      schedulingSnapshot: JSON.stringify(snapshot.schedulingRow),
      linkedEventId: eventId,
    };
    // `reviewUndo` is a single-slot "undo the last judgement" record, not a
    // log — clearing it before writing the new one guarantees there's ever
    // only one row, so undo can't pick a stale judgement. (Selecting "last"
    // by `ts` alone is unreliable: two judgements can land in the same
    // millisecond — routine under a browser's clamped Date.now() — and since
    // row ids are random UUIDs rather than sequential, an index tie-break
    // between same-`ts` rows can order them either way.)
    await db.transaction('rw', db.reviewUndo, async () => {
      await db.reviewUndo.clear();
      await db.reviewUndo.put(undo);
    });
  }

  return { becameLeech };
}

export async function undoLastJudgement(): Promise<DueItem | null> {
  const last = await db.reviewUndo.toCollection().first();
  if (!last) return null;
  let restored: SchedulingRow;
  try {
    restored = JSON.parse(last.schedulingSnapshot) as SchedulingRow;
  } catch {
    return null;
  }
  await db.reviewUndo.delete(last.id);
  await updateSchedulingRow(restored);
  markCardEdited(restored.cardId);

  if (last.linkedEventId) {
    await db.reviewEvents.delete(last.linkedEventId);
  } else {
    const ev = await db.reviewEvents.orderBy('ts').last();
    if (ev) await db.reviewEvents.delete(ev.id);
  }

  const card = await db.cards.get(restored.cardId);
  if (!card) return null;
  return {
    card,
    modeId: restored.modeId,
    due: restored.due,
    isLeech: restored.isLeech === true,
  };
}

export async function restoreSchedulingSnapshot(
  snapshot: JudgementSnapshot,
): Promise<void> {
  await updateSchedulingRow(snapshot.schedulingRow);
}

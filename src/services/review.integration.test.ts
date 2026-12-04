import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetDatabase } from '../test/db';
import { createDeck } from './decks';
import { createVocabularyCard } from './cards';
import {
  commitJudgement,
  getEndOfLocalDay,
  getDueQueue,
  prepareJudgement,
  randomizeDueQueue,
  requeueAfterIncorrect,
  undoLastJudgement,
  type DueItem,
} from './review';
import { loadSchedulingRow } from './cards';
import { db, type SchedulingRow } from '../lib/db/schema';
import {
  deserializeFsrs,
  createEmptyFsrsCard,
  serializeFsrs,
} from '../lib/srs/schedule';
import type { Card, ReviewModeId } from '../domain/types';
import {
  clearSessionEdits,
  getSessionEditedCardIds,
} from '../lib/sync/sessionEdits';

const toLocalDateTime = (timestamp: number) =>
  Temporal.Instant.fromEpochMilliseconds(timestamp).toZonedDateTimeISO(
    Temporal.Now.timeZoneId(),
  );

const startOfLocalDay = (timestamp: number) =>
  toLocalDateTime(timestamp).startOfDay().epochMilliseconds;

async function seedDueCard(
  id: string,
  modeId: ReviewModeId,
  due: number,
  deckId = 'deck',
): Promise<void> {
  const card = vocabularyCard(id, deckId);
  await db.cards.put(card);
  const row: SchedulingRow = {
    id: `${id}:${modeId}`,
    cardId: id,
    modeId,
    fsrs: serializeFsrs(createEmptyFsrsCard()),
    due,
    updatedAt: 1,
  };
  await db.scheduling.put(row);
}

vi.mock('../lib/firebase', () => ({
  getFirebaseApp: () => null,
  getFirestoreDb: () => null,
  isFirebaseConfigured: () => false,
}));

vi.mock('../lib/sync/firestoreSync', () => ({
  pushLocalToRemote: vi.fn(),
  pullRemoteToLocal: vi.fn(),
  upsertDeckRemote: vi.fn(),
  upsertCardRemote: vi.fn(),
  upsertSchedulingRemote: vi.fn(),
}));

function vocabularyCard(id: string, deckId?: string): Card {
  return {
    id,
    deckId: deckId ?? 'deck',
    kind: 'vocabulary',
    content: {
      wordJa: id,
      reading: 'よみ',
      definitionsEn: ['definition'],
      images: [],
      exampleSentences: [],
    },
    updatedAt: 1,
  };
}

function dueItem(card: Card, modeId: ReviewModeId, due: number): DueItem {
  return { card, modeId, due, isLeech: false };
}

describe('review (IndexedDB)', () => {
  beforeEach(async () => {
    await resetDatabase();
    clearSessionEdits();
  });

  describe('building the due queue', () => {
    it('randomizes due review modes while spacing prompts from the same card', () => {
      const cards = ['a', 'b', 'c'].map((id) => vocabularyCard(id));
      const queue = [
        dueItem(cards[0], 'vocab_oral_en', 1),
        dueItem(cards[0], 'vocab_type_reading', 2),
        dueItem(cards[1], 'vocab_oral_en', 3),
        dueItem(cards[1], 'vocab_type_reading', 4),
        dueItem(cards[2], 'vocab_oral_en', 5),
        dueItem(cards[2], 'vocab_type_reading', 6),
      ];

      const randomized = randomizeDueQueue(queue, () => 0);

      expect(randomized.map((item) => item.card.id).join(',')).not.toBe(
        'a,a,b,b,c,c',
      );
      for (let i = 1; i < randomized.length; i += 1) {
        expect(randomized[i].card.id).not.toBe(randomized[i - 1].card.id);
      }
      expect(new Set(randomized)).toEqual(new Set(queue));
    });

    it('only places the same card consecutively when no other card is available', () => {
      const cardA = vocabularyCard('a');
      const cardB = vocabularyCard('b');
      const queue = [
        dueItem(cardA, 'vocab_oral_en', 1),
        dueItem(cardA, 'vocab_type_reading', 2),
        dueItem(cardA, 'vocab_type_word_from_clue', 3),
        dueItem(cardB, 'vocab_oral_en', 4),
      ];

      const randomized = randomizeDueQueue(queue, () => 0);

      expect(randomized.slice(0, 3).map((item) => item.card.id)).toEqual([
        'a',
        'b',
        'a',
      ]);
      expect(new Set(randomized)).toEqual(new Set(queue));
    });

    it('requeues a wrongly-answered item without landing it next to the same card', () => {
      const cardX = vocabularyCard('x');
      const cardZ = vocabularyCard('z');
      // The card's other due mode (x:vocab_type_reading) already sits at the
      // end of the queue — naively appending the just-missed item there would
      // put two "x" prompts back to back.
      const rest = [
        dueItem(cardZ, 'vocab_oral_en', 1),
        dueItem(cardX, 'vocab_type_reading', 2),
      ];
      const missed = dueItem(cardX, 'vocab_oral_en', 3);

      const requeued = requeueAfterIncorrect(rest, missed);

      for (let i = 1; i < requeued.length; i += 1) {
        expect(requeued[i].card.id).not.toBe(requeued[i - 1].card.id);
      }
      expect(new Set(requeued)).toEqual(new Set([...rest, missed]));
    });

    it('appends a requeued item at the end when the card dominates the remaining queue', () => {
      const cardX = vocabularyCard('x');
      const rest = [dueItem(cardX, 'vocab_type_reading', 1)];
      const missed = dueItem(cardX, 'vocab_oral_en', 2);

      const requeued = requeueAfterIncorrect(rest, missed);

      expect(requeued).toEqual([...rest, missed]);
    });
  });

  describe('judging an answer', () => {
    it('reschedules the row for the judged mode', async () => {
      const deck = await createDeck('D');
      const card = await createVocabularyCard(deck.id, {
        wordJa: '猫',
        reading: 'ねこ',
        definitionsEn: ['cat'],
        images: [],
        exampleSentences: [],
      });

      const rowBefore = await loadSchedulingRow(card.id, 'vocab_type_reading');
      expect(rowBefore).toBeDefined();
      const dueBefore = rowBefore!.due;

      const queue = await getDueQueue(dueBefore + 1);
      expect(queue.some((q) => q.card.id === card.id)).toBe(true);

      const snap = await prepareJudgement(card.id, 'vocab_type_reading');
      expect(snap).not.toBeNull();

      await commitJudgement(card.id, 'vocab_type_reading', 1500, true, snap);

      const undoRow = await db.reviewUndo.orderBy('ts').last();
      expect(undoRow?.linkedEventId).toBeDefined();
      expect(
        await db.reviewEvents.get(undoRow!.linkedEventId!),
      ).not.toBeUndefined();

      const rowAfter = await loadSchedulingRow(card.id, 'vocab_type_reading');
      expect(rowAfter!.due).not.toBe(dueBefore);

      const sample = await db.timingSamples.orderBy('ts').last();
      expect(sample).toMatchObject({
        modeId: 'vocab_type_reading',
        responseMs: 1500,
        correct: true,
      });
    });

    it('flags the card as a pending sync edit', async () => {
      const deck = await createDeck('D');
      const card = await createVocabularyCard(deck.id, {
        wordJa: '魚',
        reading: 'さかな',
        definitionsEn: ['fish'],
        images: [],
        exampleSentences: [],
      });
      // Creating the card already flags it (via saveCard) — clear that so this
      // only asserts what grading itself does.
      clearSessionEdits();

      const snap = await prepareJudgement(card.id, 'vocab_oral_en');
      await commitJudgement(card.id, 'vocab_oral_en', 800, true, snap);

      expect(getSessionEditedCardIds()).toContain(card.id);
    });

    it("does not record a timing sample when latency wasn't captured", async () => {
      const deck = await createDeck('D');
      const card = await createVocabularyCard(deck.id, {
        wordJa: '鳥',
        reading: 'とり',
        definitionsEn: ['bird'],
        images: [],
        exampleSentences: [],
      });

      const snap = await prepareJudgement(card.id, 'vocab_type_reading');
      await commitJudgement(card.id, 'vocab_type_reading', null, true, snap);

      expect(await db.timingSamples.count()).toBe(0);
    });
  });

  describe('leeches', () => {
    it('reports becameLeech only on the judgement that crosses the threshold', async () => {
      const deck = await createDeck('D');
      const card = await createVocabularyCard(deck.id, {
        wordJa: '保険',
        reading: 'ほけん',
        definitionsEn: [],
        images: [],
        exampleSentences: [],
      });
      const row = (await loadSchedulingRow(card.id, 'vocab_type_reading'))!;
      const fsrsCard = deserializeFsrs(row.fsrs);
      fsrsCard.state = 2; // Review — lapses only accrue from this state
      fsrsCard.lapses = 3;
      fsrsCard.stability = 5;
      fsrsCard.difficulty = 5;
      await db.scheduling.put({ ...row, fsrs: serializeFsrs(fsrsCard) });

      const snap = await prepareJudgement(card.id, 'vocab_type_reading');
      const result = await commitJudgement(
        card.id,
        'vocab_type_reading',
        null,
        false,
        snap,
      );
      expect(result).toEqual({ becameLeech: true });

      // Already a leech (well past the threshold now) — grading it wrong
      // again must not re-report becameLeech.
      const snap2 = await prepareJudgement(card.id, 'vocab_type_reading');
      const result2 = await commitJudgement(
        card.id,
        'vocab_type_reading',
        null,
        false,
        snap2,
      );
      expect(result2).toEqual({ becameLeech: false });
    });

    it('clears a leech flag and resets lapses after three correct answers in a row', async () => {
      const deck = await createDeck('D');
      const card = await createVocabularyCard(deck.id, {
        wordJa: '保険',
        reading: 'ほけん',
        definitionsEn: [],
        images: [],
        exampleSentences: [],
      });
      const row = (await loadSchedulingRow(card.id, 'vocab_type_reading'))!;
      const fsrsCard = deserializeFsrs(row.fsrs);
      fsrsCard.state = 2;
      fsrsCard.lapses = 5;
      fsrsCard.stability = 5;
      fsrsCard.difficulty = 5;
      await db.scheduling.put({
        ...row,
        fsrs: serializeFsrs(fsrsCard),
        isLeech: true,
        leechCorrectStreak: 0,
      });

      const judge = async (correct: boolean) => {
        const snap = await prepareJudgement(card.id, 'vocab_type_reading');
        await commitJudgement(
          card.id,
          'vocab_type_reading',
          null,
          correct,
          snap,
        );
        return (await loadSchedulingRow(card.id, 'vocab_type_reading'))!;
      };

      // A wrong answer partway through starts the streak over.
      expect((await judge(true)).leechCorrectStreak).toBe(1);
      expect((await judge(true)).leechCorrectStreak).toBe(2);
      const afterWrong = await judge(false);
      expect(afterWrong.isLeech).toBe(true);
      expect(afterWrong.leechCorrectStreak).toBe(0);

      await judge(true);
      const stillLeech = await judge(true);
      expect(stillLeech.isLeech).toBe(true);
      expect(stillLeech.fsrs.lapses).toBeGreaterThan(0);

      const cleared = await judge(true);
      expect(cleared.isLeech).toBe(false);
      expect(cleared.leechCorrectStreak).toBeUndefined();
      expect(cleared.fsrs.lapses).toBe(0);
    });

    it('can flag a row as a leech again once its reset lapses climb back up', async () => {
      const deck = await createDeck('D');
      const card = await createVocabularyCard(deck.id, {
        wordJa: '保険',
        reading: 'ほけん',
        definitionsEn: [],
        images: [],
        exampleSentences: [],
      });
      const row = (await loadSchedulingRow(card.id, 'vocab_type_reading'))!;
      const fsrsCard = deserializeFsrs(row.fsrs);
      fsrsCard.state = 2;
      fsrsCard.lapses = 4;
      fsrsCard.stability = 5;
      fsrsCard.difficulty = 5;
      await db.scheduling.put({
        ...row,
        fsrs: serializeFsrs(fsrsCard),
        isLeech: true,
        leechCorrectStreak: 2,
      });

      let snap = await prepareJudgement(card.id, 'vocab_type_reading');
      await commitJudgement(card.id, 'vocab_type_reading', null, true, snap);
      const cleared = (await loadSchedulingRow(card.id, 'vocab_type_reading'))!;
      expect(cleared.isLeech).toBe(false);

      // Back in Review state with lapses one short of the threshold.
      const relapsing = deserializeFsrs(cleared.fsrs);
      relapsing.state = 2;
      relapsing.lapses = 3;
      await db.scheduling.put({ ...cleared, fsrs: serializeFsrs(relapsing) });

      snap = await prepareJudgement(card.id, 'vocab_type_reading');
      const result = await commitJudgement(
        card.id,
        'vocab_type_reading',
        null,
        false,
        snap,
      );
      expect(result).toEqual({ becameLeech: true });
    });
  });

  describe('undoing the last judgement', () => {
    it('restores the previous scheduling row', async () => {
      const deck = await createDeck('D');
      const card = await createVocabularyCard(deck.id, {
        wordJa: '犬',
        reading: 'いぬ',
        definitionsEn: ['dog'],
        images: [],
        exampleSentences: [],
      });

      const snap = await prepareJudgement(card.id, 'vocab_oral_en');
      const beforeDue = (await loadSchedulingRow(card.id, 'vocab_oral_en'))!
        .due;

      await commitJudgement(card.id, 'vocab_oral_en', 800, true, snap);
      const afterDue = (await loadSchedulingRow(card.id, 'vocab_oral_en'))!.due;
      expect(afterDue).not.toBe(beforeDue);

      const eventId = (await db.reviewEvents.orderBy('ts').last())!.id;

      const undone = await undoLastJudgement();
      expect(undone).not.toBeNull();
      const restored = await loadSchedulingRow(card.id, 'vocab_oral_en');
      expect(restored!.due).toBe(beforeDue);
      expect(await db.reviewEvents.get(eventId)).toBeUndefined();
    });

    it('flags the card as a pending sync edit', async () => {
      const deck = await createDeck('D');
      const card = await createVocabularyCard(deck.id, {
        wordJa: '馬',
        reading: 'うま',
        definitionsEn: ['horse'],
        images: [],
        exampleSentences: [],
      });

      const snap = await prepareJudgement(card.id, 'vocab_oral_en');
      await commitJudgement(card.id, 'vocab_oral_en', 800, true, snap);
      clearSessionEdits();

      await undoLastJudgement();

      expect(getSessionEditedCardIds()).toContain(card.id);
    });

    it('undoes the later of two judgements made in the same millisecond', async () => {
      // Two judgements landing in the same millisecond is routine
      // (e.g. a browser clamping timer precision for fingerprinting
      // resistance), and row ids are random UUIDs rather than sequential, so
      // picking "last by ts" can't break a same-`ts` tie. `reviewUndo` is meant to be a single-slot record of just
      // the most recent judgement, so undo must always act on the second one
      // here regardless of id ordering.
      const deck = await createDeck('D');
      const first = await createVocabularyCard(deck.id, {
        wordJa: '一',
        reading: 'いち',
        definitionsEn: ['one'],
        images: [],
        exampleSentences: [],
      });
      const second = await createVocabularyCard(deck.id, {
        wordJa: '二',
        reading: 'に',
        definitionsEn: ['two'],
        images: [],
        exampleSentences: [],
      });

      const frozenNow = 1_000_000;
      const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(frozenNow);
      try {
        const snapFirst = await prepareJudgement(first.id, 'vocab_oral_en');
        await commitJudgement(first.id, 'vocab_oral_en', 800, true, snapFirst);

        const secondBeforeDue = (await loadSchedulingRow(
          second.id,
          'vocab_oral_en',
        ))!.due;
        const snapSecond = await prepareJudgement(second.id, 'vocab_oral_en');
        await commitJudgement(
          second.id,
          'vocab_oral_en',
          800,
          true,
          snapSecond,
        );

        expect(await db.reviewUndo.count()).toBe(1);

        const undone = await undoLastJudgement();
        expect(undone?.card.id).toBe(second.id);
        expect((await loadSchedulingRow(second.id, 'vocab_oral_en'))!.due).toBe(
          secondBeforeDue,
        );
      } finally {
        nowSpy.mockRestore();
      }
    });
  });
});

describe('getEndOfLocalDay', () => {
  it('returns the final instant of the day in the local timezone', () => {
    const morning = Temporal.PlainDateTime.from(
      '2026-06-27T09:15:00',
    ).toZonedDateTime(Temporal.Now.timeZoneId()).epochMilliseconds;

    const eod = toLocalDateTime(getEndOfLocalDay(morning));

    expect(eod.toPlainDateTime().toString()).toBe('2026-06-27T23:59:59.999');
  });

  it('stays on the same local calendar day and never moves backwards', () => {
    const now = Temporal.Now.instant().epochMilliseconds;
    const eod = getEndOfLocalDay(now);
    expect(eod).toBeGreaterThanOrEqual(now);
    expect(toLocalDateTime(eod).toPlainDate()).toEqual(
      toLocalDateTime(now).toPlainDate(),
    );
  });
});

describe('getDueQueue day window', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('shows every card due at any point today, whatever time review starts', async () => {
    const now = Temporal.Now.instant().epochMilliseconds;
    // A morning card, a card due at the moment of review, and an evening card
    // should all be surfaced together regardless of the current time of day.
    await seedDueCard('morning', 'vocab_oral_en', startOfLocalDay(now));
    await seedDueCard('now', 'vocab_oral_en', now);
    await seedDueCard('evening', 'vocab_oral_en', getEndOfLocalDay(now));

    const queue = await getDueQueue();
    const ids = new Set(queue.map((item) => item.card.id));

    expect(ids).toContain('morning');
    expect(ids).toContain('now');
    expect(ids).toContain('evening');
  });

  it('excludes cards that only become due tomorrow', async () => {
    const now = Temporal.Now.instant().epochMilliseconds;
    await seedDueCard('today', 'vocab_oral_en', getEndOfLocalDay(now));
    await seedDueCard('tomorrow', 'vocab_oral_en', getEndOfLocalDay(now) + 1);

    const queue = await getDueQueue();
    const ids = new Set(queue.map((item) => item.card.id));

    expect(ids).toContain('today');
    expect(ids).not.toContain('tomorrow');
  });
});

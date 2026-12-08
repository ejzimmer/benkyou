import type {
  Card,
  GrammarCardContent,
  VocabularyCardContent,
} from '../domain/types';
import {
  hasVocabularyEnglishDefinition,
  hasVocabularyImage,
  hasVocabularyPronunciation,
  isKanaOnly,
  getPhraseReadingSegments,
} from '../domain/vocabularyContent';
import {
  getConstructionReadingSegments,
  isSingleSided,
} from '../domain/grammarContent';
import { containsKanji, getReviewModesForCard } from '../domain/types';
import {
  countGaps,
  detectGapMarker,
  normalizeGapAnswers,
  splitGapAnswers,
} from '../domain/grammarGaps';
import {
  deleteCardForSync,
  deleteSchedulingRowsForSync,
  saveCardsForSync,
  saveSchedulingRowsForSync,
} from '../lib/cardSync/localWrites';
import { db, type SchedulingRow } from '../lib/db/schema';
import { createId } from '../lib/db/id';
import {
  deserializeFsrs,
  createEmptyFsrsCard,
  isSuspendedDue,
  serializeFsrs,
} from '../lib/srs/schedule';
import { clearTombstone, recordTombstone } from '../lib/sync/tombstones';
import {
  markCardEdited,
  removeSessionEditedCardIds,
} from '../lib/sync/sessionEdits';

export type VocabularyValidationField = 'wordJa' | 'reading' | 'definitionsEn';
export type GrammarValidationField = 'sentenceWithGap' | 'construction';

export interface FieldValidationError<Field extends string> {
  field: Field;
  message: string;
}

export function validateVocabulary(
  content: VocabularyCardContent,
): FieldValidationError<VocabularyValidationField> | null {
  if (!content.wordJa.trim()) {
    return { field: 'wordJa', message: '日本語の単語を入力してください。' };
  }
  if (isKanaOnly(content.wordJa) && content.reading?.trim()) {
    return {
      field: 'reading',
      message: '読み方は、漢字を含む単語のみに適用されます。',
    };
  }
  if (content.reading?.trim() && !containsKanji(content.wordJa)) {
    return {
      field: 'reading',
      message: '読み方は、漢字を含む単語のみに適用されます。',
    };
  }
  const hasPronunciation = hasVocabularyPronunciation(content);
  const hasEnglish = hasVocabularyEnglishDefinition(content);
  const hasImg = hasVocabularyImage(content);
  if (!hasPronunciation && !hasEnglish && !hasImg) {
    return {
      field: 'definitionsEn',
      message: '少なくとも、読み方、意味、または画像を入力してください。',
    };
  }
  return null;
}

export function validateGrammar(
  content: GrammarCardContent,
): FieldValidationError<GrammarValidationField> | null {
  if (!content.sentenceWithGap.trim()) {
    return { field: 'sentenceWithGap', message: '文を入力してください。' };
  }
  if (!content.construction.trim()) {
    return { field: 'construction', message: '解答を入力してください。' };
  }
  // A translation/image isn't required — a sentence + construction is
  // already a complete fill-in-the-gap drill; not every card needs English.
  const gap = content.gapMarker.trim() || '___';
  if (!content.sentenceWithGap.includes(gap)) {
    return {
      field: 'sentenceWithGap',
      message: `文には、ギャップマーカー（${gap}）が含まれている必要があります。`,
    };
  }
  const gapCount = countGaps(content.sentenceWithGap, gap);
  if (gapCount > 1) {
    const answerCount = splitGapAnswers(content.construction).length;
    if (answerCount !== gapCount) {
      return {
        field: 'construction',
        message: `この文には ${gapCount} 個のギャップがあります。${gapCount} 個の解答を、カンマ (、) で区切って入力してください。`,
      };
    }
  }
  return null;
}

/**
 * Canonicalize a multi-gap fill-in-the-gap card's construction so its
 * per-gap answers are consistently comma-separated (accepting "," or "、" as
 * authored), regardless of how the user typed the separator. Single-gap
 * cards are left untouched — their construction is one answer, which may
 * legitimately contain "、" as ordinary Japanese punctuation rather than an
 * answer separator (e.g. a "〜たり、〜たり" construction).
 */
export function normalizeGrammarContent(
  content: GrammarCardContent,
): GrammarCardContent {
  const gap = content.gapMarker.trim() || '___';
  if (countGaps(content.sentenceWithGap, gap) <= 1) return content;
  return {
    ...content,
    construction: normalizeGapAnswers(content.construction),
  };
}

function buildSchedulingId(cardId: string, modeId: string) {
  return `${cardId}:${modeId}`;
}

export async function ensureSchedulingForCard(card: Card): Promise<void> {
  const modes = new Set(getReviewModesForCard(card));
  const now = Temporal.Now.instant().epochMilliseconds;
  const existingRows = await db.scheduling
    .where('cardId')
    .equals(card.id)
    .toArray();
  for (const r of existingRows) {
    if (!modes.has(r.modeId)) {
      await recordTombstone('scheduling', r.id, now);
      await deleteSchedulingRowsForSync([r.id]);
    } else if (r.isLeech) {
      // Editing the card is the user's intervention on a leech — clear the
      // flag so it doesn't keep showing the badge indefinitely.
      await saveSchedulingRowsForSync([clearLeechFromRow(r, now)]);
    }
  }
  for (const modeId of modes) {
    const id = buildSchedulingId(card.id, modeId);
    const existing = await db.scheduling.get(id);
    if (!existing) {
      const fsrsCard = createEmptyFsrsCard();
      const row: SchedulingRow = {
        id,
        cardId: card.id,
        modeId,
        fsrs: serializeFsrs(fsrsCard),
        due: fsrsCard.due.getTime(),
        updatedAt: now,
      };
      await clearTombstone('scheduling', id);
      await saveSchedulingRowsForSync([row]);
    }
  }
}

export async function saveCard(card: Card): Promise<void> {
  await saveCardsForSync([card]);
  await ensureSchedulingForCard(card);
  markCardEdited(card.id);
}

/**
 * Record (or undo) the user's verdict that two cards the duplicate finder
 * paired up aren't actually duplicates. Written to both cards so the pair
 * stays suppressed whichever one is being looked at.
 *
 * Deliberately not routed through `saveCard`: nothing about the card's
 * reviewable content changes, so this must not rebuild scheduling rows or
 * clear a leech flag. It still bumps `updatedAt` and marks the cards edited
 * so the verdict syncs like any other card change.
 */
async function setNotDuplicatePair(
  cardIdA: string,
  cardIdB: string,
  linked: boolean,
): Promise<void> {
  if (cardIdA === cardIdB) return;
  const now = Temporal.Now.instant().epochMilliseconds;
  const written: string[] = [];
  await db.transaction('rw', db.cards, db.queuedChanges, async () => {
    // Both sides are rewritten or neither is, so the pair can't end up
    // half-marked; `written` is reset on each attempt because a retried
    // transaction replays this whole body.
    written.length = 0;
    for (const [id, otherId] of [
      [cardIdA, cardIdB],
      [cardIdB, cardIdA],
    ]) {
      const card = await db.cards.get(id);
      if (!card) continue;
      const current = card.notDuplicateOf ?? [];
      const next = linked
        ? [...new Set([...current, otherId])]
        : current.filter((entry) => entry !== otherId);
      // Already in the wanted state — don't churn `updatedAt` (and with it
      // the sync comparison) for a no-op.
      if (next.length === current.length) continue;
      await saveCardsForSync([
        {
          ...card,
          notDuplicateOf: next.length > 0 ? next : undefined,
          updatedAt: now,
        },
      ]);
      written.push(id);
    }
  });
  // Only once the transaction has actually committed: this flag lives in
  // localStorage, which doesn't roll back with Dexie, so marking inside
  // would leave a card queued for push after an aborted write.
  for (const id of written) markCardEdited(id);
}

/** Stop reporting `cardIdB` as a possible duplicate of `cardIdA`, and vice versa. */
export async function markCardsNotDuplicates(
  cardIdA: string,
  cardIdB: string,
): Promise<void> {
  await setNotDuplicatePair(cardIdA, cardIdB, true);
}

/** Undo `markCardsNotDuplicates`, putting the pair back in the duplicate list. */
export async function unmarkCardsNotDuplicates(
  cardIdA: string,
  cardIdB: string,
): Promise<void> {
  await setNotDuplicatePair(cardIdA, cardIdB, false);
}

function concatText(a: string, b: string): string {
  const at = a.trim();
  const bt = b.trim();
  if (!at) return bt;
  if (!bt) return at;
  if (at === bt) return at;
  return `${at}; ${bt}`;
}

function mergeImages(a: string[], b: string[]): string[] {
  return [...new Set([...a, ...b])];
}

function mergeReadings(
  target: Record<string, string>,
  source: Record<string, string>,
): Record<string, string> {
  const readings = { ...target };
  for (const [phrase, reading] of Object.entries(source)) {
    readings[phrase] = readings[phrase]
      ? concatText(readings[phrase], reading)
      : reading;
  }
  return readings;
}

function mergeVocabularyContent(
  target: VocabularyCardContent,
  source: VocabularyCardContent,
): VocabularyCardContent {
  const reading = concatText(target.reading ?? '', source.reading ?? '');
  return {
    wordJa: concatText(target.wordJa, source.wordJa),
    reading: reading || undefined,
    readingParts: mergeReadings(
      target.readingParts ?? {},
      source.readingParts ?? {},
    ),
    readings: mergeReadings(target.readings ?? {}, source.readings ?? {}),
    definitionsEn: [...target.definitionsEn, ...source.definitionsEn],
    images: mergeImages(target.images, source.images),
    exampleSentences: [...target.exampleSentences, ...source.exampleSentences],
    confusedWith: mergeWordLists(target.confusedWith, source.confusedWith),
    alternateAnswers: mergeWordLists(
      target.alternateAnswers,
      source.alternateAnswers,
    ),
  };
}

function mergeGrammarContent(
  target: GrammarCardContent,
  source: GrammarCardContent,
): GrammarCardContent {
  const constructionReading = concatText(
    target.constructionReading ?? '',
    source.constructionReading ?? '',
  );
  return {
    sentenceWithGap: concatText(target.sentenceWithGap, source.sentenceWithGap),
    gapMarker: target.gapMarker,
    construction: concatText(target.construction, source.construction),
    constructionReading: constructionReading || undefined,
    constructionReadingParts: mergeReadings(
      target.constructionReadingParts ?? {},
      source.constructionReadingParts ?? {},
    ),
    translationEn: concatText(target.translationEn, source.translationEn),
    readings: mergeReadings(target.readings, source.readings),
    images: mergeImages(target.images, source.images),
    singleSided: isSingleSided(target) || isSingleSided(source),
    confusedWith: mergeWordLists(target.confusedWith, source.confusedWith),
    alternateAnswers: mergeWordLists(
      target.alternateAnswers,
      source.alternateAnswers,
    ),
  };
}

/** Union of both cards' word lists (confusable words, alternate answers), deduped. */
function mergeWordLists(
  target: string[] | undefined,
  source: string[] | undefined,
): string[] {
  return [...new Set([...(target ?? []), ...(source ?? [])])];
}

/**
 * Merge `source`'s fields into `target`, concatenating fields that both cards
 * have a value for (the caller can clean up the concatenated text afterwards).
 * `source` is converted to `target`'s kind first if the two cards differ.
 */
export function mergeCardContent(target: Card, source: Card): Card {
  const notDuplicateOf = mergeNotDuplicateOf(target, source);
  if (target.kind === 'vocabulary') {
    const sourceVocab =
      source.kind === 'vocabulary'
        ? source.content
        : convertGrammarToVocabularyContent(source.content);
    return {
      ...target,
      notDuplicateOf,
      content: mergeVocabularyContent(target.content, sourceVocab),
    };
  }
  const sourceGrammar =
    source.kind === 'grammar'
      ? source.content
      : convertVocabularyToGrammarContent(source.content);
  return {
    ...target,
    notDuplicateOf,
    content: mergeGrammarContent(target.content, sourceGrammar),
  };
}

/**
 * Union of both cards' "checked, not a duplicate" verdicts, minus the two
 * merged cards themselves — the merged card can't be a non-duplicate of the
 * card it absorbed, nor of itself.
 */
function mergeNotDuplicateOf(target: Card, source: Card): string[] | undefined {
  const merged = [
    ...new Set([
      ...(target.notDuplicateOf ?? []),
      ...(source.notDuplicateOf ?? []),
    ]),
  ].filter((id) => id !== target.id && id !== source.id);
  return merged.length > 0 ? merged : undefined;
}

/**
 * Merge `source` into `target`, saving the merged card and deleting `source`.
 * `source`'s images are always carried over into the merged card, so its
 * media blobs must not be deleted along with it.
 */
export async function mergeCards(target: Card, source: Card): Promise<Card> {
  const merged: Card = {
    ...mergeCardContent(target, source),
    updatedAt: Temporal.Now.instant().epochMilliseconds,
  };
  await saveCard(merged);
  await deleteCard(source.id, { keepMedia: true });
  return merged;
}

/**
 * Apply the duplicate modal's verdicts to `target`: merge each of `merge`
 * into it in turn, then mark each of `markNotDuplicate` as not a duplicate.
 * Merges go first because each one writes `target` whole, from the snapshot
 * passed in — a mark written before it would be overwritten; the marks read
 * the stored row fresh. Returns the card as it ends up (just `target` when
 * nothing was merged).
 */
export async function applyDuplicateVerdicts(
  target: Card,
  { merge, markNotDuplicate }: { merge: Card[]; markNotDuplicate: Card[] },
): Promise<Card> {
  let result = target;
  for (const source of merge) result = await mergeCards(result, source);
  for (const other of markNotDuplicate) {
    await markCardsNotDuplicates(target.id, other.id);
  }
  return result;
}

/** True if a card other than `excludeCardId` still references this media id (e.g. bulk import dedups identical images across notes that land on separate cards). */
export async function isMediaReferencedByOtherCards(
  mediaId: string,
  excludeCardId: string,
): Promise<boolean> {
  const cards = await db.cards.toArray();
  return cards.some(
    (card) =>
      card.id !== excludeCardId && card.content.images.includes(mediaId),
  );
}

export async function deleteCard(
  cardId: string,
  options?: { keepMedia?: boolean },
): Promise<void> {
  const keepMedia = options?.keepMedia ?? false;
  const card = await db.cards.get(cardId);
  const now = Temporal.Now.instant().epochMilliseconds;
  if (card && !keepMedia) {
    for (const imgId of card.content.images) {
      await recordTombstone('media', imgId, now);
    }
  }
  const sched = await db.scheduling.where('cardId').equals(cardId).toArray();
  for (const row of sched) {
    await recordTombstone('scheduling', row.id, now);
  }
  await recordTombstone('card', cardId, now);

  await db.transaction(
    'rw',
    [db.cards, db.scheduling, db.media, db.queuedChanges],
    async () => {
      if (card && !keepMedia) {
        for (const imgId of card.content.images) {
          await db.media.delete(imgId);
        }
      }
      await deleteCardForSync(cardId);
    },
  );

  // A deleted card can't be pushed by "Sync edits" any more — drop it so the
  // button doesn't keep counting it, or silently no-op a push for it later.
  removeSessionEditedCardIds([cardId]);
}

export function createDefaultVocabulary(): VocabularyCardContent {
  return {
    wordJa: '',
    reading: '',
    readingParts: {},
    readings: {},
    definitionsEn: [''],
    images: [],
    exampleSentences: [],
    confusedWith: [],
    alternateAnswers: [],
  };
}

export function createDefaultGrammar(): GrammarCardContent {
  return {
    sentenceWithGap: '',
    gapMarker: '___',
    construction: '',
    constructionReading: '',
    constructionReadingParts: {},
    translationEn: '',
    readings: {},
    images: [],
    singleSided: false,
    confusedWith: [],
    alternateAnswers: [],
  };
}

/** {结论: けつろん, 至る: いたる} segments -> a readingParts-shaped map. */
function convertSegmentsToReadingParts(
  segments: ReturnType<typeof getConstructionReadingSegments>,
): Record<string, string> {
  if (!segments) return {};
  return Object.fromEntries(segments.map((s) => [s.text, s.reading ?? '']));
}

export function convertGrammarToVocabularyContent(
  content: GrammarCardContent,
): VocabularyCardContent {
  const segments = getConstructionReadingSegments(content);
  // A reading only makes sense for a construction with kanji — matches
  // validateVocabulary's rule for the resulting card's `reading` field.
  const reading = containsKanji(content.construction)
    ? content.constructionReading
    : undefined;
  return {
    wordJa: content.construction,
    reading,
    readingParts: segments
      ? convertSegmentsToReadingParts(segments)
      : { ...(content.constructionReadingParts ?? {}) },
    readings: { ...content.readings },
    definitionsEn: [content.translationEn],
    images: [...content.images],
    exampleSentences: [content.sentenceWithGap],
    confusedWith: [...(content.confusedWith ?? [])],
    alternateAnswers: [...(content.alternateAnswers ?? [])],
  };
}

export function convertVocabularyToGrammarContent(
  content: VocabularyCardContent,
): GrammarCardContent {
  const gapMarker = '___';
  const exampleSentence = content.exampleSentences[0] ?? '';
  const sentenceWithGap =
    content.wordJa && exampleSentence.includes(content.wordJa)
      ? exampleSentence.replace(content.wordJa, gapMarker)
      : exampleSentence;

  const segments = getPhraseReadingSegments(content);

  return {
    sentenceWithGap,
    gapMarker,
    construction: content.wordJa,
    constructionReading: content.reading,
    constructionReadingParts: segments
      ? convertSegmentsToReadingParts(segments)
      : { ...(content.readingParts ?? {}) },
    translationEn: content.definitionsEn.filter((s) => s.trim()).join('; '),
    readings: { ...(content.readings ?? {}) },
    images: [...content.images],
    confusedWith: [...(content.confusedWith ?? [])],
    alternateAnswers: [...(content.alternateAnswers ?? [])],
  };
}

/**
 * The card-type switch on the new-card form. Unlike the converters above,
 * nothing moves between fields: each field that sits in the same place on
 * both forms (the question field, 意味, ひらがなで, ふりがな, 紛らわしい言葉
 * and 画像) keeps its text, and fields only one form has (例文 on a word
 * card, 答え on a gap card) keep their own draft for if the user switches
 * back. The usual reason to switch is having started typing before noticing
 * which type was selected, not changing one's mind about the card.
 */
export function switchFormToVocabulary(
  from: GrammarCardContent,
  draft: VocabularyCardContent,
): VocabularyCardContent {
  return {
    ...draft,
    wordJa: from.sentenceWithGap,
    // Same split as the word card's 意味 input, so a round trip through the
    // gap form gives back the definitions it started with.
    definitionsEn: from.translationEn ? from.translationEn.split('; ') : [],
    reading: from.constructionReading || undefined,
    readingParts: { ...(from.constructionReadingParts ?? {}) },
    readings: { ...from.readings },
    confusedWith: [...(from.confusedWith ?? [])],
    images: [...from.images],
  };
}

/** The other direction of {@link switchFormToVocabulary}. */
export function switchFormToGrammar(
  from: VocabularyCardContent,
  draft: GrammarCardContent,
): GrammarCardContent {
  return {
    ...draft,
    sentenceWithGap: from.wordJa,
    gapMarker: detectGapMarker(from.wordJa),
    translationEn: from.definitionsEn.join('; '),
    constructionReading: from.reading,
    constructionReadingParts: { ...(from.readingParts ?? {}) },
    readings: { ...(from.readings ?? {}) },
    confusedWith: [...(from.confusedWith ?? [])],
    images: [...from.images],
  };
}

export async function createVocabularyCard(
  deckId: string,
  content: VocabularyCardContent,
): Promise<Card> {
  const err = validateVocabulary(content);
  if (err) throw new Error(err.message);
  const now = Temporal.Now.instant().epochMilliseconds;
  const card: Card = {
    id: createId(),
    deckId,
    kind: 'vocabulary',
    content,
    updatedAt: now,
  };
  await saveCard(card);
  return card;
}

export async function createGrammarCard(
  deckId: string,
  content: GrammarCardContent,
): Promise<Card> {
  const normalized = normalizeGrammarContent(content);
  const err = validateGrammar(normalized);
  if (err) throw new Error(err.message);
  const now = Temporal.Now.instant().epochMilliseconds;
  const card: Card = {
    id: createId(),
    deckId,
    kind: 'grammar',
    content: normalized,
    updatedAt: now,
  };
  await saveCard(card);
  return card;
}

export async function loadSchedulingRow(
  cardId: string,
  modeId: string,
): Promise<SchedulingRow | undefined> {
  return db.scheduling.get(buildSchedulingId(cardId, modeId));
}

export async function updateSchedulingRow(row: SchedulingRow): Promise<void> {
  await saveSchedulingRowsForSync([row]);
}

/** Bring a suspended/leech card (see ankiSrs.ts) back into review by
 * resetting its pushed-out due date to now — mirrors Anki's own
 * "unsuspend" action, which likewise just clears the exclusion without
 * touching the card's study history. */
export async function unsuspendCard(cardId: string): Promise<void> {
  const now = Temporal.Now.instant().epochMilliseconds;
  const rows = await db.scheduling.where('cardId').equals(cardId).toArray();
  for (const row of rows) {
    if (!isSuspendedDue(row.due, now)) continue;
    await updateSchedulingRow({
      ...row,
      due: now,
      fsrs: { ...row.fsrs, due: now },
      updatedAt: now,
    });
  }
}

/** Flag a scheduling row as a leech (user chose "除外" on the leech prompt) —
 * keeps it in normal review rotation, just remembers to badge it going
 * forward. Unlike `unsuspendCard`, this doesn't touch `due`/`fsrs`. */
export async function markLeech(cardId: string, modeId: string): Promise<void> {
  const row = await loadSchedulingRow(cardId, modeId);
  if (!row) return;
  await updateSchedulingRow({
    ...row,
    isLeech: true,
    updatedAt: Temporal.Now.instant().epochMilliseconds,
  });
  markCardEdited(cardId);
}

/** A leeched row with its flag cleared by hand. Lapses start over too, like
 *  the automatic clear in `commitJudgement` — otherwise the row could never
 *  cross `LEECH_LAPSE_THRESHOLD` again and be offered up as a leech. */
function clearLeechFromRow(row: SchedulingRow, now: number): SchedulingRow {
  return {
    ...row,
    isLeech: false,
    leechCorrectStreak: undefined,
    fsrs: { ...row.fsrs, lapses: 0 },
    updatedAt: now,
  };
}

/** Clear a leech flag directly (clicking the badge), without requiring a
 *  full card edit. Clears one row when `modeId` is given; otherwise every
 *  leeched row for the card, since a badge shown outside review (e.g.
 *  the home page's) represents "any mode", not a specific one. */
export async function clearLeech(
  cardId: string,
  modeId?: string,
): Promise<void> {
  const rows = modeId
    ? [await loadSchedulingRow(cardId, modeId)].filter(
        (r): r is SchedulingRow => r !== undefined,
      )
    : await db.scheduling.where('cardId').equals(cardId).toArray();
  const now = Temporal.Now.instant().epochMilliseconds;
  let cleared = false;
  for (const row of rows) {
    if (!row.isLeech) continue;
    await updateSchedulingRow(clearLeechFromRow(row, now));
    cleared = true;
  }
  if (cleared) markCardEdited(cardId);
}

/** Deserialize FSRS card from scheduling row */
export function parseFsrsFromRow(row: SchedulingRow) {
  return deserializeFsrs(row.fsrs);
}

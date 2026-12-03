import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Link,
  useMatch,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import type {
  Card,
  GrammarCardContent,
  VocabularyCardContent,
} from '../../domain/types';
import { CARD_KIND_LABELS } from '../../domain/types';
import { detectGapMarker } from '../../domain/grammarGaps';
import { isKanaOnly } from '../../domain/vocabularyContent';
import { isSingleSided } from '../../domain/grammarContent';
import type {
  GrammarValidationField,
  VocabularyValidationField,
} from '../../services/cards';
import {
  applyDuplicateVerdicts,
  createGrammarCard,
  createVocabularyCard,
  defaultGrammar,
  defaultVocabulary,
  deleteCard,
  grammarFromVocabularyContent,
  isMediaReferencedByOtherCards,
  normalizeGrammarContent,
  saveCard,
  validateGrammar,
  validateVocabulary,
  switchFormToGrammar,
  switchFormToVocabulary,
  vocabularyFromGrammarContent,
} from '../../services/cards';
import { deleteImageBlob, saveImageBlob } from '../../services/media';
import { db } from '../../lib/db/schema';
import { CardImage } from '../../ui/CardImage';
import { PasteImageButton } from './PasteImageButton';
import { toHiragana } from 'wanakana';
import {
  finalizeReadingAnswer,
  normalizeJapanese,
} from '../../lib/japanese/normalize';
import { japaneseWordForCard } from '../../domain/duplicates';
import { AnswerInputs } from './AnswerInputs';
import {
  DuplicateCardsModal,
  type DuplicateChanges,
} from './DuplicateCardsModal';
import { useDuplicateCards } from './useDuplicateCards';
import { ConfirmModal } from '../../ui/ConfirmModal';
import { PageHeading } from '../../ui/PageHeading';
import { LabeledToggle } from '../../ui/LabeledToggle';
import { Switch } from '../../ui/Switch';
import { LoadingScreen } from '../../ui/LoadingScreen';
import {
  addMissingKanjiLines,
  parseReadingsMapText,
  readingsMapToText,
} from '../../domain/readingsMap';

function safeReturnTo(raw: string | null): string | null {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return null;
  return raw;
}

function imageFilesFromClipboard(data: DataTransfer): File[] {
  const itemFiles = Array.from(data.items)
    .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
    .map((item) => item.getAsFile())
    .filter((file): file is File => file !== null);

  if (itemFiles.length > 0) return itemFiles;

  return Array.from(data.files).filter((file) =>
    file.type.startsWith('image/'),
  );
}

function ImagePreviewList({
  imageIds,
  onRemove,
  onAdd,
  onPasteImages,
  onPasteFailed,
}: {
  imageIds: string[];
  onRemove: (id: string) => void;
  onAdd: () => void;
  onPasteImages: (files: File[]) => void;
  onPasteFailed: (message: string) => void;
}) {
  return (
    <div className="image-preview-list">
      {imageIds.map((id) => (
        <div key={id} className="image-preview-item">
          <CardImage mediaId={id} />
          <button
            type="button"
            className="image-preview-remove"
            aria-label="画像を削除"
            onClick={() => onRemove(id)}
          >
            ✕
          </button>
        </div>
      ))}
      <button
        type="button"
        className="image-preview-add"
        onClick={onAdd}
        aria-label="画像を追加"
      >
        <span
          className="btn secondary icon add-card-btn image-preview-add-icon"
          aria-hidden="true"
        >
          +
        </span>
      </button>
      <PasteImageButton
        onPasteImages={onPasteImages}
        onPasteFailed={onPasteFailed}
      />
    </div>
  );
}

type FormErrorField = VocabularyValidationField | GrammarValidationField;
type FormError = { field: FormErrorField | null; message: string };

function FieldError({
  err,
  field,
}: {
  err: FormError | null;
  field: FormErrorField;
}) {
  if (err?.field !== field) return null;
  return <p className="error">{err.message}</p>;
}

/** Short English gloss to tell same-word cards apart in a link. */
function cardMeaning(card: Card): string {
  const meaning =
    card.kind === 'vocabulary'
      ? card.content.definitionsEn.find((d) => d.trim())
      : card.content.translationEn;
  return meaning?.trim() || japaneseWordForCard(card);
}

function DuplicateJapaneseWarning({
  cards,
  fieldName,
}: {
  cards: Card[];
  fieldName: string;
}) {
  return (
    <p className="warn small" role="status">
      警告: 同じ{fieldName}を持つカードが既に{cards.length}件あります（
      {cards.map((card, i) => (
        <span key={card.id}>
          {i > 0 && '、'}
          {/* New tab, so following the link doesn't throw away this draft. */}
          <Link
            to={`/decks/${card.deckId}/cards/${encodeURIComponent(card.id)}`}
            target="_blank"
            rel="noreferrer"
          >
            {cardMeaning(card)}
          </Link>
        </span>
      ))}
      ）。このまま重複カードとして保存することもできます。
    </p>
  );
}

export function CardEditPage() {
  const { deckId = '', cardId: cardIdParam = '' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const isNewRoute = useMatch({ path: '/decks/:deckId/cards/new', end: true });
  const cardId = cardIdParam ? decodeURIComponent(cardIdParam) : '';
  const isNew = Boolean(isNewRoute) || cardId === 'new' || !cardId;
  const vocabNew = searchParams.get('vocab') !== '0';
  const returnTo = safeReturnTo(searchParams.get('returnTo'));
  const backTo = returnTo ?? '/cards';

  const loadedCard = useLiveQuery(async () => {
    if (isNew || !cardId) return null;
    return (await db.cards.get(cardId)) ?? null;
  }, [cardId, isNew]);

  const [loading, setLoading] = useState(!isNew);
  const [kind, setKind] = useState<'vocabulary' | 'grammar'>(
    vocabNew ? 'vocabulary' : 'grammar',
  );
  const [vocab, setVocab] = useState<VocabularyCardContent>(defaultVocabulary);
  const [grammar, setGrammar] = useState<GrammarCardContent>(defaultGrammar);
  /** Controlled draft so incomplete `kanji=` lines are not dropped on each
   * keystroke — shared by both card kinds' Furigana field. */
  const [furiganaDraft, setFuriganaDraft] = useState('');
  const formRef = useRef<HTMLFormElement | null>(null);
  const firstFieldRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const [err, setErr] = useState<FormError | null>(null);
  const [imageUploadCount, setImageUploadCount] = useState(0);
  const isUploadingImages = imageUploadCount > 0;

  const [showDuplicatesModal, setShowDuplicatesModal] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [savingDuplicates, setSavingDuplicates] = useState(false);
  const [duplicatesErr, setDuplicatesErr] = useState<string | null>(null);

  const currentJapanese =
    kind === 'vocabulary' ? vocab.wordJa : grammar.construction;
  const normalizedCurrentJapanese = normalizeJapanese(currentJapanese);

  // useLiveQuery resolves asynchronously, so its result can still reflect a
  // previously-typed word for a render or two after the field itself has
  // moved on (e.g. cleared by resetNewCardForm() on save, or replaced by a
  // paste). Tagging each result with the word it was computed for lets the
  // read below detect and ignore a stale result rather than trusting
  // whatever the query last returned.
  const duplicateJapaneseCheck = useLiveQuery(async () => {
    if (!isNew || !normalizedCurrentJapanese) {
      return { forWord: normalizedCurrentJapanese, cards: [] as Card[] };
    }
    const cards = await db.cards.toArray();
    return {
      forWord: normalizedCurrentJapanese,
      cards: cards.filter(
        (card) =>
          normalizeJapanese(japaneseWordForCard(card)) ===
          normalizedCurrentJapanese,
      ),
    };
  }, [isNew, normalizedCurrentJapanese]);

  const duplicateJapaneseCards =
    duplicateJapaneseCheck?.forWord === normalizedCurrentJapanese
      ? duplicateJapaneseCheck.cards
      : undefined;

  // Runs automatically whenever an existing card's edit page opens (rather
  // than behind a manual "search" button), off a Dexie live query so it also
  // refreshes for free after a merge or a dismissal. Keyed off `loadedCard`
  // rather than the in-progress form fields — it reflects the saved card,
  // not each keystroke.
  const duplicateCard = isNew || loadedCard?.id !== cardId ? null : loadedCard;
  const { matches: duplicateMatches, dismissed: dismissedDuplicates } =
    useDuplicateCards(duplicateCard);

  const duplicateJapaneseWarning =
    isNew && normalizedCurrentJapanese && duplicateJapaneseCards?.length ? (
      <DuplicateJapaneseWarning
        cards={duplicateJapaneseCards}
        fieldName={kind === 'vocabulary' ? '日本語の単語' : '解答'}
      />
    ) : null;

  // Tracks which cardId the form has already been hydrated from, so that
  // live-query emissions caused by unrelated writes to this row (e.g. a
  // background sync pass rewriting the card) don't clobber in-progress edits.
  const hydratedCardIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (isNew) {
      setLoading(false);
      setErr(null);
      setFuriganaDraft('');
      hydratedCardIdRef.current = null;
      return;
    }
    if (loadedCard === undefined) {
      setLoading(true);
      return;
    }
    setLoading(false);
    if (!loadedCard || loadedCard.deckId !== deckId) {
      setErr({ field: null, message: 'カードが見つかりません。' });
      return;
    }
    setErr(null);
    if (hydratedCardIdRef.current === cardId) return;
    hydratedCardIdRef.current = cardId;
    setKind(loadedCard.kind);
    if (loadedCard.kind === 'vocabulary') {
      setVocab(loadedCard.content);
      setFuriganaDraft(readingsMapToText(loadedCard.content.readings ?? {}));
    } else {
      setGrammar({
        ...loadedCard.content,
        singleSided: isSingleSided(loadedCard.content),
      });
      setFuriganaDraft(readingsMapToText(loadedCard.content.readings));
    }
  }, [cardId, deckId, isNew, loadedCard]);

  function resetNewCardForm() {
    setVocab(defaultVocabulary());
    setGrammar(defaultGrammar());
    setFuriganaDraft('');
    formRef.current?.reset();
    firstFieldRef.current?.focus();
  }

  /**
   * Card-level fields the form neither shows nor can reconstruct. Every save
   * here is a whole-row `db.cards.put`, so anything left out of the literal
   * is silently wiped — carry them across from the stored card instead.
   */
  function preservedCardFields() {
    const stored = loadedCard?.id === cardId ? loadedCard : null;
    return { notDuplicateOf: stored?.notDuplicateOf, meta: stored?.meta };
  }

  function currentCardDraft(): Card {
    return kind === 'vocabulary'
      ? {
          ...preservedCardFields(),
          id: cardId,
          deckId,
          kind: 'vocabulary',
          content: finalizeVocabReading(vocab),
          updatedAt: Temporal.Now.instant().epochMilliseconds,
        }
      : {
          ...preservedCardFields(),
          id: cardId,
          deckId,
          kind: 'grammar',
          content: finalizeGrammarReading(grammar),
          updatedAt: Temporal.Now.instant().epochMilliseconds,
        };
  }

  // Clears the currently shown error once the field(s) it was about get
  // edited, rather than leaving it stuck until the next submit attempt.
  function clearFieldErr(...fields: FormErrorField[]) {
    setErr((prev) =>
      prev && fields.includes(prev.field as FormErrorField) ? null : prev,
    );
  }

  function inputClass(field: FormErrorField) {
    return err?.field === field ? 'input error' : 'input';
  }

  function onKindChange(nextKind: 'vocabulary' | 'grammar') {
    if (nextKind === kind) return;

    // On a new card the switch is usually a correction (the user started
    // typing before noticing the type), so every field stays where it is and
    // the shared furigana draft is left as typed. On an existing card it's a
    // deliberate conversion, so the content is remapped to fit the new type.
    if (isNew) {
      if (nextKind === 'vocabulary')
        setVocab(switchFormToVocabulary(grammar, vocab));
      else setGrammar(switchFormToGrammar(vocab, grammar));
      setKind(nextKind);
      return;
    }

    if (nextKind === 'vocabulary') {
      const nextVocab = vocabularyFromGrammarContent(grammar);
      setVocab(nextVocab);
      setFuriganaDraft(readingsMapToText(nextVocab.readings ?? {}));
      setKind('vocabulary');
      return;
    }

    const nextGrammar = grammarFromVocabularyContent(vocab);
    setGrammar(nextGrammar);
    setFuriganaDraft(readingsMapToText(nextGrammar.readings));
    setKind('grammar');
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    try {
      if (kind === 'vocabulary') {
        const finalVocab = finalizeVocabReading(vocab);
        const validationErr = validateVocabulary(finalVocab);
        if (validationErr) {
          setErr(validationErr);
          return;
        }
        if (isNew) {
          await createVocabularyCard(deckId, finalVocab);
          resetNewCardForm();
          return;
        } else {
          await saveCard(currentCardDraft());
        }
      } else {
        const normalizedGrammar = normalizeGrammarContent(
          finalizeGrammarReading(grammar),
        );
        const validationErr = validateGrammar(normalizedGrammar);
        if (validationErr) {
          setErr(validationErr);
          return;
        }
        if (isNew) {
          await createGrammarCard(deckId, normalizedGrammar);
          resetNewCardForm();
          return;
        } else {
          await saveCard({
            ...preservedCardFields(),
            id: cardId,
            deckId,
            kind: 'grammar',
            content: normalizedGrammar,
            updatedAt: Temporal.Now.instant().epochMilliseconds,
          });
        }
      }
      navigate(backTo);
    } catch (x) {
      setErr({
        field: null,
        message: x instanceof Error ? x.message : '保存に失敗しました。',
      });
    }
  }

  function onDeleteCard() {
    setConfirmingDelete(true);
  }

  async function onConfirmDeleteCard() {
    setConfirmingDelete(false);
    try {
      await deleteCard(cardId);
      navigate(backTo);
    } catch (x) {
      setErr({
        field: null,
        message: x instanceof Error ? x.message : '削除に失敗しました。',
      });
    }
  }

  async function onSaveDuplicates(changes: DuplicateChanges) {
    setDuplicatesErr(null);
    setSavingDuplicates(true);
    try {
      // Merging into the in-progress draft, not the stored card, so unsaved
      // edits aren't lost — and the merged fields land back in the form,
      // where concatenated text can be tidied before saving.
      const merged = await applyDuplicateVerdicts(currentCardDraft(), changes);
      if (changes.merge.length > 0) {
        if (merged.kind === 'vocabulary') {
          setVocab(merged.content);
          setFuriganaDraft(readingsMapToText(merged.content.readings ?? {}));
        } else {
          setGrammar(merged.content);
          setFuriganaDraft(readingsMapToText(merged.content.readings));
        }
      }
      setShowDuplicatesModal(false);
    } catch (x) {
      setDuplicatesErr(x instanceof Error ? x.message : '保存に失敗しました。');
    } finally {
      setSavingDuplicates(false);
    }
  }

  async function addImageFiles(files: File[]) {
    if (files.length === 0) return;

    setErr(null);
    setImageUploadCount((count) => count + files.length);
    const ids: string[] = [];
    try {
      for (const file of files) {
        ids.push(await saveImageBlob(file));
      }
    } catch (x) {
      setErr({
        field: null,
        message:
          x instanceof Error ? x.message : '画像のアップロードに失敗しました。',
      });
    } finally {
      setImageUploadCount((count) => Math.max(0, count - files.length));
    }

    if (ids.length === 0) return;

    if (kind === 'vocabulary') {
      setVocab((v) => ({ ...v, images: [...v.images, ...ids] }));
    } else {
      setGrammar((g) => ({ ...g, images: [...g.images, ...ids] }));
    }
  }

  async function onRemoveImage(id: string) {
    setErr(null);
    try {
      // Persist the removal immediately (like card deletion) rather than
      // deferring to Save — the blob is about to be deleted for good, so the
      // card must stop referencing it even if the user navigates away without
      // saving the rest of the form.
      if (kind === 'vocabulary') {
        const updated = {
          ...vocab,
          images: vocab.images.filter((imgId) => imgId !== id),
        };
        if (!isNew) {
          await saveCard({
            ...preservedCardFields(),
            id: cardId,
            deckId,
            kind: 'vocabulary',
            content: updated,
            updatedAt: Temporal.Now.instant().epochMilliseconds,
          });
        }
        setVocab(updated);
      } else {
        const updated = {
          ...grammar,
          images: grammar.images.filter((imgId) => imgId !== id),
        };
        if (!isNew) {
          await saveCard({
            ...preservedCardFields(),
            id: cardId,
            deckId,
            kind: 'grammar',
            content: updated,
            updatedAt: Temporal.Now.instant().epochMilliseconds,
          });
        }
        setGrammar(updated);
      }

      // Bulk import dedups identical images across notes, so this id may
      // still back a different card — only delete the blob once nothing else
      // points at it.
      if (!(await isMediaReferencedByOtherCards(id, cardId))) {
        await deleteImageBlob(id);
      }
    } catch (x) {
      setErr({
        field: null,
        message: x instanceof Error ? x.message : '画像の削除に失敗しました。',
      });
    }
  }

  async function onPickImage(files: FileList | null) {
    if (!files?.length) return;
    await addImageFiles(
      Array.from(files).filter((file) => file.type.startsWith('image/')),
    );
  }

  function onPaste(e: React.ClipboardEvent<HTMLFormElement>) {
    const files = imageFilesFromClipboard(e.clipboardData);
    if (files.length === 0) return;

    e.preventDefault();
    void addImageFiles(files);
  }

  if (loading) return <LoadingScreen />;

  return (
    <div className="page">
      <header className="header app-header">
        <PageHeading backTo={backTo} backLabel="戻る">
          {isNew ? '新規カード' : 'カード編集'}
        </PageHeading>
      </header>

      {!isNew && (
        <div className="toolbar card-edit-toolbar">
          {/* Nothing is shown while the check runs, or when it finds nothing:
              "no duplicates" is the normal case and isn't worth a line of
              chrome on every card. */}
          {(duplicateMatches.length > 0 || dismissedDuplicates.length > 0) && (
            <button
              type="button"
              className="btn secondary"
              onClick={() => {
                // Don't reopen onto a failure from an earlier visit.
                setDuplicatesErr(null);
                setShowDuplicatesModal(true);
              }}
            >
              重複カード見せる
            </button>
          )}
          <button
            type="button"
            className="btn primary pink"
            onClick={onDeleteCard}
          >
            削除
          </button>
        </div>
      )}

      {showDuplicatesModal && (
        <DuplicateCardsModal
          matches={duplicateMatches}
          dismissed={dismissedDuplicates}
          saving={savingDuplicates}
          error={duplicatesErr}
          onSave={(changes) => void onSaveDuplicates(changes)}
          onClose={() => setShowDuplicatesModal(false)}
        />
      )}

      {confirmingDelete && (
        <ConfirmModal
          message="このカードを削除してもよろしいですか？"
          onConfirm={onConfirmDeleteCard}
          onCancel={() => setConfirmingDelete(false)}
        />
      )}

      <form
        ref={formRef}
        onSubmit={onSubmit}
        onPaste={onPaste}
        className="panel stack card-edit-form"
        aria-label="カード編集フォーム"
        noValidate
      >
        <Switch
          legend="カードの種類"
          name="card-kind"
          value={kind}
          onChange={onKindChange}
          options={[
            { value: 'vocabulary', label: CARD_KIND_LABELS.vocabulary },
            { value: 'grammar', label: CARD_KIND_LABELS.grammar },
          ]}
        />

        {kind === 'vocabulary' ? (
          <>
            <AnswerInputs
              label="日本語で"
              renderPrimaryInput={(id) => (
                <input
                  id={id}
                  ref={firstFieldRef}
                  className={inputClass('wordJa')}
                  value={vocab.wordJa}
                  onChange={(e) => {
                    const wordJa = e.target.value;
                    const kanaOnly = isKanaOnly(wordJa);
                    const reading = kanaOnly ? undefined : vocab.reading;
                    const readingParts = kanaOnly ? {} : vocab.readingParts;
                    setVocab((v) => ({ ...v, wordJa, reading, readingParts }));
                    clearFieldErr('wordJa');
                  }}
                  required
                />
              )}
              alternates={vocab.alternateAnswers ?? []}
              onAlternatesChange={(alternateAnswers) =>
                setVocab((v) => ({ ...v, alternateAnswers }))
              }
              primaryMessages={
                <>
                  <FieldError err={err} field="wordJa" />
                  {duplicateJapaneseWarning}
                </>
              }
            />
            <label>
              意味
              <input
                className={inputClass('definitionsEn')}
                value={vocab.definitionsEn.join('; ')}
                onChange={(e) => {
                  setVocab({
                    ...vocab,
                    definitionsEn: e.target.value.split('; '),
                  });
                  clearFieldErr('definitionsEn');
                }}
              />
            </label>
            <FieldError err={err} field="definitionsEn" />
            <label>
              ひらがなで
              <input
                className={inputClass('reading')}
                aria-label="読み方"
                value={vocab.reading ?? ''}
                onChange={(e) => {
                  const reading = toReadingInput(e.target.value);
                  setVocab((v) => ({
                    ...v,
                    reading: reading || undefined,
                    readingParts: {},
                  }));
                  clearFieldErr('reading', 'definitionsEn');
                }}
              />
            </label>
            <FieldError err={err} field="reading" />
            <label>
              例文
              <textarea
                className="input"
                rows={3}
                value={vocab.exampleSentences.join('\n')}
                onChange={(e) =>
                  setVocab({
                    ...vocab,
                    exampleSentences: e.target.value.split('\n'),
                  })
                }
              />
            </label>
            <label>
              ふりがな
              <textarea
                className="input"
                rows={4}
                aria-label="ふりがな"
                value={furiganaDraft}
                onChange={(e) => {
                  const text = e.target.value;
                  setFuriganaDraft(text);
                  setVocab((v) => ({
                    ...v,
                    readings: parseReadingsMapText(text),
                  }));
                }}
              />
            </label>
            <button
              type="button"
              className="btn secondary align-end"
              aria-label="漢字入れる"
              onClick={() => {
                const next = addMissingKanjiLines(furiganaDraft, [
                  vocab.wordJa,
                  ...vocab.exampleSentences,
                ]);
                setFuriganaDraft(next);
                setVocab((v) => ({
                  ...v,
                  readings: parseReadingsMapText(next),
                }));
              }}
            >
              漢字入れる
            </button>
            <label>
              紛らわしい言葉
              <textarea
                className="input"
                rows={2}
                aria-label="紛らわしい言葉"
                value={(vocab.confusedWith ?? []).join('\n')}
                onChange={(e) =>
                  setVocab({
                    ...vocab,
                    confusedWith: e.target.value.split('\n'),
                  })
                }
              />
            </label>
            <fieldset className="plain">
              <legend>画像</legend>
              <ImagePreviewList
                imageIds={vocab.images}
                onRemove={onRemoveImage}
                onAdd={() => imageInputRef.current?.click()}
                onPasteImages={(files) => void addImageFiles(files)}
                onPasteFailed={(message) => setErr({ field: null, message })}
              />
            </fieldset>
          </>
        ) : (
          <>
            <label>
              問題文
              <input
                ref={firstFieldRef}
                className={inputClass('sentenceWithGap')}
                value={grammar.sentenceWithGap}
                onChange={(e) => {
                  setGrammar({
                    ...grammar,
                    sentenceWithGap: e.target.value,
                    gapMarker: detectGapMarker(e.target.value),
                  });
                  clearFieldErr('sentenceWithGap', 'construction');
                }}
              />
            </label>
            <FieldError err={err} field="sentenceWithGap" />
            <AnswerInputs
              label="答え"
              renderPrimaryInput={(id) => (
                <input
                  id={id}
                  className={inputClass('construction')}
                  value={grammar.construction}
                  onChange={(e) => {
                    setGrammar({ ...grammar, construction: e.target.value });
                    clearFieldErr('construction');
                  }}
                />
              )}
              alternates={grammar.alternateAnswers ?? []}
              onAlternatesChange={(alternateAnswers) =>
                setGrammar((g) => ({ ...g, alternateAnswers }))
              }
              primaryMessages={
                <>
                  <FieldError err={err} field="construction" />
                  {duplicateJapaneseWarning}
                </>
              }
            />
            <LabeledToggle
              legend="テスト"
              name="grammar-sides"
              value={grammar.singleSided ? 'one' : 'both'}
              onChange={(sides) =>
                setGrammar({ ...grammar, singleSided: sides === 'one' })
              }
              options={[
                { value: 'both', label: '両面' },
                { value: 'one', label: '片面' },
              ]}
            />
            <label>
              意味
              <input
                className="input"
                value={grammar.translationEn}
                onChange={(e) =>
                  setGrammar({ ...grammar, translationEn: e.target.value })
                }
              />
            </label>
            <label>
              ひらがなで
              <input
                className="input"
                aria-label="読み方"
                value={grammar.constructionReading ?? ''}
                onChange={(e) => {
                  const reading = toReadingInput(e.target.value);
                  setGrammar((g) => ({
                    ...g,
                    constructionReading: reading || undefined,
                    constructionReadingParts: {},
                  }));
                }}
              />
            </label>
            <label>
              ふりがな
              <textarea
                className="input"
                rows={4}
                aria-label="ふりがな"
                value={furiganaDraft}
                onChange={(e) => {
                  const text = e.target.value;
                  setFuriganaDraft(text);
                  setGrammar((g) => ({
                    ...g,
                    readings: parseReadingsMapText(text),
                  }));
                }}
              />
            </label>
            <button
              type="button"
              className="btn secondary align-end"
              aria-label="漢字入れる"
              onClick={() => {
                const next = addMissingKanjiLines(furiganaDraft, [
                  grammar.construction,
                  grammar.sentenceWithGap,
                ]);
                setFuriganaDraft(next);
                setGrammar((g) => ({
                  ...g,
                  readings: parseReadingsMapText(next),
                }));
              }}
            >
              漢字入れる
            </button>
            <label>
              紛らわしい言葉
              <textarea
                className="input"
                rows={2}
                aria-label="紛らわしい言葉"
                value={(grammar.confusedWith ?? []).join('\n')}
                onChange={(e) =>
                  setGrammar({
                    ...grammar,
                    confusedWith: e.target.value.split('\n'),
                  })
                }
              />
            </label>
            <fieldset className="plain">
              <legend>画像</legend>
              <ImagePreviewList
                imageIds={grammar.images}
                onRemove={onRemoveImage}
                onAdd={() => imageInputRef.current?.click()}
                onPasteImages={(files) => void addImageFiles(files)}
                onPasteFailed={(message) => setErr({ field: null, message })}
              />
            </fieldset>
          </>
        )}

        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => {
            void onPickImage(e.currentTarget.files);
            e.currentTarget.value = '';
          }}
        />

        {isUploadingImages && (
          <p className="muted small" aria-live="polite">
            {imageUploadCount === 1
              ? '画像を追加中…'
              : `${imageUploadCount}枚の画像を追加中…`}
          </p>
        )}
        {err?.field === null && <p className="error">{err.message}</p>}
        <button
          type="submit"
          className="btn primary blue align-end"
          disabled={isUploadingImages}
        >
          保存
        </button>
      </form>
    </div>
  );
}

/**
 * Live-convert what's typed into a ひらがなで field, the same way review's
 * reading answers are: romaji (and katakana) become hiragana as you type.
 */
function toReadingInput(value: string): string {
  return toHiragana(value, { IMEMode: true });
}

/** Fix a dangling IME "n" left at the end of the reading on save. */
function finalizeVocabReading(v: VocabularyCardContent): VocabularyCardContent {
  const withAnswers = {
    ...v,
    alternateAnswers: nonBlankAnswers(v.alternateAnswers, v.wordJa),
  };
  return v.reading
    ? { ...withAnswers, reading: finalizeReadingAnswer(v.reading) }
    : withAnswers;
}

function finalizeGrammarReading(g: GrammarCardContent): GrammarCardContent {
  const withAnswers = {
    ...g,
    alternateAnswers: nonBlankAnswers(g.alternateAnswers, g.construction),
  };
  return g.constructionReading
    ? {
        ...withAnswers,
        constructionReading: finalizeReadingAnswer(g.constructionReading),
      }
    : withAnswers;
}

/** Extra answers as saved: trimmed, without inputs left empty (added with +
 * but never filled in), repeats, or a copy of the main answer itself. */
function nonBlankAnswers(
  answers: string[] | undefined,
  primary: string,
): string[] {
  const main = primary.trim();
  return [
    ...new Set(
      (answers ?? []).map((a) => a.trim()).filter((a) => a && a !== main),
    ),
  ];
}

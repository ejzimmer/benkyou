import { useId, useState } from 'react';
import type { DueItem } from '../../services/review';
import { VocabMeaningPrompt } from './VocabMeaningPrompt';
import { VocabReadingPrompt } from './VocabReadingPrompt';
import { VocabWordFromCluePrompt } from './VocabWordFromCluePrompt';
import { GrammarConstructionPrompt } from './GrammarConstructionPrompt';
import { GrammarReadingPrompt } from './GrammarReadingPrompt';
import { GrammarMeaningPrompt } from './GrammarMeaningPrompt';

export type ReviewSessionPromptBodyProps = {
  item: DueItem;
  typed: string;
  onTypedChange: (value: string) => void;
  readingWarn: boolean;
  kanjiWarn: boolean;
  /** Typed answer contains Latin/English characters — a validation error,
   * not a graded mistake, for modes expecting a Japanese answer. */
  latinWarn?: boolean;
  /** Reading answer is wrong only because of a missed doubled "n" before a
   * vowel/や行 mora (e.g. typing "unei" instead of "unnei" for うんえい) —
   * a validation error, not a graded mistake. */
  nWarn?: boolean;
  /** Typed answer matches a word the card author flagged (`confusedWith`) as
   * easy to mix up with the actual answer — the matched word itself, so the
   * message can name it. A validation error, not a graded mistake. */
  confusedMatch?: string | null;
  /** Called when user presses Enter in a typing field */
  onTypedSubmit: () => void;
  /** Answer is visible — show the prompt only, not typing inputs or warnings */
  revealed?: boolean;
  /**
   * Which half of the two-column review layout to render: the clue/context
   * ("question") or the typing input and its warnings ("answer"). Most modes
   * have nothing for one side (e.g. oral modes have no typing input, and a
   * grammar card's inline gap keeps its input in the question sentence
   * itself) — those return null for that column.
   */
  column: 'question' | 'answer';
  /**
   * Bumped by the parent each time the prompt (re-)becomes the active side —
   * including returning to the same card/mode via "Undo answer" or "Undo last
   * judgement". The prompt/answer layers stay permanently mounted (so
   * revealing the answer never resizes the card), so `focusKey` alone
   * (card id + mode, unchanged across an undo) can't retrigger
   * TypingAnswerInput's autofocus effect. Folding this into `focusKey` does.
   */
  promptFocusToken?: number;
  /**
   * Bumped when focus alone has to come back to the prompt without the
   * prompt itself restarting — closing the duplicate modal, which hands
   * focus back to the badge that opened it. Kept separate from
   * `promptFocusToken` because that one also means "start this prompt
   * over", which collapses the hint disclosure; a focus restoration must
   * not close a disclosure the user just opened.
   */
  promptRefocusToken?: number;
};

export function ReviewSessionPromptBody({
  item,
  typed,
  onTypedChange,
  readingWarn,
  kanjiWarn,
  latinWarn = false,
  nWarn = false,
  confusedMatch = null,
  onTypedSubmit,
  revealed = false,
  column,
  promptFocusToken = 0,
  promptRefocusToken = 0,
}: ReviewSessionPromptBodyProps) {
  const { card, modeId: m } = item;
  /** Identifies the prompt itself — changes only when it (re-)starts. */
  const promptKey = `${card.id}:${m}:${promptFocusToken}`;
  const focusKey = `${promptKey}:${promptRefocusToken}`;

  // Shared open/closed state for the "show meaning/examples/images" disclosure
  // used by both reading-quiz modes below. Reset whenever the prompt changes
  // (new card, mode, or a return via undo) since this component instance can
  // be reused across cards rather than remounted.
  const [extrasOpenFor, setExtrasOpenFor] = useState<string | null>(null);
  const extrasContentId = useId();
  const extrasOpen = extrasOpenFor === promptKey;

  const extras = {
    open: extrasOpen,
    toggle: () => setExtrasOpenFor(extrasOpen ? null : promptKey),
    contentId: extrasContentId,
  };
  const modeProps = {
    column,
    typed,
    onTypedChange,
    readingWarn,
    kanjiWarn,
    latinWarn,
    nWarn,
    confusedMatch,
    onTypedSubmit,
    revealed,
    focusKey,
    extras,
  };

  if (m === 'vocab_oral_en' && card.kind === 'vocabulary') {
    return <VocabMeaningPrompt card={card} {...modeProps} />;
  }
  if (m === 'vocab_type_reading' && card.kind === 'vocabulary') {
    return <VocabReadingPrompt card={card} {...modeProps} />;
  }
  if (m === 'vocab_type_word_from_clue' && card.kind === 'vocabulary') {
    return <VocabWordFromCluePrompt card={card} {...modeProps} />;
  }
  if (m === 'grammar_type_construction' && card.kind === 'grammar') {
    return <GrammarConstructionPrompt card={card} {...modeProps} />;
  }
  if (m === 'grammar_type_reading' && card.kind === 'grammar') {
    return <GrammarReadingPrompt card={card} {...modeProps} />;
  }
  if (m === 'grammar_oral_meaning' && card.kind === 'grammar') {
    return <GrammarMeaningPrompt card={card} {...modeProps} />;
  }

  if (column === 'answer') return null;
  return (
    <p className="muted small">Unsupported review mode for this card type.</p>
  );
}

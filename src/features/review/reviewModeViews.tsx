import type { ComponentType, ReactNode } from 'react';
import type { Card, ReviewModeId } from '../../domain/types';
import { countGaps } from '../../domain/grammarGaps';
import { getQuizzedReadingSegments } from './reviewFlowHelpers';
import { VocabMeaningQuestion } from './VocabMeaningQuestion';
import { VocabReadingQuestion } from './VocabReadingQuestion';
import { VocabWordFromClueQuestion } from './VocabWordFromClueQuestion';
import { VocabWordFromClueAnswerInput } from './VocabWordFromClueAnswerInput';
import { VocabWordFromClueAnswer } from './VocabWordFromClueAnswer';
import { GrammarConstructionQuestion } from './GrammarConstructionQuestion';
import { GrammarConstructionAnswerInput } from './GrammarConstructionAnswerInput';
import { GrammarConstructionAnswer } from './GrammarConstructionAnswer';
import { GrammarReadingQuestion } from './GrammarReadingQuestion';
import { GrammarMeaningQuestion } from './GrammarMeaningQuestion';
import { ReadingAnswerInput } from './ReadingAnswerInput';
import { ReadingAnswer } from './ReadingAnswer';
import { OralAnswer } from './OralAnswer';
import type {
  AnswerInputProps,
  AnswerInputSlotProps,
  AnswerProps,
  AnswerSlotProps,
  GrammarCard,
  QuestionProps,
  QuestionSlotProps,
  VocabularyCard,
} from './reviewModeViewProps';

type ReviewModeDefinition<C extends Card> = {
  Question: ComponentType<QuestionProps<C>>;
  /** Shown beside the question until the answer is revealed. Oral modes
   * have none: the answer is said aloud. */
  AnswerInput?: ComponentType<AnswerInputProps<C>>;
  Answer: ComponentType<AnswerProps<C>>;
  /** The learner answers on the question side: aloud, or in the
   * sentence's own gap. The "show answer" button goes there too. */
  answersOnQuestionSide: boolean;
  /** Whether the answer has several comma-separated parts, so a comma in
   * it is content, not punctuation. */
  hasMultiPartAnswer?: (card: C) => boolean;
};

function hasSplitReading(card: Card): boolean {
  return Boolean(getQuizzedReadingSegments(card));
}

const VOCABULARY_MODES: Partial<
  Record<ReviewModeId, ReviewModeDefinition<VocabularyCard>>
> = {
  vocab_oral_en: {
    Question: VocabMeaningQuestion,
    Answer: OralAnswer,
    answersOnQuestionSide: true,
  },
  vocab_type_reading: {
    Question: VocabReadingQuestion,
    AnswerInput: ReadingAnswerInput,
    Answer: ReadingAnswer,
    answersOnQuestionSide: false,
    hasMultiPartAnswer: hasSplitReading,
  },
  vocab_type_word_from_clue: {
    Question: VocabWordFromClueQuestion,
    AnswerInput: VocabWordFromClueAnswerInput,
    Answer: VocabWordFromClueAnswer,
    answersOnQuestionSide: false,
  },
};

const GRAMMAR_MODES: Partial<
  Record<ReviewModeId, ReviewModeDefinition<GrammarCard>>
> = {
  grammar_type_construction: {
    Question: GrammarConstructionQuestion,
    AnswerInput: GrammarConstructionAnswerInput,
    Answer: GrammarConstructionAnswer,
    answersOnQuestionSide: true,
    hasMultiPartAnswer: (card) =>
      countGaps(card.content.sentenceWithGap, card.content.gapMarker) > 1,
  },
  grammar_type_reading: {
    Question: GrammarReadingQuestion,
    AnswerInput: ReadingAnswerInput,
    Answer: ReadingAnswer,
    answersOnQuestionSide: false,
    hasMultiPartAnswer: hasSplitReading,
  },
  grammar_oral_meaning: {
    Question: GrammarMeaningQuestion,
    Answer: OralAnswer,
    answersOnQuestionSide: true,
  },
};

/** How one card is reviewed in one mode. */
export type ReviewModeView = {
  renderQuestion: (props: QuestionSlotProps) => ReactNode;
  renderAnswerInput: (props: AnswerInputSlotProps) => ReactNode;
  renderAnswer: (props: AnswerSlotProps) => ReactNode;
  answersOnQuestionSide: boolean;
  hasMultiPartAnswer: boolean;
};

/** Null when the mode isn't one of the card's kind. */
export function getReviewModeView(
  card: Card,
  modeId: ReviewModeId,
): ReviewModeView | null {
  if (card.kind === 'vocabulary') {
    const definition = VOCABULARY_MODES[modeId];
    return definition ? bindReviewModeView(definition, card) : null;
  }
  const definition = GRAMMAR_MODES[modeId];
  return definition ? bindReviewModeView(definition, card) : null;
}

function bindReviewModeView<C extends Card>(
  {
    Question,
    AnswerInput,
    Answer,
    answersOnQuestionSide,
    hasMultiPartAnswer,
  }: ReviewModeDefinition<C>,
  card: C,
): ReviewModeView {
  return {
    renderQuestion: (props) => <Question card={card} {...props} />,
    renderAnswerInput: (props) =>
      AnswerInput ? <AnswerInput card={card} {...props} /> : null,
    renderAnswer: (props) => <Answer card={card} {...props} />,
    answersOnQuestionSide,
    hasMultiPartAnswer: hasMultiPartAnswer?.(card) ?? false,
  };
}

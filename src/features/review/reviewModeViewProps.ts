import type { Card } from '../../domain/types';
import type { AnswerWarning } from './findAnswerWarning';
import type { PromptExtrasState } from './PromptExtrasState';

export type VocabularyCard = Extract<Card, { kind: 'vocabulary' }>;
export type GrammarCard = Extract<Card, { kind: 'grammar' }>;

export type QuestionSlotProps = {
  typed: string;
  onTypedChange: (value: string) => void;
  onTypedSubmit: () => void;
  revealed: boolean;
  focusKey: string;
  extras: PromptExtrasState;
};

export type AnswerInputSlotProps = {
  typed: string;
  onTypedChange: (value: string) => void;
  warning: AnswerWarning | null;
  onTypedSubmit: () => void;
  focusKey: string;
};

export type AnswerSlotProps = {
  typed: string;
  /** The correct answer as it should be shown, in the form the learner used. */
  expected: string;
  answeredCorrectly: boolean;
};

export type QuestionProps<C extends Card> = QuestionSlotProps & { card: C };
export type AnswerInputProps<C extends Card> = AnswerInputSlotProps & {
  card: C;
};
export type AnswerProps<C extends Card> = AnswerSlotProps & { card: C };

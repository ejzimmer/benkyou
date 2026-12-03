import type { Card } from '../../domain/types';
import type { PromptExtrasState } from './PromptExtrasState';

/** What every review mode's prompt receives from `ReviewSessionPromptBody`. */
export type PromptModeProps<Kind extends Card['kind']> = {
  card: Extract<Card, { kind: Kind }>;
  column: 'question' | 'answer';
  typed: string;
  onTypedChange: (value: string) => void;
  readingWarn: boolean;
  kanjiWarn: boolean;
  latinWarn: boolean;
  nWarn: boolean;
  confusedMatch: string | null;
  onTypedSubmit: () => void;
  revealed: boolean;
  focusKey: string;
  extras: PromptExtrasState;
};

import type { DueItem } from '../../services/review';
import type { AnswerWarning } from './findAnswerWarning';
import { getReviewModeView } from './reviewModeViews';
import { getPromptFocusKey } from './promptKeys';

export type ReviewAnswerInputProps = {
  item: DueItem;
  typed: string;
  onTypedChange: (value: string) => void;
  /** Why the typed answer can't be submitted yet, if it can't. */
  warning?: AnswerWarning | null;
  onTypedSubmit: () => void;
  /** See `ReviewQuestionProps`. */
  promptFocusToken?: number;
  promptRefocusToken?: number;
};

export function ReviewAnswerInput({
  item,
  typed,
  onTypedChange,
  warning = null,
  onTypedSubmit,
  promptFocusToken = 0,
  promptRefocusToken = 0,
}: ReviewAnswerInputProps) {
  const view = getReviewModeView(item.card, item.modeId);
  return (
    view?.renderAnswerInput({
      typed,
      onTypedChange,
      warning,
      onTypedSubmit,
      focusKey: getPromptFocusKey(item, promptFocusToken, promptRefocusToken),
    }) ?? null
  );
}

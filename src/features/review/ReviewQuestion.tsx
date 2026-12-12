import { useId, useState } from 'react';
import type { DueItem } from '../../services/review';
import { getReviewModeView } from './reviewModeViews';
import { getPromptFocusKey, getPromptKey } from './promptKeys';

export type ReviewQuestionProps = {
  item: DueItem;
  typed: string;
  onTypedChange: (value: string) => void;
  onTypedSubmit: () => void;
  revealed?: boolean;
  /**
   * Bumped each time the prompt (re-)becomes the active side, including a
   * return to the same card and mode through an undo. The prompt stays
   * mounted, so this is what restarts it: its input takes focus again and
   * its hint disclosure closes.
   */
  promptFocusToken?: number;
  /**
   * Bumped when focus alone has to come back to the prompt, such as when the
   * duplicate modal closes. Unlike `promptFocusToken`, it leaves a hint
   * disclosure the learner opened alone.
   */
  promptRefocusToken?: number;
};

export function ReviewQuestion({
  item,
  typed,
  onTypedChange,
  onTypedSubmit,
  revealed = false,
  promptFocusToken = 0,
  promptRefocusToken = 0,
}: ReviewQuestionProps) {
  const promptKey = getPromptKey(item, promptFocusToken);
  const [extrasOpenFor, setExtrasOpenFor] = useState<string | null>(null);
  const extrasContentId = useId();
  const extrasOpen = extrasOpenFor === promptKey;

  const view = getReviewModeView(item.card, item.modeId);
  if (!view) {
    return (
      <p className="muted small">Unsupported review mode for this card type.</p>
    );
  }
  return view.renderQuestion({
    typed,
    onTypedChange,
    onTypedSubmit,
    revealed,
    focusKey: getPromptFocusKey(item, promptFocusToken, promptRefocusToken),
    extras: {
      open: extrasOpen,
      toggle: () => setExtrasOpenFor(extrasOpen ? null : promptKey),
      contentId: extrasContentId,
    },
  });
}

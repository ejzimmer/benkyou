import { AnswerWarningMessage } from './AnswerWarningMessage';
import type { AnswerInputSlotProps } from './reviewModeViewProps';

/** The gap's inputs sit in the question's sentence, so this side only has
 * the warning to show. */
export function GrammarConstructionAnswerInput({
  warning,
}: AnswerInputSlotProps) {
  return (
    <div className="stack">
      <AnswerWarningMessage warning={warning} />
    </div>
  );
}

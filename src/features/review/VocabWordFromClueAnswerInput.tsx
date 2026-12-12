import { TypingAnswerInput } from './TypingAnswerInput';
import { AnswerWarningMessage } from './AnswerWarningMessage';
import type { AnswerInputSlotProps } from './reviewModeViewProps';
import './VocabWordFromClueAnswerInput.css';

export function VocabWordFromClueAnswerInput({
  typed,
  onTypedChange,
  warning,
  onTypedSubmit,
  focusKey,
}: AnswerInputSlotProps) {
  return (
    <div className="stack word-from-clue-input">
      <div className="answer-input-anchor">
        <label>
          <span className="input-label-text">日本語で</span>
          <TypingAnswerInput
            value={typed}
            onChange={onTypedChange}
            onSubmit={onTypedSubmit}
            focusKey={focusKey}
          />
        </label>
        <AnswerWarningMessage warning={warning} />
      </div>
    </div>
  );
}

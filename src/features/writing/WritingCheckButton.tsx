import { CheckIcon } from '../../ui/CheckIcon';
import { SpellCheckIcon } from '../../ui/SpellCheckIcon';
import type { WritingCheckState } from './useWritingHints';
import './WritingCheckButton.css';

type WritingCheckButtonProps = {
  checkState: WritingCheckState;
  hintCount: number;
  onCheck: () => void;
};

export function WritingCheckButton({
  checkState,
  hintCount,
  onCheck,
}: WritingCheckButtonProps) {
  const foundNothing = checkState === 'checked' && hintCount === 0;
  const label = foundNothing
    ? 'Checked: nothing found'
    : 'Check spelling and grammar';

  return (
    <button
      type="button"
      className="writing-check-button"
      aria-label={label}
      title={label}
      aria-busy={checkState === 'checking'}
      data-found-nothing={foundNothing}
      onClick={onCheck}
    >
      {foundNothing ? (
        <CheckIcon className="writing-check-icon" />
      ) : (
        <SpellCheckIcon className="writing-check-icon" />
      )}
    </button>
  );
}

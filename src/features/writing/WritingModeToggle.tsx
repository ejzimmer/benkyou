import { CorrectIcon } from '../../ui/CorrectIcon';
import { PencilIcon } from '../../ui/PencilIcon';
import './WritingModeToggle.css';

type WritingModeToggleProps = {
  isCorrecting: boolean;
  onChange: (isCorrecting: boolean) => void;
};

export function WritingModeToggle({
  isCorrecting,
  onChange,
}: WritingModeToggleProps) {
  return (
    <div className="writing-mode-toggle" role="group" aria-label="Mode">
      <button
        type="button"
        aria-label="Write"
        title="Write"
        aria-pressed={!isCorrecting}
        onClick={() => onChange(false)}
      >
        <PencilIcon className="writing-mode-icon" />
      </button>
      <button
        type="button"
        aria-label="Correct"
        title="Correct"
        aria-pressed={isCorrecting}
        onClick={() => onChange(true)}
      >
        <CorrectIcon className="writing-mode-icon" />
      </button>
    </div>
  );
}

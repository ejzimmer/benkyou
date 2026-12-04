import { ChevronDownIcon } from '../../ui/ChevronDownIcon';
import type { PromptExtrasState } from './PromptExtrasState';
import './PromptExtrasToggle.css';

export function PromptExtrasToggle({
  extras,
  label,
}: {
  extras: PromptExtrasState;
  label: string;
}) {
  return (
    <button
      type="button"
      className="prompt-extras-toggle"
      aria-expanded={extras.open}
      aria-controls={extras.contentId}
      onClick={extras.toggle}
    >
      <ChevronDownIcon
        className={`prompt-extras-chevron${extras.open ? ' is-open' : ''}`}
      />
      <span className="sr-only">{label}</span>
    </button>
  );
}

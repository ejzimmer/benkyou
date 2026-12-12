import { useEffect, useRef } from 'react';
import { InfinityIcon } from '../../ui/InfinityIcon';
import type { WritingTimerLength } from './useWritingTimer';
import './DurationPicker.css';

const MINUTE_CHOICES = [5, 10, 15, 20];

type DurationPickerProps = {
  chosenLength: WritingTimerLength;
  onChoose: (length: WritingTimerLength) => void;
  onClose: () => void;
};

export function DurationPicker({
  chosenLength,
  onChoose,
  onClose,
}: DurationPickerProps) {
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function closeOnOutsidePress(event: PointerEvent) {
      const timer = pickerRef.current?.closest('.writing-timer');
      if (!timer?.contains(event.target as Node)) onClose();
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('pointerdown', closeOnOutsidePress);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePress);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [onClose]);

  return (
    <div
      ref={pickerRef}
      className="duration-picker"
      role="group"
      aria-label="Timer length"
    >
      {MINUTE_CHOICES.map((minutes) => (
        <button
          key={minutes}
          type="button"
          aria-pressed={chosenLength?.total('minutes') === minutes}
          aria-label={`${minutes} minutes`}
          onClick={() => onChoose(Temporal.Duration.from({ minutes }))}
        >
          {minutes}
        </button>
      ))}
      <button
        type="button"
        aria-pressed={chosenLength === null}
        aria-label="No time limit"
        title="No time limit"
        onClick={() => onChoose(null)}
      >
        <InfinityIcon className="duration-picker-icon" />
      </button>
    </div>
  );
}

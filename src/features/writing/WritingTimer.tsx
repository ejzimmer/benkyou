import { useCallback, useId, useState } from 'react';
import { CheckIcon } from '../../ui/CheckIcon';
import { PauseIcon } from '../../ui/PauseIcon';
import { PlayIcon } from '../../ui/PlayIcon';
import { DurationPicker } from './DurationPicker';
import { formatTimerDuration } from './formatTimerDuration';
import { TimerRing } from './TimerRing';
import { useHoverOrLongPress } from './useHoverOrLongPress';
import { useStoredTimerLength } from './useStoredTimerLength';
import {
  useWritingTimer,
  type WritingTimer as WritingTimerState,
  type WritingTimerLength,
} from './useWritingTimer';
import './WritingTimer.css';

type WritingTimerProps = {
  date: Temporal.PlainDate;
  /** Called when a session with a time limit runs to its end. */
  onTimeUp: () => void;
};

const BUTTON_LABELS = {
  idle: 'Start timer',
  running: 'Pause',
  paused: 'Resume',
  finished: 'Start timer',
} as const;

function measureRingFilled(timer: WritingTimerState): number {
  if (timer.status === 'idle') return 0;
  if (timer.status === 'finished' || timer.length === null) return 1;
  return 1 - timer.elapsed.total('seconds') / timer.length.total('seconds');
}

function describeTimeShown(timer: WritingTimerState): string {
  if (timer.length === null) return formatTimerDuration(timer.elapsed);
  return formatTimerDuration(timer.length.subtract(timer.elapsed));
}

export function WritingTimer({ date, onTimeUp }: WritingTimerProps) {
  const timer = useWritingTimer(date, onTimeUp);
  const [storedLength, storeTimerLength] = useStoredTimerLength();
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const tooltip = useHoverOrLongPress();
  const tooltipId = useId();
  const showsTime = timer.status === 'running' || timer.status === 'paused';
  const closePicker = useCallback(() => setIsPickerOpen(false), []);

  function startTimer(length: WritingTimerLength) {
    storeTimerLength(length);
    setIsPickerOpen(false);
    timer.start(length);
  }

  function pressTimerButton() {
    if (tooltip.wasLongPress()) return;
    if (timer.status === 'running') timer.pause();
    else if (timer.status === 'paused') timer.resume();
    else setIsPickerOpen((isOpen) => !isOpen);
  }

  return (
    <div className="writing-timer" data-status={timer.status}>
      {isPickerOpen && (
        <DurationPicker
          chosenLength={storedLength}
          onChoose={startTimer}
          onClose={closePicker}
        />
      )}
      <button
        type="button"
        className="writing-timer-button"
        aria-label={BUTTON_LABELS[timer.status]}
        aria-describedby={showsTime ? tooltipId : undefined}
        aria-expanded={showsTime ? undefined : isPickerOpen}
        onClick={pressTimerButton}
        {...tooltip.handlers}
      >
        <TimerRing filled={measureRingFilled(timer)} />
        {timer.status === 'running' && <PauseIcon className="timer-icon" />}
        {timer.status === 'paused' && <PlayIcon className="timer-icon" />}
        {timer.status === 'idle' && <PlayIcon className="timer-icon" />}
        {timer.status === 'finished' && <CheckIcon className="timer-icon" />}
      </button>
      {showsTime && (
        <span
          id={tooltipId}
          role="tooltip"
          className="writing-timer-tooltip"
          data-shown={tooltip.isShown}
        >
          {describeTimeShown(timer)}
        </span>
      )}
    </div>
  );
}

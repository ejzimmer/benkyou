import { useState } from 'react';
import { HistoryIcon } from '../../ui/HistoryIcon';
import { TagIcon } from '../../ui/TagIcon';
import { StampStrip } from './StampStrip';
import { JournalWritingTaskDone } from './JournalWritingTaskDone';
import { WritingTimer } from './WritingTimer';
import './HabitBar.css';

type HabitBarProps = {
  today: Temporal.PlainDate;
  pastDateOpened: Temporal.PlainDate | null;
  onOpenDay: (date: Temporal.PlainDate) => void;
  onOpenHistory: () => void;
  onOpenCorrections: () => void;
};

export function HabitBar({
  today,
  pastDateOpened,
  onOpenDay,
  onOpenHistory,
  onOpenCorrections,
}: HabitBarProps) {
  const [timeRanOutOn, setTimeRanOutOn] = useState<Temporal.PlainDate | null>(
    null,
  );

  return (
    <section className="habit-bar">
      <StampStrip
        today={today}
        pastDateOpened={pastDateOpened}
        onOpenDay={onOpenDay}
      />
      <WritingTimer
        key={today.toString()}
        date={today}
        onTimeUp={() => setTimeRanOutOn(today)}
      />
      {timeRanOutOn && <JournalWritingTaskDone date={timeRanOutOn} />}
      <button
        type="button"
        className="habit-bar-button"
        aria-label="Past writing"
        title="Past writing"
        onClick={onOpenHistory}
      >
        <HistoryIcon className="habit-bar-button-icon" />
      </button>
      <button
        type="button"
        className="habit-bar-button"
        aria-label="Corrections"
        title="Corrections"
        onClick={onOpenCorrections}
      >
        <TagIcon className="habit-bar-button-icon" />
      </button>
    </section>
  );
}

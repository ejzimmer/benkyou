import type { Ref } from 'react';
import { ChevronLeftIcon } from '../../ui/ChevronLeftIcon';
import { ChevronRightIcon } from '../../ui/ChevronRightIcon';
import { CloseIcon } from '../../ui/CloseIcon';
import { EntryList } from './EntryList';
import { StampCalendar } from './StampCalendar';
import { useWritingEntries } from './useWritingEntries';
import './HistoryPanel.css';

type HistoryPanelProps = {
  ref: Ref<HTMLDialogElement>;
  today: Temporal.PlainDate;
  pastDateOpened: Temporal.PlainDate | null;
  month: Temporal.PlainYearMonth;
  onChangeMonth: (month: Temporal.PlainYearMonth) => void;
  onOpenDay: (date: Temporal.PlainDate) => void;
  onClose: () => void;
};

export function HistoryPanel({
  ref,
  today,
  pastDateOpened,
  month,
  onChangeMonth,
  onOpenDay,
  onClose,
}: HistoryPanelProps) {
  const entries = useWritingEntries(
    month.toPlainDate({ day: 1 }),
    month.toPlainDate({ day: month.daysInMonth }),
  );
  const isCurrentMonth = month.equals(today.toPlainYearMonth());

  return (
    <dialog
      ref={ref}
      className="history-panel"
      aria-label="Past writing"
      closedby="any"
    >
      <header>
        <button
          type="button"
          aria-label="Previous month"
          title="Previous month"
          onClick={() => onChangeMonth(month.subtract({ months: 1 }))}
        >
          <ChevronLeftIcon className="history-panel-icon" />
        </button>
        <h2>
          {month.year}年{month.month}月
        </h2>
        <button
          type="button"
          aria-label="Next month"
          title="Next month"
          disabled={isCurrentMonth}
          onClick={() => onChangeMonth(month.add({ months: 1 }))}
        >
          <ChevronRightIcon className="history-panel-icon" />
        </button>
        <button
          type="button"
          className="history-panel-close"
          aria-label="Close"
          title="Close"
          onClick={onClose}
        >
          <CloseIcon className="history-panel-icon" />
        </button>
      </header>
      <StampCalendar
        month={month}
        entries={entries}
        today={today}
        pastDateOpened={pastDateOpened}
        onOpenDay={onOpenDay}
      />
      <EntryList
        entries={entries}
        pastDateOpened={pastDateOpened}
        onOpenDay={onOpenDay}
      />
    </dialog>
  );
}

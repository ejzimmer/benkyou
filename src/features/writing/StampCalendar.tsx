import type { CSSProperties } from 'react';
import type { WritingEntry } from '../../domain/writing';
import { findStreakLinks } from './findStreakLinks';
import { StampCell } from './StampCell';
import './StampCalendar.css';

const WEEKDAY_NAMES = ['月', '火', '水', '木', '金', '土', '日'];

type StampCalendarProps = {
  month: Temporal.PlainYearMonth;
  entries: Map<string, WritingEntry>;
  today: Temporal.PlainDate;
  pastDateOpened: Temporal.PlainDate | null;
  onOpenDay: (date: Temporal.PlainDate) => void;
};

export function StampCalendar({
  month,
  entries,
  today,
  pastDateOpened,
  onOpenDay,
}: StampCalendarProps) {
  const firstDate = month.toPlainDate({ day: 1 });
  const dates = Array.from({ length: month.daysInMonth }, (_, index) =>
    firstDate.add({ days: index }),
  );

  return (
    <div className="stamp-calendar">
      <ol className="stamp-calendar-weekdays" aria-hidden="true">
        {WEEKDAY_NAMES.map((name) => (
          <li key={name}>{name}</li>
        ))}
      </ol>
      <ol
        className="stamp-calendar-days"
        aria-label="Days"
        style={{ '--first-weekday': firstDate.dayOfWeek } as CSSProperties}
      >
        {dates.map((date) => {
          const streakLinks = findStreakLinks(date, entries, today);
          return (
            <StampCell
              key={date.toString()}
              date={date}
              entry={entries.get(date.toString())}
              today={today}
              streakLinks={{
                joinsPrevious:
                  streakLinks.joinsPrevious &&
                  date.dayOfWeek !== 1 &&
                  date.day !== 1,
                joinsNext:
                  streakLinks.joinsNext &&
                  date.dayOfWeek !== 7 &&
                  date.day !== month.daysInMonth,
              }}
              showsDateNumber
              isOpened={pastDateOpened?.equals(date) ?? false}
              onOpenDay={onOpenDay}
            />
          );
        })}
      </ol>
    </div>
  );
}

import { isDayWritten, type WritingEntry } from '../../domain/writing';

export type StreakLinks = { joinsPrevious: boolean; joinsNext: boolean };

/** Whether each day's stamp is joined to the day before and after it by a
 *  streak band. Today joins the streak it would extend before it's written. */
export function findStreakLinks(
  date: Temporal.PlainDate,
  entries: Map<string, WritingEntry>,
  today: Temporal.PlainDate,
): StreakLinks {
  const isWritten = (day: Temporal.PlainDate) =>
    isDayWritten(entries.get(day.toString()));
  const extendsStreak = (day: Temporal.PlainDate) =>
    isWritten(day) || day.equals(today);
  const previous = date.subtract({ days: 1 });
  const next = date.add({ days: 1 });
  return {
    joinsPrevious: extendsStreak(date) && isWritten(previous),
    joinsNext: isWritten(date) && extendsStreak(next),
  };
}

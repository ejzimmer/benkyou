/** Where journal keeps its calendar: trips are calendar tasks in the ✈️ category. */
export const CALENDAR_PATH = 'today/暦';
const TRAVEL_CATEGORY = '✈️';

export type CalendarTask = {
  category: string;
  dueDate: string;
  endDate?: string;
};

/** Journal saves a one-day trip with an empty or missing end date. */
export function isTravellingOn(
  calendarTasks: CalendarTask[],
  day: Temporal.PlainDate,
) {
  return calendarTasks.some(
    ({ category, dueDate, endDate }) =>
      category === TRAVEL_CATEGORY &&
      Temporal.PlainDate.compare(dueDate, day) <= 0 &&
      Temporal.PlainDate.compare(endDate || dueDate, day) >= 0,
  );
}

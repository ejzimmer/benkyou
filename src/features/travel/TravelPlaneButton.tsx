import { getJournalStorage } from '../media/journalStorage';
import { FlightDownloadButton } from './FlightDownloadButton';
import {
  CALENDAR_PATH,
  isTravellingOn,
  type CalendarTask,
} from './travelCalendar';

/** Shown on days journal's calendar has a trip. */
export function TravelPlaneButton() {
  const { value: calendarTasks } =
    getJournalStorage().context.useValue<Record<string, CalendarTask>>(
      CALENDAR_PATH,
    );
  const isTravelling = isTravellingOn(
    Object.values(calendarTasks ?? {}),
    Temporal.Now.plainDateISO(),
  );

  return isTravelling ? <FlightDownloadButton /> : null;
}

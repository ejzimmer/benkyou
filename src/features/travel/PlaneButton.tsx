import { TravelPlaneButton } from './TravelPlaneButton';
import { useCanReadJournalCalendar } from './useCanReadJournalCalendar';

export function PlaneButton() {
  const canReadCalendar = useCanReadJournalCalendar();
  return canReadCalendar ? <TravelPlaneButton /> : null;
}

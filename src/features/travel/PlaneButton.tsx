import { useCanReadJournal } from '../media/useCanReadJournal';
import { TravelPlaneButton } from './TravelPlaneButton';

export function PlaneButton() {
  const canReadCalendar = useCanReadJournal();
  return canReadCalendar ? <TravelPlaneButton /> : null;
}

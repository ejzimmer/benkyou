import { useLiveQuery } from 'dexie-react-hooks';
import {
  loadAllWritingCorrections,
  type DatedWritingCorrection,
} from '../../services/writing';

const NO_CORRECTIONS: DatedWritingCorrection[] = [];

/** Every correction on every day, newest day first. Empty until loaded. */
export function useAllWritingCorrections(): DatedWritingCorrection[] {
  return useLiveQuery(loadAllWritingCorrections, []) ?? NO_CORRECTIONS;
}

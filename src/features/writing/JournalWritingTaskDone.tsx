import { useCanReadJournal } from '../media/useCanReadJournal';
import { MarkWritingTaskDone } from './MarkWritingTaskDone';

type JournalWritingTaskDoneProps = {
  date: Temporal.PlainDate;
};

/** Makes sure journal's 作文 weekly task counts `date` as done, once signed in
 *  to journal. */
export function JournalWritingTaskDone({ date }: JournalWritingTaskDoneProps) {
  const canReadJournal = useCanReadJournal();
  return canReadJournal ? <MarkWritingTaskDone date={date} /> : null;
}

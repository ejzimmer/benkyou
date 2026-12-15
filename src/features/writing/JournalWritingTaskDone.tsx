import { useEffect } from 'react';
import { getJournalStorage } from '../media/journalStorage';
import { useCanReadJournal } from '../media/useCanReadJournal';
import {
  markWritingTaskDone,
  WEEKLY_TASKS_PATH,
  type WeeklyTask,
} from './journalWritingTask';

type JournalWritingTaskDoneProps = {
  date: Temporal.PlainDate;
};

function MarkWritingTaskDone({ date }: JournalWritingTaskDoneProps) {
  const { useValue, updateItem } = getJournalStorage().context;
  const { value: weeklyTasks } =
    useValue<Record<string, WeeklyTask>>(WEEKLY_TASKS_PATH);

  useEffect(() => {
    const doneTask = markWritingTaskDone(
      Object.values(weeklyTasks ?? {}),
      date,
    );
    if (doneTask) updateItem<WeeklyTask>(WEEKLY_TASKS_PATH, doneTask);
  }, [weeklyTasks, date, updateItem]);

  return null;
}

/** Makes sure journal's 作文 weekly task counts `date` as done, once signed in
 *  to journal. */
export function JournalWritingTaskDone({ date }: JournalWritingTaskDoneProps) {
  const canReadJournal = useCanReadJournal();
  return canReadJournal ? <MarkWritingTaskDone date={date} /> : null;
}

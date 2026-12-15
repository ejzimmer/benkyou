import { useEffect } from 'react';
import { getJournalStorage } from '../media/journalStorage';
import {
  markWritingTaskDone,
  WEEKLY_TASKS_PATH,
  type WeeklyTask,
} from './journalWritingTask';

type MarkWritingTaskDoneProps = {
  date: Temporal.PlainDate;
};

export function MarkWritingTaskDone({ date }: MarkWritingTaskDoneProps) {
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

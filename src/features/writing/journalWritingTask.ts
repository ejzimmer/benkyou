/** Where journal keeps its weekly tasks. */
export const WEEKLY_TASKS_PATH = 'today/週';
const WRITING_TASK_NAME = '作文';

export type WeeklyTask = {
  id: string;
  description: string;
  completed?: string[];
};

/** Journal's weekly writing task, with `date` added to the days it was done,
 *  or nothing when there's no such task or it already counts that day. */
export function markWritingTaskDone(
  weeklyTasks: WeeklyTask[],
  date: Temporal.PlainDate,
): WeeklyTask | undefined {
  const writingTask = weeklyTasks.find(
    ({ description }) => description.trim() === WRITING_TASK_NAME,
  );
  const completed = writingTask?.completed ?? [];
  if (!writingTask || completed.includes(date.toString())) return undefined;
  return { ...writingTask, completed: [...completed, date.toString()] };
}

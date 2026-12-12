import { WritingTimer } from './WritingTimer';
import './HabitBar.css';

type HabitBarProps = {
  date: Temporal.PlainDate;
};

export function HabitBar({ date }: HabitBarProps) {
  return (
    <section className="habit-bar">
      <WritingTimer key={date.toString()} date={date} />
    </section>
  );
}

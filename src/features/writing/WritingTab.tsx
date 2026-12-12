import { HabitBar } from './HabitBar';
import { useToday } from './useToday';
import { WritingSheet } from './WritingSheet';
import './WritingTab.css';

export function WritingTab() {
  const today = useToday();

  return (
    <main className="writing-tab">
      <WritingSheet date={today} />
      <HabitBar date={today} />
    </main>
  );
}

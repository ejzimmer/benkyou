import './StudyMenu.css';
import { useLiveQuery } from 'dexie-react-hooks';
import { countAvailableLessons } from '../lessons/loadLessonData';
import { countDueReviews } from '../review/loadReviewData';
import { StartSession } from './StartSession';

interface Props {
  isLoading: boolean;
  onStartLessons: () => void;
  onStartReviews: () => void;
}

export function StudyMenu({
  isLoading,
  onStartLessons,
  onStartReviews,
}: Props) {
  // Reading the tables while the first sync is still writing them would rerun these queries on every write.
  const lessons = useLiveQuery(
    () => (isLoading ? undefined : countAvailableLessons()),
    [isLoading],
  );
  const reviews = useLiveQuery(
    () => (isLoading ? undefined : countDueReviews()),
    [isLoading],
  );

  return (
    <div className="study-menu">
      <StartSession
        count={lessons}
        noun="lessons"
        shortcutKey="l"
        onStart={onStartLessons}
      />
      <StartSession
        count={reviews}
        noun="reviews"
        shortcutKey="r"
        onStart={onStartReviews}
      />
    </div>
  );
}

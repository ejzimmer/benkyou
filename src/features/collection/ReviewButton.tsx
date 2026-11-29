import './ReviewButton.css';
import { Link } from 'react-router-dom';
import { useDueCardCount } from './DueCardCountProvider';

export function ReviewButton() {
  const dueCount = useDueCardCount();

  if (dueCount === undefined) {
    return (
      <button
        type="button"
        className="btn primary review-button counting"
        disabled
        aria-busy="true"
      >
        復習する
      </button>
    );
  }
  if (dueCount === 0) {
    return (
      <button type="button" className="btn primary review-button" disabled>
        復習するカードはありません
      </button>
    );
  }
  return (
    <Link to="/review" className="btn primary review-button">
      {dueCount}枚を復習する
    </Link>
  );
}

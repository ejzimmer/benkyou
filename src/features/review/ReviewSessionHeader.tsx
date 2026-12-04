import { Link } from 'react-router-dom';
import type { Card } from '../../domain/types';
import { ChevronLeftIcon } from '../../ui/ChevronLeftIcon';
import { PencilIcon } from '../../ui/PencilIcon';
import { UndoIcon } from '../../ui/UndoIcon';
import { LeechBadge } from '../../ui/LeechBadge';
import './ReviewSessionHeader.css';

/** The review screen's top row: leave, how many cards are left, and actions on the current card. */
export function ReviewSessionHeader({
  card,
  isLeech,
  remainingCount,
  wrongCount,
  duplicateCount,
  editReturnTo,
  onLeave,
  onClearLeech,
  onShowDuplicates,
  onUndoJudgement,
}: {
  card: Card;
  isLeech: boolean;
  remainingCount: number;
  wrongCount: number;
  duplicateCount: number;
  editReturnTo: string;
  onLeave: () => void;
  onClearLeech: () => void;
  onShowDuplicates: () => void;
  onUndoJudgement: () => void;
}) {
  return (
    <header className="header review-header">
      <Link
        to="/cards"
        className="back-link"
        aria-label="復習を終了"
        onClick={onLeave}
      >
        <ChevronLeftIcon className="back-chevron" />
      </Link>
      <p className="muted small review-counts">
        残り<span className="review-count-remaining">{remainingCount}</span>枚
        {wrongCount > 0 && (
          <>
            ・やり直し
            <span className="review-count-wrong">{wrongCount}</span>枚
          </>
        )}
      </p>
      <div className="review-header-actions">
        {isLeech && <LeechBadge onClear={onClearLeech} />}
        {/* Matches only, unlike the edit page's button: once a pair has
          been dismissed there is nothing left to act on mid-review, and
          a badge for it would be exactly the noise this replaced. The
          modal stays open on the dismissal so it can be undone
          immediately, and the edit page keeps the lasting way back. */}
        {duplicateCount > 0 && (
          <button
            type="button"
            className="duplicate-badge"
            aria-label={`重複の可能性があるカードが${duplicateCount}枚あります`}
            onClick={onShowDuplicates}
          >
            重複{duplicateCount > 1 && duplicateCount}
          </button>
        )}
        <Link
          to={`/decks/${card.deckId}/cards/${encodeURIComponent(card.id)}?returnTo=${encodeURIComponent(
            editReturnTo,
          )}`}
          className="review-header-icon-btn"
          aria-label="カード編集"
          title="カード編集"
        >
          <PencilIcon className="review-header-icon" />
        </Link>
        <button
          type="button"
          className="review-header-icon-btn"
          aria-label="取り消す"
          title="取り消す"
          onClick={onUndoJudgement}
        >
          <UndoIcon className="review-header-icon" />
        </button>
      </div>
    </header>
  );
}

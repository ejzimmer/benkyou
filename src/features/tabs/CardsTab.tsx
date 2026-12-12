import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import { CardEditPage } from '../cards/CardEditPage';
import { CollectionPage } from '../collection/CollectionPage';
import { ReviewSessionPage } from '../review/ReviewSessionPage';
import './CardsTab.css';

export function CardsTab() {
  return (
    <div className="app-shell">
      <Routes>
        <Route path="/cards" element={<CollectionPage />} />
        <Route path="/cards/new" element={<CardEditPage />} />
        <Route path="/cards/:cardId" element={<CardEditPage />} />
        <Route
          path="/decks/:deckId/cards/:cardId"
          element={<LegacyDeckCardRedirect />}
        />
        <Route path="/review" element={<ReviewSessionPage />} />
        <Route
          path="/decks/:deckId/review"
          element={<LegacyDeckReviewRedirect />}
        />
        <Route path="*" element={<Navigate to="/cards" replace />} />
      </Routes>
    </div>
  );
}

/** Card links from before decks were removed go to the same card without
 *  the deck. */
function LegacyDeckCardRedirect() {
  const { cardId = '' } = useParams();
  return <Navigate to={`/cards/${encodeURIComponent(cardId)}`} replace />;
}

/** Old deck-scoped review links go to the whole-collection review. */
function LegacyDeckReviewRedirect() {
  return <Navigate to="/review" replace />;
}

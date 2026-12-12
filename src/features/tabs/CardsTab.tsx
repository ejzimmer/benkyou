import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useParams,
} from 'react-router-dom';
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

/** Card links from before decks were removed, e.g. a review's saved
 *  `returnTo`, go to the same card without the deck. */
function LegacyDeckCardRedirect() {
  const { cardId = '' } = useParams();
  const { search } = useLocation();
  return (
    <Navigate to={`/cards/${encodeURIComponent(cardId)}${search}`} replace />
  );
}

/** Old deck-scoped review links (e.g. a card-edit tab's `returnTo` from
 *  before decks were hidden) go to the whole-collection review, keeping any
 *  resume state in the query string. */
function LegacyDeckReviewRedirect() {
  const { search } = useLocation();
  return <Navigate to={`/review${search}`} replace />;
}

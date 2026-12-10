import { MoveToCardSyncButton } from '../cardSync/MoveToCardSyncButton';
import { Link } from 'react-router-dom';
import { useMemo, useState } from 'react';
import { db, type SchedulingRow } from '../../lib/db/schema';
import { clearLeech, unsuspendCard } from '../../services/cards';
import { isSuspendedDue } from '../../lib/srs/schedule';
import { cardMatchesQuery } from '../../domain/cardSearch';
import { useDebouncedQuery } from '../../lib/useDebouncedQuery';
import { useAuth } from '../../lib/auth/AuthContext';
import { SearchIcon } from '../../ui/SearchIcon';
import { SrsStageDiagram } from '../../ui/SrsStageDiagram';
import { NextReviewBar } from '../../ui/NextReviewBar';
import { LeechBadge } from '../../ui/LeechBadge';
import { ReviewButton } from './ReviewButton';
import { ExportCardsButton } from './ExportCardsButton';
import { BUILD_LABEL_LOCAL } from '../../lib/buildInfo';
import './CollectionPage.css';

/** Home page: every card in one collection, shown on a scrolling reel. */
export function CollectionPage() {
  const { user, offlineOnly, signInGoogle } = useAuth();
  const cards = useDebouncedQuery(
    () => db.cards.orderBy('updatedAt').reverse().toArray(),
    [],
    [db.cards],
  );
  const schedulingRows = useDebouncedQuery(
    () => db.scheduling.toArray(),
    [],
    [db.scheduling],
  );
  const [q, setQ] = useState('');

  /** Soonest-due scheduling row per card — the one that determines when it next surfaces for review. */
  const nextScheduleByCard = useMemo(() => {
    const map = new Map<string, SchedulingRow>();
    for (const row of schedulingRows ?? []) {
      const current = map.get(row.cardId);
      if (!current || row.due < current.due) map.set(row.cardId, row);
    }
    return map;
  }, [schedulingRows]);

  /** Cards with at least one review mode flagged as a leech — a card can have
   *  several modes, and the leeched one isn't necessarily the soonest-due row. */
  const leechCardIds = useMemo(() => {
    const ids = new Set<string>();
    for (const row of schedulingRows ?? []) {
      if (row.isLeech) ids.add(row.cardId);
    }
    return ids;
  }, [schedulingRows]);

  const filtered = useMemo(() => {
    const list = cards ?? [];
    if (!q.trim()) return list;
    return list.filter((c) => cardMatchesQuery(c, q));
  }, [cards, q]);

  const needsSignIn = !offlineOnly && !user;

  return (
    <div className="page collection">
      {needsSignIn ? (
        <section className="centred">
          <button type="button" className="btn primary" onClick={signInGoogle}>
            Googleでサインイン
          </button>
        </section>
      ) : (
        <>
          <div className="collection-actions">
            <Link to="/cards/new" className="btn secondary">
              カードを作る
            </Link>
            <ReviewButton />
            <MoveToCardSyncButton />
          </div>

          <div className="reel-machine">
            <div className="reel-topbar">
              <div className="deck-search">
                <SearchIcon className="deck-search-icon" />
                <input
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  aria-label="カードを探す"
                  title="カードを探す"
                  className="input"
                />
              </div>
              <span className="reel-counter muted small">
                {filtered.length}枚
              </span>
              <ExportCardsButton />
            </div>

            <div className="reel-window">
              <ul className="card-list reel">
                {filtered.map((c) => {
                  const schedule = nextScheduleByCard.get(c.id);
                  return (
                    <li key={c.id}>
                      <Link
                        to={`/decks/${c.deckId}/cards/${encodeURIComponent(c.id)}?returnTo=${encodeURIComponent('/cards')}`}
                      >
                        {c.kind === 'vocabulary'
                          ? c.content.wordJa
                          : c.content.sentenceWithGap}
                      </Link>
                      {leechCardIds.has(c.id) && (
                        <LeechBadge
                          onClear={() => clearLeech(c.id).catch(console.error)}
                        />
                      )}
                      <span className="card-schedule">
                        {schedule ? (
                          <>
                            <SrsStageDiagram state={schedule.fsrs.state} />
                            {isSuspendedDue(schedule.due) ? (
                              <button
                                type="button"
                                className="btn secondary unsuspend-btn"
                                title="このカードの復習を再開"
                                aria-label="このカードの復習を再開"
                                onClick={() =>
                                  unsuspendCard(c.id).catch(console.error)
                                }
                              >
                                再開
                              </button>
                            ) : (
                              <NextReviewBar due={schedule.due} />
                            )}
                          </>
                        ) : (
                          <span className="muted small">—</span>
                        )}
                      </span>
                    </li>
                  );
                })}
                {cards && filtered.length === 0 && (
                  <li className="reel-empty muted">
                    {q.trim()
                      ? 'カードが見つかりません。'
                      : 'カードがありません。'}
                  </li>
                )}
              </ul>
            </div>
          </div>
        </>
      )}

      <footer className="build-footer">
        <p className="muted small">{BUILD_LABEL_LOCAL}</p>
      </footer>
    </div>
  );
}

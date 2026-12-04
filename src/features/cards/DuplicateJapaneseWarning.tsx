import { Link } from 'react-router-dom';
import type { Card } from '../../domain/types';
import { japaneseWordForCard } from '../../domain/duplicates';
import './DuplicateJapaneseWarning.css';

/** Short English gloss to tell same-word cards apart in a link. */
function cardMeaning(card: Card): string {
  const meaning =
    card.kind === 'vocabulary'
      ? card.content.definitionsEn.find((d) => d.trim())
      : card.content.translationEn;
  return meaning?.trim() || japaneseWordForCard(card);
}

export function DuplicateJapaneseWarning({
  cards,
  fieldName,
}: {
  cards: Card[];
  fieldName: string;
}) {
  return (
    <p className="warn small" role="status">
      警告: 同じ{fieldName}を持つカードが既に{cards.length}件あります（
      {cards.map((card, i) => (
        <span key={card.id}>
          {i > 0 && '、'}
          {/* New tab, so following the link doesn't throw away this draft. */}
          <Link
            to={`/decks/${card.deckId}/cards/${encodeURIComponent(card.id)}`}
            target="_blank"
            rel="noreferrer"
          >
            {cardMeaning(card)}
          </Link>
        </span>
      ))}
      ）。このまま重複カードとして保存することもできます。
    </p>
  );
}

import { CardImageRow } from '../../ui/CardImageRow';
import type { Card } from '../../domain/types';
import type { AnswerProps } from './reviewModeViewProps';
import './OralAnswer.css';

/** The meaning a spoken answer is checked against, with the card's images. */
export function OralAnswer({ card }: AnswerProps<Card>) {
  const meanings =
    card.kind === 'vocabulary'
      ? card.content.definitionsEn
      : [card.content.translationEn];
  return (
    <div className="oral-answer">
      {meanings
        .filter((meaning) => meaning.trim())
        .map((meaning, i) => (
          <p key={i}>{meaning}</p>
        ))}
      <CardImageRow images={card.content.images} />
    </div>
  );
}

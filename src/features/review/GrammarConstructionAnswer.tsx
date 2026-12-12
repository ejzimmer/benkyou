import { AnswerComparison } from '../../ui/AnswerComparison';
import {
  getReadingForConstruction,
  getReadingForDisplayedAnswer,
} from './reviewFlowHelpers';
import type { AnswerProps, GrammarCard } from './reviewModeViewProps';

export function GrammarConstructionAnswer({
  card,
  typed,
  expected,
  answeredCorrectly,
}: AnswerProps<GrammarCard>) {
  return (
    <AnswerComparison
      typed={typed}
      expected={expected}
      reading={getReadingForDisplayedAnswer(
        getReadingForConstruction(
          card.content.construction,
          card.content.readings,
        ),
        expected,
      )}
      readings={card.content.readings}
      answeredCorrectly={answeredCorrectly}
    />
  );
}

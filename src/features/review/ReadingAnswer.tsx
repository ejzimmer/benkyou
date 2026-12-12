import { AnswerComparison } from '../../ui/AnswerComparison';
import type { AnswerSlotProps } from './reviewModeViewProps';

export function ReadingAnswer({
  typed,
  expected,
  answeredCorrectly,
}: AnswerSlotProps) {
  return (
    <AnswerComparison
      typed={typed}
      expected={expected}
      answeredCorrectly={answeredCorrectly}
    />
  );
}

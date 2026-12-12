import type { AnswerWarning } from './findAnswerWarning';
import './AnswerWarningMessage.css';

type Props = {
  warning: AnswerWarning | null;
};

function describeWarning(warning: AnswerWarning): string {
  switch (warning.kind) {
    case 'latin':
      return '解答は日本語で入力してください。';
    case 'confused':
      return `「${warning.word}」は、このカードの解答と似ています。`;
    case 'kanji':
      return 'この解答には漢字が必要です。';
    case 'reading':
      return '読み方には、ひらがなのみを使用してください。';
    case 'doubledN':
      return '「ん」が抜けているようです。母音の前や「や/ゆ/よ」の前では、「nn」と入力してみてください。';
  }
}

export function AnswerWarningMessage({ warning }: Props) {
  if (!warning) return null;
  return <p className="error answer-warning">{describeWarning(warning)}</p>;
}

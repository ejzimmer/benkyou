import type { Ref } from 'react';

export function ShowAnswerButton({
  ref,
  onClick,
  inert,
}: {
  ref: Ref<HTMLButtonElement>;
  onClick: () => void;
  inert?: boolean;
}) {
  return (
    <button
      ref={ref}
      type="button"
      className="btn primary"
      aria-label="答えを見る"
      onClick={onClick}
      inert={inert}
    >
      答えを見る
    </button>
  );
}

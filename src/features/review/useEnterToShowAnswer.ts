import { useEffect, useRef } from 'react';

/**
 * Enter reveals the answer when nothing that handles Enter itself is focused
 * (oral modes, or focus left on the page). Typing inputs handle Enter
 * separately.
 */
export function useEnterToShowAnswer(enabled: boolean, showAnswer: () => void) {
  const showAnswerRef = useRef(showAnswer);
  showAnswerRef.current = showAnswer;

  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter') return;
      // Without the button/link cases this would preventDefault() the
      // activation of whatever is focused (the duplicate badge, the edit
      // link, 取り消す) and reveal the answer instead of doing what was asked.
      const target = event.target;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLButtonElement ||
        target instanceof HTMLAnchorElement
      ) {
        return;
      }
      event.preventDefault();
      showAnswerRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled]);
}

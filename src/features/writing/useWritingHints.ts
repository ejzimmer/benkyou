import { useEffect, useRef, useState } from 'react';
import {
  findWritingHints,
  mergeWritingHints,
  moveHintsWithEdit,
  type WritingHint,
} from '../../domain/writingHints';
import { checkWithLanguageTool } from '../../lib/languageTool/checkWithLanguageTool';

export type WritingCheckState = 'unchecked' | 'checking' | 'checked';

type WritingHints = {
  hints: WritingHint[];
  checkState: WritingCheckState;
  checkWriting: () => void;
};

/** The hints for `text` since it was last checked. A check finds the
 *  device's own hints at once and adds LanguageTool's when they arrive; the
 *  hints follow their words as the text is edited around them. */
export function useWritingHints(text: string): WritingHints {
  const [hints, setHints] = useState<WritingHint[]>([]);
  const [checkState, setCheckState] = useState<WritingCheckState>('unchecked');
  const [hintedText, setHintedText] = useState(text);
  const latestText = useRef(text);
  const latestCheck = useRef(0);

  useEffect(() => {
    latestText.current = text;
  }, [text]);

  if (text !== hintedText) {
    setHintedText(text);
    setHints(moveHintsWithEdit(hints, hintedText, text));
    if (checkState === 'checked') setCheckState('unchecked');
  }

  function checkWriting() {
    const checkedText = text;
    const check = ++latestCheck.current;
    setHints(findWritingHints(checkedText));
    setCheckState('checking');

    void checkWithLanguageTool(checkedText).then((serverHints) => {
      if (check !== latestCheck.current) return;
      const movedServerHints = moveHintsWithEdit(
        serverHints,
        checkedText,
        latestText.current,
      );
      setHints((currentHints) =>
        mergeWritingHints(currentHints, movedServerHints),
      );
      setCheckState((state) => (state === 'checking' ? 'checked' : state));
    });
  }

  return { hints, checkState, checkWriting };
}

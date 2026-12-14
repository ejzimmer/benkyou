import { useCallback, useEffect, useRef } from 'react';
import { saveWritingText } from '../../services/writing';

const SAVE_DELAY_MS = 1000;

/** Saves `text` as `date`'s writing a moment after it stops changing, and at
 *  once when the page is hidden or the sheet goes away, so closing the tab
 *  mid-sentence keeps the sentence. Text that matches `storedText` needs no
 *  saving. Answers a function that saves any unsaved text at once. */
export function useSavedWritingText(
  date: Temporal.PlainDate,
  text: string,
  storedText: string,
): () => void {
  const savedText = useRef(text);
  const pendingText = useRef<string | null>(null);

  const savePendingText = useCallback(() => {
    if (pendingText.current === null) return;
    savedText.current = pendingText.current;
    pendingText.current = null;
    void saveWritingText(date, savedText.current);
  }, [date]);

  useEffect(() => {
    function savePendingTextWhenHidden() {
      if (document.visibilityState === 'hidden') savePendingText();
    }

    document.addEventListener('visibilitychange', savePendingTextWhenHidden);
    return () => {
      document.removeEventListener(
        'visibilitychange',
        savePendingTextWhenHidden,
      );
      savePendingText();
    };
  }, [savePendingText]);

  useEffect(() => {
    savedText.current = storedText;
  }, [storedText]);

  useEffect(() => {
    if (text === savedText.current || text === storedText) {
      pendingText.current = null;
      return;
    }
    pendingText.current = text;
    const timeout = setTimeout(savePendingText, SAVE_DELAY_MS);
    return () => clearTimeout(timeout);
  }, [text, storedText, savePendingText]);

  return savePendingText;
}

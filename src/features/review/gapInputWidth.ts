import type { CSSProperties } from 'react';
import { containsKanji } from '../../lib/japanese/kanji';

// A small "random" pad (1-3) added to a gap's width so a row of gaps doesn't
// look mechanically uniform. Seeded from the text itself, rather than
// Math.random(), so the same gap keeps the same width across re-renders
// (e.g. every keystroke re-renders the whole prompt) instead of visibly
// jittering as the user types.
function seededPad(text: string): number {
  let sum = 0;
  for (const ch of text) sum += ch.codePointAt(0) ?? 0;
  return (sum % 3) + 1;
}

// The `ch` unit is the width of the font's "0" glyph, which in the app's
// Japanese-capable font stack is much narrower than a full-width kana glyph —
// sizing kana text by raw character count in `ch` leaves the box too
// cramped for what actually gets typed into it.
const KANA_CH_WIDTH = 1.8;

// Sizes an inline gap input to roughly fit what will actually be typed into
// it: readings are typed in hiragana, which runs longer than a kanji answer
// itself, so a kanji answer with a known reading is sized off the reading
// rather than the kanji. A kanji answer with no reading available has no
// hiragana length to go on, so it falls back to a rougher kanji-count-based
// estimate.
export function computeGapInputWidthStyle(
  answerText: string,
  reading?: string,
): CSSProperties {
  if (!containsKanji(answerText)) {
    const len = Array.from(answerText).length;
    return { width: `${len * KANA_CH_WIDTH + seededPad(answerText)}ch` };
  }
  if (reading?.trim()) {
    const len = Array.from(reading).length;
    return { width: `${len * KANA_CH_WIDTH + seededPad(reading)}ch` };
  }
  return { width: `${Array.from(answerText).length * 2.5 * KANA_CH_WIDTH}ch` };
}

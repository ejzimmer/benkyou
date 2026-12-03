import { toHiragana } from 'wanakana';

/**
 * Live-convert what's typed into a ひらがなで field, the same way review's
 * reading answers are: romaji (and katakana) become hiragana as you type.
 */
export function toReadingInput(value: string): string {
  return toHiragana(value, { IMEMode: true });
}

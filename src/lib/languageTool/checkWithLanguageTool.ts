import type { WritingHint } from '../../domain/writingHints';

const LANGUAGE_TOOL_URL = 'https://api.languagetool.org/v2/check';
const MAX_REQUEST_BYTES = 20_000;
const REQUEST_TIMEOUT_MS = 8000;
const LANGUAGE_TOOL_HINT = 'Something here may be off.';

type LanguageToolResponse = {
  matches: { offset: number; length: number }[];
};

/** Asks LanguageTool's free public server about `text`. Its Japanese messages
 *  spell out the correction, so only where it points is kept. Answers no
 *  hints when the device is offline, the text is over the server's size
 *  limit, or the server can't be reached or refuses. */
export async function checkWithLanguageTool(
  text: string,
): Promise<WritingHint[]> {
  if (!navigator.onLine) return [];
  if (new TextEncoder().encode(text).length > MAX_REQUEST_BYTES) return [];

  try {
    const response = await fetch(LANGUAGE_TOOL_URL, {
      method: 'POST',
      body: new URLSearchParams({ text, language: 'ja-JP' }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) return [];
    const { matches } = (await response.json()) as LanguageToolResponse;
    return matches.map(({ offset, length }) => ({
      start: offset,
      end: offset + length,
      hint: LANGUAGE_TOOL_HINT,
    }));
  } catch {
    return [];
  }
}

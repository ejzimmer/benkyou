import type { DueItem } from '../../services/review';

/** Changes only when the prompt (re-)starts: a new card or mode, or a
 * return to the same one through an undo. */
export function getPromptKey(item: DueItem, promptFocusToken: number): string {
  return `${item.card.id}:${item.modeId}:${promptFocusToken}`;
}

/** Changes whenever focus has to come back to the prompt's input. */
export function getPromptFocusKey(
  item: DueItem,
  promptFocusToken: number,
  promptRefocusToken: number,
): string {
  return `${getPromptKey(item, promptFocusToken)}:${promptRefocusToken}`;
}

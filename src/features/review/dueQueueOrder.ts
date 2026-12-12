import type { DueItem } from '../../services/review';

export function buildDueItemKey(item: DueItem): string {
  return `${item.card.id}:${item.modeId}`;
}

import { requeueAfterIncorrect, type DueItem } from '../../services/review';

export function buildDueItemKey(item: DueItem): string {
  return `${item.card.id}:${item.modeId}`;
}

export function prioritizeResumeItem(
  queue: DueItem[],
  resumeCardId: string | null,
  resumeModeId: string | null,
): DueItem[] {
  if (!resumeCardId) return queue;

  const exactIndex = queue.findIndex(
    (item) => item.card.id === resumeCardId && item.modeId === resumeModeId,
  );
  const fallbackIndex =
    exactIndex >= 0
      ? exactIndex
      : queue.findIndex((item) => item.card.id === resumeCardId);

  if (fallbackIndex <= 0) return queue;

  const rest = [...queue];
  const [item] = rest.splice(fallbackIndex, 1);

  // `item` must land exactly at the front — CardEditPage's "back" link and
  // the resume URL params depend on the resumed card/mode reappearing
  // immediately. If that leaves another due item for the same card right
  // behind it (rest[0]), move that one conflicting neighbour back instead of
  // disturbing where `item` goes.
  if (rest[0]?.card.id === item.card.id) {
    const [conflict, ...remainder] = rest;
    return [item, ...requeueAfterIncorrect(remainder, conflict)];
  }
  return [item, ...rest];
}

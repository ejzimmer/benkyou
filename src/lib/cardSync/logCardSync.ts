import type { Card } from '../../domain/types';

export function logCardSync(
  message: string,
  details?: Record<string, unknown>,
): void {
  console.info(`[card sync] ${message}`, details ?? '');
}

export function describeCardForLog(card: Card): string {
  return card.kind === 'vocabulary'
    ? card.content.wordJa
    : card.content.sentenceWithGap;
}

import type { Card } from '../domain/types';
import { db, type SchedulingRow } from '../lib/db/schema';

export type CardsExport = {
  exportedAt: string;
  cards: Card[];
  scheduling: SchedulingRow[];
};

export async function buildCardsExport(
  now: Temporal.Instant = Temporal.Now.instant(),
): Promise<CardsExport> {
  const [cards, scheduling] = await Promise.all([
    db.cards.toArray(),
    db.scheduling.toArray(),
  ]);
  return { exportedAt: now.toString(), cards, scheduling };
}

export function createCardsExportFileName(day: Temporal.PlainDate): string {
  return `benkyou-cards-${day.toString()}.json`;
}

export async function downloadCardsExport(): Promise<void> {
  const cardsExport = await buildCardsExport();
  const file = new Blob([JSON.stringify(cardsExport)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = createCardsExportFileName(Temporal.Now.plainDateISO());
  link.click();
  URL.revokeObjectURL(url);
}

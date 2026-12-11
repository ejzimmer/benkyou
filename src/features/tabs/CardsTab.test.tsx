import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../../lib/auth/AuthContext';
import { db } from '../../lib/db/schema';
import { createDefaultVocabulary } from '../../services/cards';
import { resetDatabase } from '../../test/db';
import { CardSyncProvider } from '../cardSync/CardSyncContext';
import { DueCardCountProvider } from '../collection/DueCardCountProvider';
import { CardsTab } from './CardsTab';

vi.mock('../../lib/firebase', () => ({
  getFirebaseApp: () => null,
  getFirestoreDb: () => null,
  isFirebaseConfigured: () => false,
}));

function renderCardsTabAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <CardSyncProvider>
          <DueCardCountProvider>
            <CardsTab />
          </DueCardCountProvider>
        </CardSyncProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe('CardsTab', () => {
  beforeEach(async () => {
    await resetDatabase();
    await db.cards.put({
      id: 'card-1',
      kind: 'vocabulary',
      content: { ...createDefaultVocabulary(), wordJa: '猫' },
      updatedAt: 1,
    });
  });

  describe('opening a card', () => {
    it('shows it for the card address', async () => {
      renderCardsTabAt('/cards/card-1');

      expect(await screen.findByDisplayValue('猫')).toBeInTheDocument();
    });

    it('still shows it for a card address from when cards had decks', async () => {
      renderCardsTabAt('/decks/deck-1/cards/card-1?returnTo=%2Freview');

      expect(await screen.findByDisplayValue('猫')).toBeInTheDocument();
    });
  });
});

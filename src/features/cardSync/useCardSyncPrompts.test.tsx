import { describe, expect, it } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { Card } from '../../domain/types';
import { db } from '../../lib/db/schema';
import { resetDatabase } from '../../test/db';
import { useCardSyncPrompts } from './useCardSyncPrompts';

function createVocabularyCard(wordJa: string): Card {
  return {
    id: 'card-1',
    kind: 'vocabulary',
    content: {
      wordJa,
      definitionsEn: ['meaning'],
      images: [],
      exampleSentences: [],
    },
    updatedAt: 1,
  };
}

describe('useCardSyncPrompts', () => {
  describe('when a card was edited on two devices', () => {
    it('shows both versions and answers with the one chosen', async () => {
      const { result } = renderHook(() => useCardSyncPrompts());
      let answer: Promise<string> | undefined;

      act(() => {
        answer = result.current.handlers.chooseCardVersion(
          createVocabularyCard('猫'),
          createVocabularyCard('ねこ'),
        );
      });
      await waitFor(() => expect(result.current.conflict).not.toBeNull());
      expect(result.current.conflict?.diffRows).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ local: '猫', remote: 'ねこ' }),
        ]),
      );
      act(() => result.current.chooseConflictVersion('remote', false));

      expect(await answer).toBe('remote');
      expect(result.current.conflict).toBeNull();
    });

    it('names the cards each version was marked as not a duplicate of', async () => {
      await resetDatabase();
      await db.cards.bulkPut([
        { ...createVocabularyCard('子猫'), id: 'card-2' },
        { ...createVocabularyCard('猫舌'), id: 'card-3' },
      ]);
      const { result } = renderHook(() => useCardSyncPrompts());

      act(() => {
        void result.current.handlers.chooseCardVersion(
          { ...createVocabularyCard('猫'), notDuplicateOf: ['card-2'] },
          { ...createVocabularyCard('猫'), notDuplicateOf: ['card-3'] },
        );
      });

      await waitFor(() =>
        expect(result.current.conflict?.diffRows).toEqual([
          expect.objectContaining({ local: '子猫', remote: '猫舌' }),
        ]),
      );
    });

    it('answers the rest of that sync with a choice made for all', async () => {
      const { result } = renderHook(() => useCardSyncPrompts());
      act(() => {
        void result.current.handlers.chooseCardVersion(
          createVocabularyCard('猫'),
          createVocabularyCard('ねこ'),
        );
      });
      await waitFor(() => expect(result.current.conflict).not.toBeNull());
      act(() => result.current.chooseConflictVersion('local', true));

      const nextAnswer = result.current.handlers.chooseCardVersion(
        createVocabularyCard('犬'),
        createVocabularyCard('いぬ'),
      );

      expect(await nextAnswer).toBe('local');
      expect(result.current.conflict).toBeNull();
    });

    it('asks again in the next sync', async () => {
      const { result } = renderHook(() => useCardSyncPrompts());
      act(() => {
        void result.current.handlers.chooseCardVersion(
          createVocabularyCard('猫'),
          createVocabularyCard('ねこ'),
        );
      });
      await waitFor(() => expect(result.current.conflict).not.toBeNull());
      act(() => result.current.chooseConflictVersion('local', true));
      act(() => result.current.handlers.onSyncFinished?.());

      act(() => {
        void result.current.handlers.chooseCardVersion(
          createVocabularyCard('犬'),
          createVocabularyCard('いぬ'),
        );
      });

      await waitFor(() =>
        expect(result.current.conflict?.remote.content).toMatchObject({
          wordJa: 'いぬ',
        }),
      );
    });

    it('tells an open review to reload once the sync finishes', async () => {
      const { result } = renderHook(() => useCardSyncPrompts());
      const versionBefore = result.current.conflictResolutionVersion;
      act(() => {
        void result.current.handlers.chooseCardVersion(
          createVocabularyCard('猫'),
          createVocabularyCard('ねこ'),
        );
      });
      await waitFor(() => expect(result.current.conflict).not.toBeNull());
      act(() => result.current.chooseConflictVersion('remote', false));

      act(() => result.current.handlers.onSyncFinished?.());

      expect(result.current.conflictResolutionVersion).toBe(versionBefore + 1);
    });
  });

  describe('when many cards were deleted on another device', () => {
    it('asks how many, and answers with the choice', async () => {
      const { result } = renderHook(() => useCardSyncPrompts());
      let answer: Promise<boolean> | undefined;

      act(() => {
        answer = result.current.handlers.confirmDeletions(
          Array.from({ length: 21 }, () => createVocabularyCard('猫')),
        );
      });
      expect(result.current.pendingDeletionCount).toBe(21);
      act(() => result.current.answerDeletions(false));

      expect(await answer).toBe(false);
      expect(result.current.pendingDeletionCount).toBeNull();
    });
  });
});

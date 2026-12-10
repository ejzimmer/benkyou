import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { Card } from '../../domain/types';
import { useCardSyncPrompts } from './useCardSyncPrompts';

function createVocabularyCard(wordJa: string): Card {
  return {
    id: 'card-1',
    deckId: 'deck',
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
      expect(result.current.conflict?.diffRows).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ local: '猫', remote: 'ねこ' }),
        ]),
      );
      act(() => result.current.chooseConflictVersion('remote', false));

      expect(await answer).toBe('remote');
      expect(result.current.conflict).toBeNull();
    });

    it('answers the rest of that sync with a choice made for all', async () => {
      const { result } = renderHook(() => useCardSyncPrompts());
      act(() => {
        void result.current.handlers.chooseCardVersion(
          createVocabularyCard('猫'),
          createVocabularyCard('ねこ'),
        );
      });
      act(() => result.current.chooseConflictVersion('local', true));

      const nextAnswer = result.current.handlers.chooseCardVersion(
        createVocabularyCard('犬'),
        createVocabularyCard('いぬ'),
      );

      expect(await nextAnswer).toBe('local');
      expect(result.current.conflict).toBeNull();
    });

    it('asks again in the next sync', () => {
      const { result } = renderHook(() => useCardSyncPrompts());
      act(() => {
        void result.current.handlers.chooseCardVersion(
          createVocabularyCard('猫'),
          createVocabularyCard('ねこ'),
        );
      });
      act(() => result.current.chooseConflictVersion('local', true));
      act(() => result.current.handlers.onSyncFinished?.());

      act(() => {
        void result.current.handlers.chooseCardVersion(
          createVocabularyCard('犬'),
          createVocabularyCard('いぬ'),
        );
      });

      expect(result.current.conflict?.entityId).toBe('card-1');
    });

    it('tells an open review to reload once the sync finishes', () => {
      const { result } = renderHook(() => useCardSyncPrompts());
      const versionBefore = result.current.conflictResolutionVersion;
      act(() => {
        void result.current.handlers.chooseCardVersion(
          createVocabularyCard('猫'),
          createVocabularyCard('ねこ'),
        );
      });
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

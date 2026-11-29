import { render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { DueItem } from '../../services/review';
import { ReviewSessionAnswerPanel } from './ReviewSessionAnswerPanel';
import { ReviewSessionPromptBody } from './ReviewSessionPromptBody';
import type { ReviewModeId } from '../../domain/types';

vi.mock('../../ui/CardImage', () => ({
  CardImage: ({ mediaId }: { mediaId: string }) => (
    <div data-testid="card-image" data-mediaid={mediaId}>
      {mediaId}
    </div>
  ),
}));

function vocabItem(modeId: ReviewModeId): DueItem {
  return {
    card: {
      id: 'card-1',
      deckId: 'deck-1',
      kind: 'vocabulary',
      updatedAt: 0,
      content: {
        wordJa: '猫',
        reading: 'ねこ',
        definitionsEn: ['cat'],
        images: ['img-cat'],
        exampleSentences: ['猫がいます。'],
      },
    },
    modeId,
    due: 0,
    isLeech: false,
  };
}

const readingItem: DueItem = vocabItem('vocab_type_reading');
const vocabWordItem: DueItem = vocabItem('vocab_type_word_from_clue');

describe('ReviewSessionAnswerPanel after a typed answer', () => {
  describe('when the answer is right', () => {
    it('shows only the correct answer', async () => {
      render(
        <ReviewSessionAnswerPanel
          item={readingItem}
          typed="ねこ"
          expected="ねこ"
          pendingIncorrectDelay={false}
          onJudge={vi.fn()}
          onUndoAnswer={vi.fn()}
        />,
      );

      const answer = screen.getByRole('group', {
        name: '答え',
      });
      const correctLabel = within(answer).getByText('正解');
      const correctValue = within(answer).getByText('ねこ');

      expect(correctLabel.compareDocumentPosition(correctValue)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
      expect(
        within(answer).queryByText('あなたの答え'),
      ).not.toBeInTheDocument();
      expect(within(answer).getAllByText('ねこ')).toHaveLength(1);
      expect(
        answer.querySelector('.reading-answer-diff-cell'),
      ).not.toBeInTheDocument();

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /^正解$/ })).toHaveFocus();
      });
    });

    it("counts the other kana script as right, showing the card's own spelling", async () => {
      render(
        <ReviewSessionAnswerPanel
          item={readingItem}
          typed="こーひー"
          expected="コーヒー"
          pendingIncorrectDelay={false}
          onJudge={vi.fn()}
          onUndoAnswer={vi.fn()}
        />,
      );

      const answer = screen.getByRole('group', { name: '答え' });
      // No diff: the card's katakana is shown as the answer, not stacked over
      // the hiragana that was typed.
      expect(within(answer).getByText('コーヒー')).toBeInTheDocument();
      expect(
        within(answer).queryByText('あなたの答え'),
      ).not.toBeInTheDocument();

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /^正解$/ })).toHaveFocus();
      });
    });

    it("shows a typed numeral rather than the card's spelling", () => {
      render(
        <ReviewSessionAnswerPanel
          item={vocabWordItem}
          typed="1回"
          expected="一回"
          pendingIncorrectDelay={false}
          onJudge={vi.fn()}
          onUndoAnswer={vi.fn()}
        />,
      );

      const answer = screen.getByRole('group', { name: '答え' });
      expect(within(answer).getByText('1回')).toBeInTheDocument();
      expect(within(answer).queryByText('一回')).not.toBeInTheDocument();
    });

    it('shows a typed polite form of a plain-form card, with its reading', () => {
      const item = vocabItem('vocab_type_word_from_clue');
      if (item.card.kind !== 'vocabulary')
        throw new Error('vocab card expected');
      item.card.content.wordJa = '食べる';
      item.card.content.reading = 'たべる';
      render(
        <ReviewSessionAnswerPanel
          item={item}
          typed="食べます"
          expected="食べる"
          pendingIncorrectDelay={false}
          onJudge={vi.fn()}
          onUndoAnswer={vi.fn()}
        />,
      );
      const answer = screen.getByRole('group', { name: '答え' });
      expect(answer.textContent).toContain('食べます');
      expect(answer.textContent).not.toContain('食べる');
      expect(answer.querySelector('rt')?.textContent).toBe('たべます');
      expect(within(answer).getByText('正解です')).toBeInTheDocument();
    });
  });

  describe('when the answer is wrong', () => {
    it('lines the typed reading up under the correct one and focuses 不正解', async () => {
      render(
        <ReviewSessionAnswerPanel
          item={readingItem}
          typed="しゅかん"
          expected="しゅんかん"
          pendingIncorrectDelay={false}
          onJudge={vi.fn()}
          onUndoAnswer={vi.fn()}
        />,
      );

      const comparison = screen.getByRole('group', {
        name: /答えの比較/,
      });
      const correctLabel = within(comparison).getByText('正解');
      const typedLabel = within(comparison).getByText('あなたの答え');
      const correctLine = comparison.querySelector(
        '[data-reading-diff-line="correct"]',
      );
      const typedLine = comparison.querySelector(
        '[data-reading-diff-line="yours"]',
      );

      if (!correctLine || !typedLine) {
        throw new Error('Expected aligned reading diff lines');
      }

      expect(correctLabel.compareDocumentPosition(correctLine)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
      expect(typedLabel.compareDocumentPosition(typedLine)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
      expect(correctLine).toHaveTextContent('しゅんかん');
      expect(typedLine).toHaveTextContent('しゅ-かん');
      expect(
        [...correctLine.querySelectorAll('.reading-answer-diff-cell')].map(
          (cell) => cell.textContent,
        ),
      ).toEqual(['し', 'ゅ', 'ん', 'か', 'ん']);
      expect(
        [...typedLine.querySelectorAll('.reading-answer-diff-cell')].map(
          (cell) => cell.textContent,
        ),
      ).toEqual(['し', 'ゅ', '-', 'か', 'ん']);
      expect(
        correctLine.querySelectorAll('.reading-answer-diff-cell')[2],
      ).toHaveClass('reading-answer-diff-missing');
      expect(
        typedLine.querySelectorAll('.reading-answer-diff-cell')[2],
      ).toHaveClass('reading-answer-diff-gap');

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /^不正解$/ })).toHaveFocus();
      });
    });
  });
});

function renderRevealedReview(item: DueItem) {
  return render(
    <>
      <ReviewSessionPromptBody
        item={item}
        typed=""
        onTypedChange={vi.fn()}
        readingWarn={false}
        kanjiWarn={false}
        onTypedSubmit={vi.fn()}
        revealed
        column="question"
      />
      <ReviewSessionAnswerPanel
        item={item}
        typed=""
        expected=""
        pendingIncorrectDelay={false}
        onJudge={vi.fn()}
        onUndoAnswer={vi.fn()}
      />
    </>,
  );
}

describe('ReviewSessionAnswerPanel in an oral mode', () => {
  it('focuses 正解', () => {
    renderRevealedReview(vocabItem('vocab_oral_en'));

    expect(screen.getByRole('button', { name: /^正解$/ })).toHaveFocus();
  });

  it('offers no way back to the question by default', () => {
    renderRevealedReview(vocabItem('vocab_oral_en'));

    expect(
      screen.queryByRole('button', { name: 'やり直す' }),
    ).not.toBeInTheDocument();
  });

  it('offers a way back to the question when flip-back is asked for', () => {
    render(
      <ReviewSessionAnswerPanel
        item={vocabItem('vocab_oral_en')}
        typed=""
        expected=""
        pendingIncorrectDelay={false}
        onJudge={vi.fn()}
        onUndoAnswer={vi.fn()}
        showFlipBack
      />,
    );

    expect(
      screen.getByRole('button', { name: 'やり直す' }),
    ).toBeInTheDocument();
  });
});

function renderAnswerPanel(typed: string) {
  return render(
    <ReviewSessionAnswerPanel
      item={vocabWordItem}
      typed={typed}
      expected="猫"
      pendingIncorrectDelay={false}
      onJudge={vi.fn()}
      onUndoAnswer={vi.fn()}
    />,
  );
}

describe('ReviewSessionAnswerPanel after typing a word', () => {
  function furiganaOnlyItem(): DueItem {
    return {
      card: {
        id: 'card-furigana-only',
        deckId: 'deck-1',
        kind: 'vocabulary',
        updatedAt: 0,
        content: {
          wordJa: '特殊な製法',
          definitionsEn: ['Manufactured by a special process'],
          images: [],
          exampleSentences: [],
          readings: { 特殊: 'とくしゅ', 製法: 'せいほう' },
        },
      },
      modeId: 'vocab_type_word_from_clue',
      due: 0,
      isLeech: false,
    };
  }

  describe('when the word is right', () => {
    it("shows only the card's answer, with furigana", () => {
      const { container } = renderAnswerPanel('猫');

      expect(screen.queryByText('あなたの答え')).toBeNull();
      // The correct answer carries its reading as furigana.
      expect(container.querySelector('ruby')?.textContent).toBe('猫ねこ');
    });
  });

  describe('when the word is wrong', () => {
    it("shows the typed word against the card's", () => {
      const { container } = renderAnswerPanel('犬');

      expect(
        screen.getByRole('group', { name: /答えの比較/ }),
      ).toBeInTheDocument();
      expect(screen.getByText('正解')).toBeInTheDocument();
      expect(screen.getByText('あなたの答え')).toBeInTheDocument();
      // The correct answer still shows its furigana reading on hover.
      expect(container.querySelector('rt')?.textContent).toBe('ねこ');
    });

    it("shows the furigana map's readings on the correct line", () => {
      const { container } = render(
        <ReviewSessionAnswerPanel
          item={furiganaOnlyItem()}
          typed="特殊な方法"
          expected="特殊な製法"
          pendingIncorrectDelay={false}
          onJudge={vi.fn()}
          onUndoAnswer={vi.fn()}
        />,
      );

      const correct = container.querySelector(
        '[data-reading-diff-line="correct"]',
      )!;
      const rubies = correct.querySelectorAll('.reading-answer-diff-furigana');
      expect(rubies).toHaveLength(2);
      expect(rubies[0]?.querySelector('rt')?.textContent).toBe('とくしゅ');
      expect(rubies[1]?.querySelector('rt')?.textContent).toBe('せいほう');
    });
  });

  describe('working out the furigana', () => {
    it("joins a phrase word's segment readings when it has no whole-word reading", () => {
      const item: DueItem = {
        card: {
          id: 'card-phrase',
          deckId: 'deck-1',
          kind: 'vocabulary',
          updatedAt: 0,
          content: {
            wordJa: '結論に至る',
            readingParts: { 結論: 'けつろん', 至る: 'いたる' },
            definitionsEn: ['to reach a conclusion'],
            images: [],
            exampleSentences: [],
          },
        },
        modeId: 'vocab_type_word_from_clue',
        due: 0,
        isLeech: false,
      };

      const { container } = render(
        <ReviewSessionAnswerPanel
          item={item}
          typed="結論に至る"
          expected="結論に至る"
          pendingIncorrectDelay={false}
          onJudge={vi.fn()}
          onUndoAnswer={vi.fn()}
        />,
      );

      expect(container.querySelector('rt')?.textContent).toBe(
        'けつろんにいたる',
      );
    });

    it('uses the furigana map when the card has no reading', () => {
      const { container } = render(
        <ReviewSessionAnswerPanel
          item={furiganaOnlyItem()}
          typed="特殊な製法"
          expected="特殊な製法"
          pendingIncorrectDelay={false}
          onJudge={vi.fn()}
          onUndoAnswer={vi.fn()}
        />,
      );

      const rubies = container.querySelectorAll('ruby');
      expect(rubies).toHaveLength(2);
      expect(rubies[0]?.textContent).toBe('特殊とくしゅ');
      expect(rubies[1]?.textContent).toBe('製法せいほう');
    });

    it("shows the map's entries when it covers only some kanji", () => {
      const item = furiganaOnlyItem();
      if (item.card.kind === 'vocabulary') {
        item.card.content.readings = { 特殊: 'とくしゅ' };
      }

      const { container } = render(
        <ReviewSessionAnswerPanel
          item={item}
          typed="特殊な製法"
          expected="特殊な製法"
          pendingIncorrectDelay={false}
          onJudge={vi.fn()}
          onUndoAnswer={vi.fn()}
        />,
      );

      const rubies = container.querySelectorAll('ruby');
      expect(rubies).toHaveLength(1);
      expect(rubies[0]?.textContent).toBe('特殊とくしゅ');
      expect(screen.getByRole('group', { name: '答え' }).textContent).toContain(
        '製法',
      );
    });
  });
});

describe('ReviewSessionAnswerPanel showing furigana over a gap answer', () => {
  it('annotates the answer cluster by cluster', () => {
    const item: DueItem = {
      card: {
        id: 'card-construction-partial',
        deckId: 'deck-1',
        kind: 'grammar',
        updatedAt: 0,
        content: {
          sentenceWithGap: '彼は___',
          gapMarker: '___',
          construction: '結論に至る',
          translationEn: 'he came to a conclusion',
          readings: { 結論: 'けつろん' },
          images: [],
        },
      },
      modeId: 'grammar_type_construction',
      due: 0,
      isLeech: false,
    };

    const { container } = render(
      <ReviewSessionAnswerPanel
        item={item}
        typed="結論に至る"
        expected="結論に至る"
        pendingIncorrectDelay={false}
        onJudge={vi.fn()}
        onUndoAnswer={vi.fn()}
      />,
    );

    const rubies = container.querySelectorAll('ruby');
    expect(rubies).toHaveLength(1);
    // けつろん over 結論 only — never stretched over the whole phrase.
    expect(rubies[0]?.textContent).toBe('結論けつろん');
  });
});

function twoGapItem(): DueItem {
  return {
    card: {
      id: 'card-3',
      deckId: 'deck-1',
      kind: 'grammar',
      updatedAt: 0,
      content: {
        sentenceWithGap: '___を___',
        gapMarker: '___',
        construction: '流し, 呼ぶ',
        translationEn: 'Call a carriage',
        readings: {},
        images: [],
      },
    },
    modeId: 'grammar_type_construction',
    due: 0,
    isLeech: false,
  };
}

describe('ReviewSessionAnswerPanel in the gap reading mode', () => {
  function readingItem(): DueItem {
    return {
      card: {
        id: 'card-4',
        deckId: 'deck-1',
        kind: 'grammar',
        updatedAt: 0,
        content: {
          sentenceWithGap: '彼は___と思った',
          gapMarker: '___',
          construction: '結論に至る',
          translationEn: 'he came to a conclusion',
          constructionReadingParts: { 結論: 'けつろん', 至る: 'いたる' },
          readings: {},
          images: [],
        },
      },
      modeId: 'grammar_type_reading',
      due: 0,
      isLeech: false,
    };
  }

  it('shows only the correct answer when every segment matches', async () => {
    render(
      <ReviewSessionAnswerPanel
        item={readingItem()}
        typed="けつろん, いたる"
        expected="けつろん, いたる"
        pendingIncorrectDelay={false}
        onJudge={vi.fn()}
        onUndoAnswer={vi.fn()}
      />,
    );

    expect(screen.getByText('正解')).toBeInTheDocument();
    expect(screen.queryByText('あなたの答え')).not.toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^正解$/ })).toHaveFocus();
    });
  });

  it('focuses 不正解 when the segments run together without a separator', async () => {
    render(
      <ReviewSessionAnswerPanel
        item={readingItem()}
        typed="けつろんいたる"
        expected="けつろん, いたる"
        pendingIncorrectDelay={false}
        onJudge={vi.fn()}
        onUndoAnswer={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^不正解$/ })).toHaveFocus();
    });
  });
});

describe('ReviewSessionAnswerPanel choosing which button to focus for a gap answer', () => {
  it('focuses 不正解 for wrong answers run together without a separator', async () => {
    render(
      <ReviewSessionAnswerPanel
        item={twoGapItem()}
        typed="流し呼ぶ"
        expected="流し, 呼ぶ"
        pendingIncorrectDelay={false}
        onJudge={vi.fn()}
        onUndoAnswer={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^不正解$/ })).toHaveFocus();
    });
  });

  it('focuses 正解 for a matching two-gap answer', async () => {
    render(
      <ReviewSessionAnswerPanel
        item={twoGapItem()}
        typed="流し, 呼ぶ"
        expected="流し, 呼ぶ"
        pendingIncorrectDelay={false}
        onJudge={vi.fn()}
        onUndoAnswer={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^正解$/ })).toHaveFocus();
    });
  });

  it('ignores punctuation for a single-gap answer that itself contains a 、', async () => {
    // The construction is a single gap-filler that happens to contain a
    // Japanese comma as ordinary sentence punctuation, not a multi-gap
    // separator — countGaps is 1, so this must not be treated as multi-part.
    const item: DueItem = {
      card: {
        id: 'card-5',
        deckId: 'deck-1',
        kind: 'grammar',
        updatedAt: 0,
        content: {
          sentenceWithGap: '彼は___と言った',
          gapMarker: '___',
          construction: 'はい、そうです',
          translationEn: "he said, yes that's right",
          readings: {},
          images: [],
        },
      },
      modeId: 'grammar_type_construction',
      due: 0,
      isLeech: false,
    };

    render(
      <ReviewSessionAnswerPanel
        item={item}
        typed="はいそうです"
        expected="はい、そうです"
        pendingIncorrectDelay={false}
        onJudge={vi.fn()}
        onUndoAnswer={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^正解$/ })).toHaveFocus();
    });
  });
});

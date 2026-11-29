import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  ReviewSessionPromptBody,
  type ReviewSessionPromptBodyProps,
} from './ReviewSessionPromptBody';
import type { DueItem } from '../../services/review';

const vocabItem: DueItem = {
  card: {
    id: 'card-1',
    deckId: 'deck-1',
    kind: 'vocabulary',
    updatedAt: 0,
    content: {
      wordJa: '猫',
      reading: 'ねこ',
      definitionsEn: ['cat'],
      images: [],
      exampleSentences: [],
    },
  },
  modeId: 'vocab_type_reading',
  due: 0,
  isLeech: false,
};

const grammarItem: DueItem = {
  card: {
    id: 'card-2',
    deckId: 'deck-1',
    kind: 'grammar',
    updatedAt: 0,
    content: {
      sentenceWithGap: '辞書___探しました',
      gapMarker: '___',
      construction: 'で',
      translationEn: 'I searched in the dictionary',
      readings: {},
      images: [],
    },
  },
  modeId: 'grammar_type_construction',
  due: 0,
  isLeech: false,
};

function stubTouchPrimaryDevice(matches: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation((query: string) => ({
      matches:
        matches &&
        query.includes('hover: none') &&
        query.includes('pointer: coarse'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
}

/** Renders both columns together, matching how ReviewSessionPage composes
 * them pre-reveal — needed for tests that assert on content split across
 * the clue (question) and the typing input (answer). */
function renderBothColumns(
  props: Omit<ReviewSessionPromptBodyProps, 'column'>,
) {
  return render(
    <>
      <ReviewSessionPromptBody {...props} column="question" />
      <ReviewSessionPromptBody {...props} column="answer" />
    </>,
  );
}

describe('ReviewSessionPromptBody', () => {
  describe('focusing the typing input', () => {
    it('focuses it on a device with a mouse or keyboard', () => {
      stubTouchPrimaryDevice(false);
      render(
        <ReviewSessionPromptBody
          item={vocabItem}
          typed=""
          onTypedChange={vi.fn()}
          readingWarn={false}
          kanjiWarn={false}
          onTypedSubmit={vi.fn()}
          column="answer"
        />,
      );

      expect(screen.getByRole('textbox')).toHaveFocus();
      vi.unstubAllGlobals();
    });

    it('leaves it unfocused on a touch-first device', () => {
      stubTouchPrimaryDevice(true);

      render(
        <ReviewSessionPromptBody
          item={vocabItem}
          typed=""
          onTypedChange={vi.fn()}
          readingWarn={false}
          kanjiWarn={false}
          onTypedSubmit={vi.fn()}
          column="answer"
        />,
      );

      expect(screen.getByRole('textbox')).not.toHaveFocus();
      vi.unstubAllGlobals();
    });

    it('leaves an inline gap input unfocused on a touch-first device', () => {
      stubTouchPrimaryDevice(true);

      render(
        <ReviewSessionPromptBody
          item={grammarItem}
          typed=""
          onTypedChange={vi.fn()}
          readingWarn={false}
          kanjiWarn={false}
          onTypedSubmit={vi.fn()}
          column="question"
        />,
      );

      expect(screen.getByLabelText('空欄1')).not.toHaveFocus();
      vi.unstubAllGlobals();
    });
  });

  describe('on a gap card', () => {
    it('puts the typing input where the gap is', () => {
      stubTouchPrimaryDevice(false);

      render(
        <ReviewSessionPromptBody
          item={grammarItem}
          typed=""
          onTypedChange={vi.fn()}
          readingWarn={false}
          kanjiWarn={false}
          onTypedSubmit={vi.fn()}
          column="question"
        />,
      );

      const input = screen.getByLabelText('空欄1');
      const sentence = input.parentElement;

      const nodes = Array.from(sentence?.childNodes ?? []);
      const inputIndex = nodes.indexOf(input);
      expect(inputIndex).toBeGreaterThan(0);
      expect(
        nodes
          .slice(0, inputIndex)
          .map((node) => node.textContent)
          .join(''),
      ).toBe('辞書');
      expect(
        nodes
          .slice(inputIndex + 1)
          .map((node) => node.textContent)
          .join(''),
      ).toBe('探しました');
      expect(screen.getAllByRole('textbox')).toHaveLength(1);
      expect(input).toHaveFocus();
      vi.unstubAllGlobals();
    });

    it('fills the gap with the answer in the say-the-meaning mode', () => {
      const item: DueItem = {
        card: {
          id: 'card-3',
          deckId: 'deck-1',
          kind: 'grammar',
          updatedAt: 0,
          content: {
            sentenceWithGap: 'りんご___、大きい',
            gapMarker: '___',
            construction: 'より',
            translationEn: 'bigger than an apple',
            readings: {},
            images: [],
          },
        },
        modeId: 'grammar_oral_meaning',
        due: 0,
        isLeech: false,
      };

      const { container } = render(
        <ReviewSessionPromptBody
          item={item}
          typed=""
          onTypedChange={vi.fn()}
          readingWarn={false}
          kanjiWarn={false}
          onTypedSubmit={vi.fn()}
          column="question"
        />,
      );

      const sentence = container.querySelector('.ruby-sentence');
      expect(sentence?.textContent).toBe('りんごより、大きい');
      const fill = container.querySelector('.construction-fill');
      expect(fill?.textContent).toBe('より');
    });

    it('fills the gap with plain kanji in the reading mode, asking for each segment', () => {
      const item: DueItem = {
        card: {
          id: 'card-10',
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

      const { container } = renderBothColumns({
        item,
        typed: '',
        onTypedChange: vi.fn(),
        readingWarn: false,
        kanjiWarn: false,
        onTypedSubmit: vi.fn(),
      });

      const fill = container.querySelector('.construction-fill');
      expect(fill?.textContent).toBe('結論に至る');
      expect(fill?.querySelector('ruby')).toBeNull();
      expect(screen.getByLabelText('結論の読み方')).toBeInTheDocument();
      expect(screen.getByLabelText('至るの読み方')).toBeInTheDocument();
      // The meaning sits behind the collapsed expander, not shown up front.
      const toggle = screen.getByRole('button', { name: /意味/ });
      expect(toggle).toHaveAttribute('aria-expanded', 'false');
      const content = document.getElementById(
        toggle.getAttribute('aria-controls') ?? '',
      );
      expect(content).toHaveAttribute('aria-hidden', 'true');
      expect(content).toHaveTextContent('he came to a conclusion');
    });

    it('fills each gap with its own answer in the reading mode', () => {
      const item: DueItem = {
        card: {
          id: 'card-11',
          deckId: 'deck-1',
          kind: 'grammar',
          updatedAt: 0,
          content: {
            sentenceWithGap: '___を___',
            gapMarker: '___',
            construction: '流し, 呼ぶ',
            translationEn: 'call a carriage',
            constructionReadingParts: { 流し: 'ながし', 呼ぶ: 'よぶ' },
            readings: {},
            images: [],
          },
        },
        modeId: 'grammar_type_reading',
        due: 0,
        isLeech: false,
      };

      const { container } = render(
        <ReviewSessionPromptBody
          item={item}
          typed=""
          onTypedChange={vi.fn()}
          readingWarn={false}
          kanjiWarn={false}
          onTypedSubmit={vi.fn()}
          column="question"
        />,
      );

      const fills = Array.from(
        container.querySelectorAll('.construction-fill'),
      );
      expect(fills.map((f) => f.textContent)).toEqual(['流し', '呼ぶ']);
      expect(container.querySelector('.ruby-sentence')?.textContent).toBe(
        '流しを呼ぶ',
      );
    });
  });

  describe('furigana', () => {
    it("shows the furigana map's readings over example sentences", () => {
      const item: DueItem = {
        card: {
          id: 'card-5',
          deckId: 'deck-1',
          kind: 'vocabulary',
          updatedAt: 0,
          content: {
            wordJa: '猫',
            reading: 'ねこ',
            readings: { 大好き: 'だいすき' },
            definitionsEn: ['cat'],
            images: [],
            exampleSentences: ['猫が大好きです。'],
          },
        },
        modeId: 'vocab_oral_en',
        due: 0,
        isLeech: false,
      };

      const { container } = render(
        <ReviewSessionPromptBody
          item={item}
          typed=""
          onTypedChange={vi.fn()}
          readingWarn={false}
          kanjiWarn={false}
          onTypedSubmit={vi.fn()}
          column="question"
        />,
      );

      const sentence = container.querySelector('p.muted .ruby-sentence');
      expect(sentence).not.toBeNull();
      const rubies = Array.from(sentence?.querySelectorAll('ruby') ?? []);
      expect(rubies.map((r) => r.firstChild?.textContent)).toEqual([
        '猫',
        '大好き',
      ]);
      expect(rubies.map((r) => r.querySelector('rt')?.textContent)).toEqual([
        'ねこ',
        'だいすき',
      ]);
    });

    it('keeps the tested reading out of the example-sentence furigana', () => {
      const item: DueItem = {
        card: {
          id: 'card-6',
          deckId: 'deck-1',
          kind: 'vocabulary',
          updatedAt: 0,
          content: {
            wordJa: '猫',
            reading: 'ねこ',
            readings: { 大好き: 'だいすき' },
            definitionsEn: ['cat'],
            images: [],
            exampleSentences: ['猫が大好きです。'],
          },
        },
        modeId: 'vocab_type_reading',
        due: 0,
        isLeech: false,
      };

      render(
        <ReviewSessionPromptBody
          item={item}
          typed=""
          onTypedChange={vi.fn()}
          readingWarn={false}
          kanjiWarn={false}
          onTypedSubmit={vi.fn()}
          column="question"
        />,
      );

      const toggle = screen.getByRole('button', { name: /意味・例文・画像/ });
      const sentence = document.getElementById(
        toggle.getAttribute('aria-controls') ?? '',
      );
      expect(sentence).not.toBeNull();
      const rubies = Array.from(sentence?.querySelectorAll('ruby') ?? []);
      // The unrelated word's explicit reading still shows as a hint...
      expect(rubies.map((r) => r.firstChild?.textContent)).toEqual(['大好き']);
      // ...but the tested word itself is plain text, not furigana-annotated.
      expect(sentence?.textContent).toContain('猫');
      expect(
        Array.from(sentence?.querySelectorAll('rt') ?? []).map(
          (rt) => rt.textContent,
        ),
      ).not.toContain('ねこ');
    });

    it('shows per-segment furigana over a phrase word in the say-the-meaning mode', () => {
      const item: DueItem = {
        card: {
          id: 'card-7',
          deckId: 'deck-1',
          kind: 'vocabulary',
          updatedAt: 0,
          content: {
            wordJa: '結論に至る',
            readings: { 結論: 'けつろん', 至る: 'いたる' },
            definitionsEn: ['to reach a conclusion'],
            images: [],
            exampleSentences: [],
          },
        },
        modeId: 'vocab_oral_en',
        due: 0,
        isLeech: false,
      };

      const { container } = render(
        <ReviewSessionPromptBody
          item={item}
          typed=""
          onTypedChange={vi.fn()}
          readingWarn={false}
          kanjiWarn={false}
          onTypedSubmit={vi.fn()}
          column="question"
        />,
      );

      const prompt = container.querySelector('.prompt-main');
      const rubies = Array.from(prompt?.querySelectorAll('ruby') ?? []);
      expect(rubies.map((r) => r.firstChild?.textContent)).toEqual([
        '結論',
        '至る',
      ]);
      expect(rubies.map((r) => r.querySelector('rt')?.textContent)).toEqual([
        'けつろん',
        'いたる',
      ]);
      expect(prompt?.textContent).toBe('結論けつろんに至るいたる');
    });

    it("keeps a phrase word's own reading ahead of a partial map", () => {
      const item: DueItem = {
        card: {
          id: 'card-7c',
          deckId: 'deck-1',
          kind: 'vocabulary',
          updatedAt: 0,
          content: {
            wordJa: '結論に至る',
            // The whole-word reading of a phrase card lives here, not in
            // `reading` — a partial map must not outrank it either.
            readingParts: { 結論: 'けつろん', 至る: 'いたる' },
            readings: { 至: 'いた' },
            definitionsEn: ['to reach a conclusion'],
            images: [],
            exampleSentences: [],
          },
        },
        modeId: 'vocab_oral_en',
        due: 0,
        isLeech: false,
      };

      const { container } = render(
        <ReviewSessionPromptBody
          item={item}
          typed=""
          onTypedChange={vi.fn()}
          readingWarn={false}
          kanjiWarn={false}
          onTypedSubmit={vi.fn()}
          column="question"
        />,
      );

      const prompt = container.querySelector('.prompt-main');
      const rubies = Array.from(prompt?.querySelectorAll('ruby') ?? []);
      expect(rubies.map((r) => r.firstChild?.textContent)).toEqual([
        '結論に至る',
      ]);
      expect(rubies[0]?.querySelector('rt')?.textContent).toBe(
        'けつろんにいたる',
      );
    });

    it('annotates the kanji the map covers and leaves the rest bare', () => {
      const item: DueItem = {
        card: {
          id: 'card-7b',
          deckId: 'deck-1',
          kind: 'vocabulary',
          updatedAt: 0,
          content: {
            wordJa: '結論に至る',
            readings: { 結論: 'けつろん' },
            definitionsEn: ['to reach a conclusion'],
            images: [],
            exampleSentences: [],
          },
        },
        modeId: 'vocab_oral_en',
        due: 0,
        isLeech: false,
      };

      const { container } = render(
        <ReviewSessionPromptBody
          item={item}
          typed=""
          onTypedChange={vi.fn()}
          readingWarn={false}
          kanjiWarn={false}
          onTypedSubmit={vi.fn()}
          column="question"
        />,
      );

      const prompt = container.querySelector('.prompt-main');
      const rubies = Array.from(prompt?.querySelectorAll('ruby') ?? []);
      expect(rubies.map((r) => r.firstChild?.textContent)).toEqual(['結論']);
      expect(prompt?.textContent).toBe('結論けつろんに至る');
    });

    it('prefers a furigana map that covers every kanji in the word over the tested reading', () => {
      const item: DueItem = {
        card: {
          id: 'card-12',
          deckId: 'deck-1',
          kind: 'vocabulary',
          updatedAt: 0,
          content: {
            wordJa: '猫',
            reading: 'ねこ',
            readings: { 猫: 'ネコ' },
            definitionsEn: ['cat'],
            images: [],
            exampleSentences: [],
          },
        },
        modeId: 'vocab_oral_en',
        due: 0,
        isLeech: false,
      };

      const { container } = render(
        <ReviewSessionPromptBody
          item={item}
          typed=""
          onTypedChange={vi.fn()}
          readingWarn={false}
          kanjiWarn={false}
          onTypedSubmit={vi.fn()}
          column="question"
        />,
      );

      const rt = container.querySelector('.prompt-main rt');
      expect(rt?.textContent).toBe('ネコ');
    });

    it("uses the tested reading when the furigana map misses some of the word's kanji", () => {
      const item: DueItem = {
        card: {
          id: 'card-13',
          deckId: 'deck-1',
          kind: 'vocabulary',
          updatedAt: 0,
          content: {
            wordJa: '猫',
            reading: 'ねこ',
            readings: {},
            definitionsEn: ['cat'],
            images: [],
            exampleSentences: [],
          },
        },
        modeId: 'vocab_oral_en',
        due: 0,
        isLeech: false,
      };

      const { container } = render(
        <ReviewSessionPromptBody
          item={item}
          typed=""
          onTypedChange={vi.fn()}
          readingWarn={false}
          kanjiWarn={false}
          onTypedSubmit={vi.fn()}
          column="question"
        />,
      );

      const rt = container.querySelector('.prompt-main rt');
      expect(rt?.textContent).toBe('ねこ');
    });

    it('splits furigana per kanji for a phrase word tested as one whole reading', () => {
      const item: DueItem = {
        card: {
          id: 'card-14',
          deckId: 'deck-1',
          kind: 'vocabulary',
          updatedAt: 0,
          content: {
            wordJa: '結論に至る',
            reading: 'けつろんにいたる',
            readings: { 結論: 'けつろん', 至: 'いた' },
            definitionsEn: ['reach a conclusion'],
            images: [],
            exampleSentences: [],
          },
        },
        modeId: 'vocab_oral_en',
        due: 0,
        isLeech: false,
      };

      const { container } = render(
        <ReviewSessionPromptBody
          item={item}
          typed=""
          onTypedChange={vi.fn()}
          readingWarn={false}
          kanjiWarn={false}
          onTypedSubmit={vi.fn()}
          column="question"
        />,
      );

      const rubies = Array.from(
        container.querySelectorAll('.prompt-main ruby'),
      );
      expect(rubies.map((r) => r.textContent)).toEqual([
        '結論けつろん',
        '至いた',
      ]);
    });
  });

  describe('the meaning, examples and images disclosure', () => {
    it('opens and closes on click', async () => {
      const user = userEvent.setup();
      const item: DueItem = {
        card: {
          id: 'card-6b',
          deckId: 'deck-1',
          kind: 'vocabulary',
          updatedAt: 0,
          content: {
            wordJa: '猫',
            reading: 'ねこ',
            definitionsEn: ['cat'],
            images: [],
            exampleSentences: [],
          },
        },
        modeId: 'vocab_type_reading',
        due: 0,
        isLeech: false,
      };

      render(
        <ReviewSessionPromptBody
          item={item}
          typed=""
          onTypedChange={vi.fn()}
          readingWarn={false}
          kanjiWarn={false}
          onTypedSubmit={vi.fn()}
          column="question"
        />,
      );

      const toggle = screen.getByRole('button', {
        name: /意味・例文・画像/,
      });
      const content = document.getElementById(
        toggle.getAttribute('aria-controls') ?? '',
      );
      expect(toggle).toHaveAttribute('aria-expanded', 'false');
      expect(content).toHaveAttribute('aria-hidden', 'true');

      await user.click(toggle);

      expect(toggle).toHaveAttribute('aria-expanded', 'true');
      expect(content).toHaveAttribute('aria-hidden', 'false');

      await user.click(toggle);

      expect(toggle).toHaveAttribute('aria-expanded', 'false');
      expect(content).toHaveAttribute('aria-hidden', 'true');
    });

    it('closes when the prompt restarts, but not when focus just comes back', async () => {
      const user = userEvent.setup();
      const item: DueItem = {
        card: {
          id: 'c1',
          deckId: 'd1',
          kind: 'vocabulary',
          updatedAt: 0,
          content: {
            wordJa: '猫',
            reading: 'ねこ',
            definitionsEn: ['cat'],
            images: [],
            exampleSentences: [],
          },
        },
        modeId: 'vocab_type_reading',
        due: 0,
        isLeech: false,
      };
      const props = {
        item,
        typed: '',
        onTypedChange: vi.fn(),
        readingWarn: false,
        kanjiWarn: false,
        onTypedSubmit: vi.fn(),
        column: 'question' as const,
      };

      const { rerender } = render(
        <ReviewSessionPromptBody
          {...props}
          promptFocusToken={1}
          promptRefocusToken={0}
        />,
      );

      const toggle = screen.getByRole('button', { name: /意味・例文・画像/ });
      await user.click(toggle);
      expect(toggle).toHaveAttribute('aria-expanded', 'true');

      // Focus coming back to the prompt (the duplicate modal closing) must
      // leave the hints the user opened alone...
      rerender(
        <ReviewSessionPromptBody
          {...props}
          promptFocusToken={1}
          promptRefocusToken={1}
        />,
      );
      expect(
        screen.getByRole('button', { name: /意味・例文・画像/ }),
      ).toHaveAttribute('aria-expanded', 'true');

      // ...but the prompt actually restarting (undo back to this card) hides
      // them again, so the answer isn't sitting there on the retry.
      rerender(
        <ReviewSessionPromptBody
          {...props}
          promptFocusToken={2}
          promptRefocusToken={1}
        />,
      );
      expect(
        screen.getByRole('button', { name: /意味・例文・画像/ }),
      ).toHaveAttribute('aria-expanded', 'false');
    });
  });

  describe('reading a phrase word', () => {
    it('asks for each segment separately, hiding them from the example furigana', () => {
      const item: DueItem = {
        card: {
          id: 'card-8',
          deckId: 'deck-1',
          kind: 'vocabulary',
          updatedAt: 0,
          content: {
            wordJa: '結論に至る',
            readingParts: { 結論: 'けつろん', 至る: 'いたる' },
            readings: { 結論: 'けつろん', 至る: 'いたる' },
            definitionsEn: ['to reach a conclusion'],
            images: [],
            exampleSentences: ['彼は結論に至るのが早い。'],
          },
        },
        modeId: 'vocab_type_reading',
        due: 0,
        isLeech: false,
      };

      renderBothColumns({
        item,
        typed: '',
        onTypedChange: vi.fn(),
        readingWarn: false,
        kanjiWarn: false,
        onTypedSubmit: vi.fn(),
      });

      expect(screen.getByLabelText('結論の読み方')).toBeInTheDocument();
      expect(screen.getByLabelText('至るの読み方')).toBeInTheDocument();
      expect(screen.getAllByRole('textbox')).toHaveLength(2);

      const toggle = screen.getByRole('button', {
        name: /意味・例文・画像/,
      });
      const content = document.getElementById(
        toggle.getAttribute('aria-controls') ?? '',
      );
      expect(content?.querySelectorAll('ruby')).toHaveLength(0);
    });

    it('combines the segment answers into one comma-separated answer', async () => {
      const user = userEvent.setup();
      const item: DueItem = {
        card: {
          id: 'card-9',
          deckId: 'deck-1',
          kind: 'vocabulary',
          updatedAt: 0,
          content: {
            wordJa: '結論に至る',
            readingParts: { 結論: 'けつろん', 至る: 'いたる' },
            definitionsEn: [],
            images: [],
            exampleSentences: [],
          },
        },
        modeId: 'vocab_type_reading',
        due: 0,
        isLeech: false,
      };

      render(<StatefulPromptBody item={item} column="answer" />);

      await user.type(screen.getByLabelText('結論の読み方'), 'けつろん');
      await user.type(screen.getByLabelText('至るの読み方'), 'いたる');

      expect(
        screen.getByLabelText<HTMLInputElement>('結論の読み方').value,
      ).toBe('けつろん');
      expect(
        screen.getByLabelText<HTMLInputElement>('至るの読み方').value,
      ).toBe('いたる');
    });
  });

  describe('validation warnings', () => {
    it('asks for kanji in a type-the-word answer that has none', () => {
      render(
        <ReviewSessionPromptBody
          item={{ ...vocabItem, modeId: 'vocab_type_word_from_clue' }}
          typed="ねこ"
          onTypedChange={vi.fn()}
          readingWarn={false}
          kanjiWarn
          onTypedSubmit={vi.fn()}
          column="answer"
        />,
      );

      expect(screen.getByText(/漢字が必要/)).toBeInTheDocument();
    });

    it('asks for kanji in a gap answer that has none', () => {
      const noInlineGapItem: DueItem = {
        ...grammarItem,
        card: {
          id: 'card-3',
          deckId: 'deck-1',
          kind: 'grammar',
          updatedAt: 0,
          content: {
            sentenceWithGap: 'そこで探しました',
            gapMarker: '___',
            construction: '辞書',
            translationEn: '',
            readings: {},
            images: [],
          },
        },
      };

      render(
        <ReviewSessionPromptBody
          item={noInlineGapItem}
          typed="じしょ"
          onTypedChange={vi.fn()}
          readingWarn={false}
          kanjiWarn
          onTypedSubmit={vi.fn()}
          column="answer"
        />,
      );

      expect(screen.getByText(/漢字が必要/)).toBeInTheDocument();
    });

    it('points out a missed doubled n in a reading answer', () => {
      render(
        <ReviewSessionPromptBody
          item={vocabItem}
          typed="うねいしゃ"
          onTypedChange={vi.fn()}
          readingWarn={false}
          kanjiWarn={false}
          nWarn
          onTypedSubmit={vi.fn()}
          column="answer"
        />,
      );

      expect(screen.getByText(/抜けているようです/)).toBeInTheDocument();
    });
  });
});

const twoGapItem: DueItem = {
  card: {
    id: 'card-4',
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

function StatefulPromptBody({
  item,
  column,
}: {
  item: DueItem;
  column: ReviewSessionPromptBodyProps['column'];
}) {
  const [typed, setTyped] = useState('');
  return (
    <ReviewSessionPromptBody
      item={item}
      typed={typed}
      onTypedChange={setTyped}
      readingWarn={false}
      kanjiWarn={false}
      onTypedSubmit={vi.fn()}
      column={column}
    />
  );
}

describe('ReviewSessionPromptBody with several gaps', () => {
  it('shows one input per gap', () => {
    stubTouchPrimaryDevice(false);

    render(
      <ReviewSessionPromptBody
        item={twoGapItem}
        typed=""
        onTypedChange={vi.fn()}
        readingWarn={false}
        kanjiWarn={false}
        onTypedSubmit={vi.fn()}
        column="question"
      />,
    );

    expect(screen.getByLabelText('空欄1')).toBeInTheDocument();
    expect(screen.getByLabelText('空欄2')).toBeInTheDocument();
    expect(screen.getAllByRole('textbox')).toHaveLength(2);
    vi.unstubAllGlobals();
  });

  it('combines the gap answers into one comma-separated answer', async () => {
    const user = userEvent.setup();
    render(<StatefulPromptBody item={twoGapItem} column="question" />);

    await user.type(screen.getByLabelText('空欄1'), '流し');
    await user.type(screen.getByLabelText('空欄2'), '呼ぶ');

    expect(screen.getByLabelText<HTMLInputElement>('空欄1').value).toBe('流し');
    expect(screen.getByLabelText<HTMLInputElement>('空欄2').value).toBe('呼ぶ');
  });

  it("shows each gap's own answer once revealed", () => {
    render(
      <ReviewSessionPromptBody
        item={twoGapItem}
        typed="流し, 呼ぶ"
        onTypedChange={vi.fn()}
        readingWarn={false}
        kanjiWarn={false}
        onTypedSubmit={vi.fn()}
        revealed
        column="question"
      />,
    );

    const fills = screen
      .getAllByText((_, el) => el?.className === 'gap-filled')
      .map((el) => el.textContent);
    expect(fills).toEqual(['流し', '呼ぶ']);
  });
});

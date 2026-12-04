import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { AnswerComparison, computeRowRanges } from './AnswerComparison';

describe('AnswerComparison', () => {
  describe('comparing answers', () => {
    it('shows only the correct answer when yours is right', () => {
      render(<AnswerComparison typed="ねこ" expected="ねこ" />);
      const group = screen.getByRole('group', { name: '答え' });
      expect(within(group).getByText('正解')).toBeInTheDocument();
      expect(within(group).getByText('正解です')).toBeInTheDocument();
      expect(within(group).queryByText('あなたの答え')).not.toBeInTheDocument();
      expect(within(group).getByText('ねこ')).toBeInTheDocument();
    });

    it('shows the correct answer and yours, with a gap where yours is missing a character', () => {
      render(<AnswerComparison typed="しゅかん" expected="しゅんかん" />);
      const group = screen.getByRole('group', { name: '答えの比較' });

      expect(within(group).getByLabelText('正解')).toHaveTextContent(
        'しゅんかん',
      );
      expect(within(group).getByLabelText('あなたの答え')).toHaveTextContent(
        'しゅ-かん',
      );
    });
  });

  describe('furigana', () => {
    it('is shown on a correct answer with kanji', () => {
      const { container } = render(
        <AnswerComparison typed="猫" expected="猫" reading="ねこ" />,
      );
      expect(container.querySelector('ruby')?.textContent).toBe('猫ねこ');
      expect(container.querySelector('rt')?.textContent).toBe('ねこ');
    });

    it('is shown on the correct line when yours is wrong', () => {
      const { container } = render(
        <AnswerComparison typed="犬" expected="猫" reading="ねこ" />,
      );
      expect(screen.getByText('あなたの答え')).toBeInTheDocument();
      expect(container.querySelector('rt')?.textContent).toBe('ねこ');
    });

    it('is left off a kana-only answer', () => {
      const { container } = render(
        <AnswerComparison typed="いぬ" expected="ねこ" reading="" />,
      );
      expect(container.querySelector('ruby')).toBeNull();
    });

    it("is left off when there's neither a reading nor a covering map", () => {
      const { container } = render(
        <AnswerComparison
          typed="方法"
          expected="製法"
          readings={{ 特殊: 'とくしゅ' }}
        />,
      );
      expect(container.querySelector('rt')).toBeNull();
    });

    it('is split per kanji cluster when a readings map covers a correct answer', () => {
      const { container } = render(
        <AnswerComparison
          typed="緩やかな風"
          expected="緩やかな風"
          reading="ゆるやかなかぜ"
          readings={{ 緩: 'ゆる', 風: 'かぜ' }}
        />,
      );
      const rubies = container.querySelectorAll('ruby');
      expect(rubies).toHaveLength(2);
      expect(rubies[0]?.textContent).toBe('緩ゆる');
      expect(rubies[1]?.textContent).toBe('風かぜ');
    });

    it('is split per kanji cluster when a readings map covers the answer and yours is wrong', () => {
      render(
        <AnswerComparison
          typed="緩やかな空"
          expected="緩やかな風"
          reading="ゆるやかなかぜ"
          readings={{ 緩: 'ゆる', 風: 'かぜ' }}
        />,
      );
      const furigana = screen.getByLabelText('正解').querySelectorAll('rt');
      expect([...furigana].map((rt) => rt.textContent)).toEqual([
        'ゆる',
        'かぜ',
      ]);
    });

    it('comes from the readings map alone when there is no whole-word reading', () => {
      const { container } = render(
        <AnswerComparison
          typed="特殊な製法"
          expected="特殊な製法"
          readings={{ 特殊: 'とくしゅ', 製法: 'せいほう' }}
        />,
      );
      const rubies = container.querySelectorAll('ruby');
      expect(rubies).toHaveLength(2);
      expect(rubies[0]?.textContent).toBe('特殊とくしゅ');
      expect(rubies[1]?.textContent).toBe('製法せいほう');
    });

    it("covers only the clusters the map covers when there's no whole-word reading", () => {
      const { container } = render(
        <AnswerComparison
          typed="特殊な製法"
          expected="特殊な製法"
          readings={{ 特殊: 'とくしゅ' }}
        />,
      );
      const rubies = container.querySelectorAll('ruby');
      expect(rubies).toHaveLength(1);
      expect(rubies[0]?.textContent).toBe('特殊とくしゅ');
      expect(container.textContent).toContain('製法');
    });

    it('keeps the whole-word reading when the map covers only part of the answer', () => {
      // 人=ひと (written for an example sentence) must not override 大人=おとな.
      const { container } = render(
        <AnswerComparison
          typed="大人"
          expected="大人"
          reading="おとな"
          readings={{ 人: 'ひと' }}
        />,
      );
      const rubies = container.querySelectorAll('ruby');
      expect(rubies).toHaveLength(1);
      expect(rubies[0]?.textContent).toBe('大人おとな');
    });

    it('uses the whole-word reading when the map annotates nothing', () => {
      const { container } = render(
        <AnswerComparison
          typed="緩やかな風"
          expected="緩やかな風"
          reading="ゆるやかなかぜ"
          readings={{ 結論: 'けつろん' }}
        />,
      );
      const rubies = container.querySelectorAll('ruby');
      expect(rubies).toHaveLength(1);
      expect(rubies[0]?.textContent).toBe('緩やかな風ゆるやかなかぜ');
    });
  });

  describe('screen reader description', () => {
    it('reads out the readings map as one reading when yours is wrong', () => {
      render(
        <AnswerComparison
          typed="特殊な方法"
          expected="特殊な製法"
          readings={{ 特殊: 'とくしゅ', 製法: 'せいほう' }}
        />,
      );
      expect(screen.getByLabelText('正解')).toHaveAccessibleDescription(
        'とくしゅなせいほう',
      );
    });

    it('is only given when the whole answer has a reading', () => {
      const covered = render(
        <AnswerComparison
          typed="特殊な方法"
          expected="特殊な製法"
          readings={{ 特殊: 'とくしゅ', 製法: 'せいほう' }}
        />,
      );
      expect(
        within(covered.container).getByLabelText('正解'),
      ).toHaveAccessibleDescription('とくしゅなせいほう');

      const partial = render(
        <AnswerComparison
          typed="特殊な方法"
          expected="特殊な製法"
          readings={{ 特殊: 'とくしゅ' }}
        />,
      );
      // Announcing "とくしゅな製法" would read raw kanji out as the pronunciation.
      expect(
        within(partial.container).getByLabelText('正解'),
      ).toHaveAccessibleDescription('');
    });
  });
});

describe('computeRowRanges', () => {
  it('keeps a diff that fits on one row', () => {
    expect(computeRowRanges(5, 10, [])).toEqual([[0, 5]]);
  });

  it('splits a long diff into rows of at most perRow columns', () => {
    expect(computeRowRanges(20, 8, [])).toEqual([
      [0, 8],
      [8, 16],
      [16, 20],
    ]);
  });

  it('moves a furigana group that would straddle a row break onto the next row', () => {
    expect(computeRowRanges(10, 5, [{ start: 3, end: 6, text: 'x' }])).toEqual([
      [0, 3],
      [3, 8],
      [8, 10],
    ]);
  });

  it('still splits a group wider than a whole row', () => {
    expect(computeRowRanges(10, 4, [{ start: 0, end: 9, text: 'x' }])).toEqual([
      [0, 4],
      [4, 8],
      [8, 10],
    ]);
  });
});

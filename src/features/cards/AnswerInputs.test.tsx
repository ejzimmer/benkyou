import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { AnswerInputs } from './AnswerInputs';

function Harness({ initial = [] as string[] }) {
  const [main, setMain] = useState('猫');
  const [alternates, setAlternates] = useState(initial);
  return (
    <>
      <AnswerInputs
        label="日本語で"
        renderPrimaryInput={(id) => (
          <input
            id={id}
            value={main}
            onChange={(e) => setMain(e.target.value)}
          />
        )}
        alternates={alternates}
        onAlternatesChange={setAlternates}
      />
      <output>{JSON.stringify(alternates)}</output>
    </>
  );
}

describe('AnswerInputs', () => {
  describe('when it first renders', () => {
    it('labels the main input and offers only a + button', () => {
      render(<Harness />);
      expect(screen.getByLabelText('日本語で')).toHaveValue('猫');
      expect(screen.getByRole('button')).toHaveAccessibleName('答えを追加');
    });
  });

  describe('clicking +', () => {
    it('adds a focused input under the last one', async () => {
      const user = userEvent.setup();
      render(<Harness />);
      await user.click(screen.getByRole('button', { name: '答えを追加' }));
      const second = screen.getByLabelText('日本語で（2）');
      expect(second).toHaveFocus();
      await user.type(second, 'ねこ');
      await user.click(screen.getByRole('button', { name: '答えを追加' }));
      expect(screen.getByLabelText('日本語で（3）')).toHaveFocus();
    });

    it('keeps a single + button after the last input', async () => {
      const user = userEvent.setup();
      render(<Harness initial={['ねこ']} />);
      await user.click(screen.getByRole('button', { name: '答えを追加' }));

      const addButton = screen.getByRole('button', { name: '答えを追加' });
      const lastInput = screen.getByLabelText('日本語で（3）');
      expect(
        lastInput.compareDocumentPosition(addButton) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });
  });

  describe('clicking ×', () => {
    it('removes that input and its contents', async () => {
      const user = userEvent.setup();
      render(<Harness initial={['ねこ', 'ネコ']} />);
      await user.click(
        screen.getByRole('button', { name: '日本語で（2）を削除' }),
      );
      expect(
        screen
          .getAllByRole('textbox')
          .map((input) => (input as HTMLInputElement).value),
      ).toEqual(['猫', 'ネコ']);
      expect(screen.getByRole('status')).toHaveTextContent('["ネコ"]');
    });

    it('moves focus to the input above', async () => {
      const user = userEvent.setup();
      render(<Harness initial={['ねこ', 'ネコ']} />);
      await user.click(
        screen.getByRole('button', { name: '日本語で（3）を削除' }),
      );
      expect(screen.getByLabelText('日本語で（2）')).toHaveFocus();
      await user.click(
        screen.getByRole('button', { name: '日本語で（2）を削除' }),
      );
      expect(screen.getByLabelText('日本語で')).toHaveFocus();
    });
  });
});

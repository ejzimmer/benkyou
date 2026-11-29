import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StartSession } from './StartSession';

describe('StartSession', () => {
  describe('while the count is loading', () => {
    it('shows a busy placeholder for the session', () => {
      render(
        <StartSession
          count={undefined}
          noun="lessons"
          shortcutKey="l"
          onStart={vi.fn()}
        />,
      );

      expect(
        screen.getByText('Loading', { exact: false }).closest('[aria-busy]'),
      ).toHaveTextContent('Loading lessons');
    });

    it('ignores the keyboard shortcut', async () => {
      const onStart = vi.fn();
      render(
        <StartSession
          count={undefined}
          noun="lessons"
          shortcutKey="l"
          onStart={onStart}
        />,
      );

      await userEvent.keyboard('l');

      expect(onStart).not.toHaveBeenCalled();
    });
  });

  describe('when there are sessions to start', () => {
    it('starts one from the keyboard shortcut', async () => {
      const onStart = vi.fn();
      render(
        <StartSession
          count={3}
          noun="reviews"
          shortcutKey="r"
          onStart={onStart}
        />,
      );

      await userEvent.keyboard('r');

      expect(onStart).toHaveBeenCalled();
    });

    it('starts one from the button', async () => {
      const onStart = vi.fn();
      render(
        <StartSession
          count={3}
          noun="reviews"
          shortcutKey="r"
          onStart={onStart}
        />,
      );

      await userEvent.click(
        screen.getByRole('button', { name: 'Start 3 reviews' }),
      );

      expect(onStart).toHaveBeenCalled();
    });
  });
});

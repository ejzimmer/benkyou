import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { resetDatabase } from '../../test/db';
import { saveWritingText } from '../../services/writing';
import { useFakeClock } from '../../test/fakeClock';
import { WritingTab } from './WritingTab';

const saturdayMorning = Temporal.ZonedDateTime.from(
  '2026-12-12T09:00[Australia/Melbourne]',
);
const saturday = saturdayMorning.toPlainDate();
const writing = '映画を見た。とても面白いでした。';
const adjectiveHint = 'い-adjectives form their past tense differently.';

function answerFromLanguageTool(matches: { offset: number; length: number }[]) {
  const fetchFromServer = vi.fn(async () => Response.json({ matches }));
  vi.stubGlobal('fetch', fetchFromServer);
  return fetchFromServer;
}

async function openSheetAndCheck() {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  await saveWritingText(saturday, writing);
  render(<WritingTab />);
  const sheet = await screen.findByRole<HTMLTextAreaElement>('textbox');
  await user.click(
    screen.getByRole('button', { name: 'Check spelling and grammar' }),
  );
  return { user, sheet };
}

function putCaretAt(sheet: HTMLTextAreaElement, position: number) {
  sheet.focus();
  sheet.setSelectionRange(position, position);
  fireEvent.select(sheet);
}

describe('checking the writing', () => {
  beforeEach(async () => {
    await resetDatabase();
    useFakeClock(saturdayMorning);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe('with the caret on a flagged slip', () => {
    it('shows a hint for it', async () => {
      answerFromLanguageTool([]);
      const { sheet } = await openSheetAndCheck();

      putCaretAt(sheet, writing.indexOf('いでした') + 1);

      expect(screen.getByRole('status')).toHaveTextContent(adjectiveHint);
    });

    it('leaves the writing as it was', async () => {
      answerFromLanguageTool([]);
      const { sheet } = await openSheetAndCheck();

      putCaretAt(sheet, writing.indexOf('いでした') + 1);

      expect(sheet).toHaveValue(writing);
    });
  });

  describe('after the slip is rewritten', () => {
    it('drops its hint', async () => {
      answerFromLanguageTool([]);
      const { user, sheet } = await openSheetAndCheck();
      const slipEnd = writing.indexOf('でした') + 3;
      putCaretAt(sheet, slipEnd);
      const hint = screen.getByRole('status');

      await user.type(sheet, '{Backspace}{Backspace}{Backspace}', {
        initialSelectionStart: slipEnd,
        initialSelectionEnd: slipEnd,
      });
      putCaretAt(sheet, writing.indexOf('いでした') + 1);

      expect(hint).not.toBeInTheDocument();
    });
  });

  describe('when nothing is found', () => {
    it('says so on the button', async () => {
      answerFromLanguageTool([]);
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      await saveWritingText(saturday, '映画を見た。面白かった。');
      render(<WritingTab />);
      await screen.findByRole('textbox');

      await user.click(
        screen.getByRole('button', { name: 'Check spelling and grammar' }),
      );

      expect(
        await screen.findByRole('button', { name: 'Checked: nothing found' }),
      ).toBeInTheDocument();
    });
  });

  describe('when LanguageTool flags something', () => {
    it('shows a hint without its correction', async () => {
      answerFromLanguageTool([{ offset: 0, length: 2 }]);
      const { sheet } = await openSheetAndCheck();

      await vi.waitFor(() => {
        putCaretAt(sheet, 1);
        expect(screen.getByRole('status')).toHaveTextContent(
          'Something here may be off.',
        );
      });
    });
  });

  describe('when LanguageTool can’t be reached', () => {
    it('still shows the device’s own hints', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => {
          throw new TypeError('Failed to fetch');
        }),
      );
      const { sheet } = await openSheetAndCheck();

      putCaretAt(sheet, writing.indexOf('いでした') + 1);

      expect(screen.getByRole('status')).toHaveTextContent(adjectiveHint);
    });
  });

  describe('while offline', () => {
    it('checks on the device without asking LanguageTool', async () => {
      const fetchFromServer = answerFromLanguageTool([]);
      vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
      const { sheet } = await openSheetAndCheck();

      putCaretAt(sheet, writing.indexOf('いでした') + 1);

      expect(screen.getByRole('status')).toHaveTextContent(adjectiveHint);
      expect(fetchFromServer).not.toHaveBeenCalled();
    });
  });
});

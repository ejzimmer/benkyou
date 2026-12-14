import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../../lib/auth/AuthContext';
import { db } from '../../lib/db/schema';
import { loadWritingEntry } from '../../services/writing';
import { resetDatabase } from '../../test/db';
import { useFakeClock } from '../../test/fakeClock';
import { CardSyncProvider } from '../cardSync/CardSyncContext';
import { CardEditPage } from '../cards/CardEditPage';
import { WritingTab } from './WritingTab';

vi.mock('../../lib/firebase', () => ({
  getFirebaseApp: () => null,
  getFirestoreDb: () => null,
  isFirebaseConfigured: () => false,
}));

const saturdayMorning = Temporal.ZonedDateTime.from(
  '2026-12-12T09:00[Australia/Melbourne]',
);
const friday = Temporal.PlainDate.from('2026-12-11');
const writing = '映画を見た。とても面白いでした。';

function renderWritingTab() {
  render(
    <MemoryRouter initialEntries={['/writing']}>
      <AuthProvider>
        <CardSyncProvider>
          <Routes>
            <Route path="/writing" element={<WritingTab />} />
            <Route path="/cards/new" element={<CardEditPage />} />
          </Routes>
        </CardSyncProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
}

function setUpUser() {
  return userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
}

async function openFriday(user: ReturnType<typeof setUpUser>) {
  await user.click(
    await screen.findByRole('button', { name: '12月11日（金） · 10 min' }),
  );
  return screen.findByRole('heading', { name: '12月11日（金）' });
}

function selectWords(words: string) {
  const textNode = [...document.querySelectorAll('p[lang="ja"]')]
    .flatMap((paragraph) => [...paragraph.childNodes])
    .find((node) => node.textContent?.includes(words))!;
  const start = textNode.textContent!.indexOf(words);
  const range = document.createRange();
  range.setStart(textNode, start);
  range.setEnd(textNode, start + words.length);
  act(() => {
    document.getSelection()!.removeAllRanges();
    document.getSelection()!.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
  });
}

async function seedCorrection(tag: string) {
  await db.writingEntries.update(friday.toString(), {
    corrections: [
      {
        id: 'adjective',
        start: 9,
        end: 15,
        original: '面白いでした',
        correction: '面白かったです',
        tag,
      },
    ],
  });
}

describe('correcting past writing', () => {
  beforeEach(async () => {
    await resetDatabase();
    useFakeClock(saturdayMorning);
    Range.prototype.getBoundingClientRect = () => new DOMRect();
    await db.writingEntries.put({
      date: friday.toString(),
      text: writing,
      secondsWritten: 600,
      updatedAt: 0,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('after selecting some words', () => {
    it('offers their correction, starting from the words as written', async () => {
      const user = setUpUser();
      renderWritingTab();
      await openFriday(user);

      selectWords('面白いでした');

      expect(
        await screen.findByRole('textbox', { name: 'Correction' }),
      ).toHaveValue('面白いでした');
    });

    it('saves the correction with what went wrong', async () => {
      const user = setUpUser();
      renderWritingTab();
      await openFriday(user);
      selectWords('面白いでした');

      const correction = await screen.findByRole('textbox', {
        name: 'Correction',
      });
      await user.clear(correction);
      await user.type(correction, '面白かったです');
      await user.type(
        screen.getByRole('textbox', { name: 'What went wrong' }),
        'い-adjective past',
      );
      await user.click(screen.getByRole('button', { name: 'Save correction' }));

      expect(
        await screen.findByRole('button', {
          name: '面白いでした, corrected to 面白かったです',
        }),
      ).toBeInTheDocument();
      expect((await loadWritingEntry(friday))?.corrections).toEqual([
        {
          id: expect.any(String),
          start: 9,
          end: 15,
          original: '面白いでした',
          correction: '面白かったです',
          tag: 'い-adjective past',
        },
      ]);
    });

    it('suggests earlier tags that match what’s typed', async () => {
      await seedCorrection('い-adjective past');
      const user = setUpUser();
      renderWritingTab();
      await openFriday(user);
      selectWords('映画');

      await user.type(
        await screen.findByRole('textbox', { name: 'What went wrong' }),
        'past',
      );
      await user.click(
        within(screen.getByRole('list', { name: 'Earlier tags' })).getByRole(
          'button',
          { name: 'い-adjective past' },
        ),
      );

      expect(
        screen.getByRole('textbox', { name: 'What went wrong' }),
      ).toHaveValue('い-adjective past');
    });
  });

  describe('tapping a correction', () => {
    it('makes a gap-fill card from it', async () => {
      await seedCorrection('い-adjective past');
      const user = setUpUser();
      renderWritingTab();
      await openFriday(user);

      await user.click(
        await screen.findByRole('button', {
          name: '面白いでした, corrected to 面白かったです',
        }),
      );
      await user.click(screen.getByRole('button', { name: 'Make card' }));

      expect(await screen.findByLabelText('問題文')).toHaveValue('とても___。');
      expect(screen.getByLabelText('答え')).toHaveValue('面白かったです');
    });

    it('keeps a changed tag when the popup is closed', async () => {
      await seedCorrection('adjective');
      const user = setUpUser();
      renderWritingTab();
      await openFriday(user);
      await user.click(
        await screen.findByRole('button', {
          name: '面白いでした, corrected to 面白かったです',
        }),
      );
      const tag = screen.getByRole('textbox', { name: 'What went wrong' });

      await user.clear(tag);
      await user.type(tag, 'い-adjective past');
      await user.keyboard('{Escape}');

      await vi.waitFor(async () =>
        expect((await loadWritingEntry(friday))?.corrections[0].tag).toBe(
          'い-adjective past',
        ),
      );
    });

    it('deletes it', async () => {
      await seedCorrection('い-adjective past');
      const user = setUpUser();
      renderWritingTab();
      await openFriday(user);
      const corrected = await screen.findByRole('button', {
        name: '面白いでした, corrected to 面白かったです',
      });

      await user.click(corrected);
      await user.click(
        screen.getByRole('button', { name: 'Delete correction' }),
      );

      await vi.waitFor(() => expect(corrected).not.toBeInTheDocument());
      expect((await loadWritingEntry(friday))?.text).toBe(writing);
    });
  });
});

describe('the corrections panel', () => {
  beforeEach(async () => {
    await resetDatabase();
    useFakeClock(saturdayMorning);
    await db.writingEntries.bulkPut([
      {
        date: '2026-12-10',
        text: '寒いだから。',
        secondsWritten: 300,
        corrections: [
          {
            id: 'cold',
            start: 0,
            end: 5,
            original: '寒いだから',
            correction: '寒いから',
            tag: 'plain form before から',
          },
        ],
        updatedAt: 0,
      },
      {
        date: '2026-12-11',
        text: '高いだから、コーヒーをを飲んだ。',
        secondsWritten: 300,
        corrections: [
          {
            id: 'expensive',
            start: 0,
            end: 5,
            original: '高いだから',
            correction: '高いから',
            tag: 'plain form before から',
          },
          {
            id: 'particle',
            start: 10,
            end: 12,
            original: 'をを',
            correction: 'を',
            tag: 'を twice',
          },
        ],
        updatedAt: 0,
      },
    ]);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('lists the tags, most used first', async () => {
    const user = setUpUser();
    renderWritingTab();

    await user.click(
      await screen.findByRole('button', { name: 'Corrections' }),
    );

    const panel = screen.getByRole('dialog', { name: 'Corrections' });
    expect(
      within(panel)
        .getAllByRole('button', { expanded: false })
        .map((button) => button.textContent),
    ).toEqual(['plain form before から2', 'を twice1']);
  });

  it('lists every correction with a tag once the tag is opened', async () => {
    const user = setUpUser();
    renderWritingTab();
    await user.click(
      await screen.findByRole('button', { name: 'Corrections' }),
    );

    await user.click(
      screen.getByRole('button', { name: /plain form before から/ }),
    );

    expect(
      within(screen.getByRole('list', { name: 'plain form before から' }))
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['高いだから → 高いから12/11', '寒いだから → 寒いから12/10']);
  });
});

describe('correcting today’s writing', () => {
  beforeEach(async () => {
    await resetDatabase();
    useFakeClock(saturdayMorning);
    Range.prototype.getBoundingClientRect = () => new DOMRect();
    await db.writingEntries.put({
      date: '2026-12-12',
      text: '寒いだから、家にいた。',
      secondsWritten: 600,
      updatedAt: 0,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('shows the correction above the words once saved', async () => {
    const user = setUpUser();
    renderWritingTab();
    await screen.findByRole('textbox', { name: '12月12日（土）' });

    await user.click(screen.getByRole('button', { name: 'Correct' }));
    selectWords('寒いだから');
    const correction = await screen.findByRole('textbox', {
      name: 'Correction',
    });
    await user.clear(correction);
    await user.type(correction, '寒いから');
    await user.click(screen.getByRole('button', { name: 'Save correction' }));

    expect(
      await screen.findByRole('button', {
        name: '寒いだから, corrected to 寒いから',
      }),
    ).toBeInTheDocument();
  });

  it('goes back to the editable writing', async () => {
    const user = setUpUser();
    renderWritingTab();
    await screen.findByRole('textbox', { name: '12月12日（土）' });
    await user.click(screen.getByRole('button', { name: 'Correct' }));

    await user.click(screen.getByRole('button', { name: 'Write' }));

    expect(screen.getByRole('textbox', { name: '12月12日（土）' })).toHaveValue(
      '寒いだから、家にいた。',
    );
  });

  it('corrects what was just typed', async () => {
    const user = setUpUser();
    renderWritingTab();
    await user.type(
      await screen.findByRole('textbox', { name: '12月12日（土）' }),
      'でも暑いでした。',
    );

    await user.click(screen.getByRole('button', { name: 'Correct' }));
    selectWords('暑いでした');
    await user.click(
      await screen.findByRole('button', { name: 'Save correction' }),
    );

    await vi.waitFor(async () =>
      expect(
        (await loadWritingEntry(saturdayMorning.toPlainDate()))?.corrections,
      ).toEqual([expect.objectContaining({ start: 13, end: 18 })]),
    );
    expect((await loadWritingEntry(saturdayMorning.toPlainDate()))?.text).toBe(
      '寒いだから、家にいた。でも暑いでした。',
    );
  });
});

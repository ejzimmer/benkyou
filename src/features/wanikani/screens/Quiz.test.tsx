import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { WaniKaniClient } from '../api/client';
import type {
  Assignment,
  Resource,
  StudyMaterial,
  Subject,
} from '../api/types';
import { clearDatabase } from '../data/db';
import type { StudyItem } from '../data/studyItem';
import { getSynonyms } from '../synonyms/getSynonyms';
import { Quiz } from './Quiz';

const persimmon: StudyItem = {
  assignment: {
    id: 10,
    data: { subject_id: 1, subject_type: 'radical' },
  } as Resource<Assignment>,
  subject: {
    id: 1,
    object: 'radical',
    url: '',
    data_updated_at: '2026-10-01T00:00:00Z',
    data: {
      level: 1,
      slug: 'persimmon',
      characters: '柿',
      meanings: [
        { meaning: 'Persimmon', primary: true, accepted_answer: true },
      ],
      auxiliary_meanings: [],
      meaning_mnemonic: '',
      lesson_position: 0,
      spaced_repetition_system_id: 1,
      hidden_at: null,
      document_url: '',
    },
  } as Resource<Subject>,
};

const fire: StudyItem = {
  assignment: {
    id: 20,
    data: { subject_id: 2, subject_type: 'kanji' },
  } as Resource<Assignment>,
  subject: {
    id: 2,
    object: 'kanji',
    url: '',
    data_updated_at: '2026-10-01T00:00:00Z',
    data: {
      level: 1,
      slug: '火',
      characters: '火',
      meanings: [
        { meaning: 'Fire', primary: true, accepted_answer: true },
        { meaning: 'Flame', primary: false, accepted_answer: true },
      ],
      readings: [
        {
          reading: 'か',
          primary: true,
          accepted_answer: true,
          type: 'onyomi',
        },
      ],
      auxiliary_meanings: [],
      meaning_mnemonic: '',
      lesson_position: 0,
      spaced_repetition_system_id: 1,
      hidden_at: null,
      document_url: '',
    },
  } as Resource<Subject>,
};

function makeWaniKani(status = 200) {
  const fetch = vi.fn((_url: string | URL | Request, init?: RequestInit) => {
    const { study_material } = JSON.parse(String(init?.body)) as {
      study_material: Partial<StudyMaterial>;
    };
    if (status !== 200)
      return Promise.resolve(Response.json({ error: 'No' }, { status }));
    return Promise.resolve(
      Response.json({
        id: 50,
        object: 'study_material',
        url: '',
        data_updated_at: '2026-10-01T00:00:00Z',
        data: {
          subject_id: 1,
          subject_type: 'radical',
          meaning_note: null,
          reading_note: null,
          meaning_synonyms: [],
          hidden: false,
          ...study_material,
        },
      }),
    );
  });
  return new WaniKaniClient('t', { fetch: fetch as typeof globalThis.fetch });
}

function renderQuiz(client: WaniKaniClient, queue = [persimmon]) {
  const onItemComplete = vi.fn();
  render(
    <Quiz
      queue={queue}
      client={client}
      onItemComplete={onItemComplete}
      completedLabel="reviewed"
      onExit={vi.fn()}
    />,
  );
  return { onItemComplete };
}

async function answerWrongly(answer: string) {
  await userEvent.type(screen.getByRole('textbox'), answer);
  await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
}

describe('Quiz', () => {
  beforeEach(() => clearDatabase());

  describe('adding a wrong meaning as a synonym', () => {
    it('saves it as a synonym and counts the answer as correct', async () => {
      const { onItemComplete } = renderQuiz(makeWaniKani());
      await answerWrongly('kaki fruit');

      await userEvent.click(
        screen.getByRole('button', { name: 'Add as synonym' }),
      );

      expect(await screen.findByText('reviewed · 100% correct')).toBeVisible();
      expect(onItemComplete).toHaveBeenCalledWith(
        expect.objectContaining({ incorrectMeaningAnswers: 0 }),
      );
      expect(await getSynonyms(1)).toEqual(['kaki fruit']);
    });

    it('keeps the answer wrong and says why when WaniKani refuses it', async () => {
      const { onItemComplete } = renderQuiz(makeWaniKani(403));
      await answerWrongly('kaki fruit');

      await userEvent.click(
        screen.getByRole('button', { name: 'Add as synonym' }),
      );

      expect(
        await screen.findByText('Token can’t edit synonyms'),
      ).toBeVisible();
      expect(screen.getByRole('textbox')).toHaveValue('kaki fruit');
      expect(screen.getByRole('textbox')).toHaveAttribute(
        'aria-invalid',
        'true',
      );
      expect(onItemComplete).not.toHaveBeenCalled();
    });
  });

  describe('after a wrong reading', () => {
    beforeEach(async () => {
      const askReadingFirst = 0.99;
      vi.spyOn(Math, 'random').mockReturnValue(askReadingFirst);
      renderQuiz(makeWaniKani(), [fire]);
      await answerWrongly('hi');
    });

    it('shows the meaning when asked', async () => {
      const showMeaning = screen.getByRole('button', { name: 'Show meaning' });

      await userEvent.click(showMeaning);

      expect(screen.getByText('Fire, Flame')).toBeVisible();
      expect(showMeaning).toHaveAttribute('aria-pressed', 'true');
    });

    it('hides the meaning again on a second press', async () => {
      const showMeaning = screen.getByRole('button', { name: 'Show meaning' });
      await userEvent.click(showMeaning);
      const meaning = screen.getByText('Fire, Flame');

      await userEvent.click(showMeaning);

      expect(meaning).not.toBeInTheDocument();
      expect(showMeaning).toHaveAttribute('aria-pressed', 'false');
    });
  });
});

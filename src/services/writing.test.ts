import { beforeEach, describe, expect, it } from 'vitest';
import { resetDatabase } from '../test/db';
import {
  addWritingCorrection,
  addWritingSeconds,
  changeWritingCorrectionTag,
  continueWritingFrom,
  deleteWritingCorrection,
  loadAllWritingCorrections,
  loadWritingEntry,
  loadWritingPiece,
  saveWritingText,
} from './writing';

const saturday = Temporal.PlainDate.from('2026-12-12');
const sunday = saturday.add({ days: 1 });
const monday = saturday.add({ days: 2 });

describe('writing entries', () => {
  beforeEach(resetDatabase);

  describe('saving a day’s text', () => {
    it('loads back the text saved for that day', async () => {
      await saveWritingText(saturday, '今日は雨だった。');

      const entry = await loadWritingEntry(saturday);

      expect(entry?.text).toBe('今日は雨だった。');
      expect(entry?.date.equals(saturday)).toBe(true);
    });

    it('keeps each day’s writing separate', async () => {
      await saveWritingText(saturday, '土曜日');
      await saveWritingText(saturday.add({ days: 1 }), '日曜日');

      expect((await loadWritingEntry(saturday))?.text).toBe('土曜日');
    });

    describe('when the day already has writing', () => {
      it('replaces the text with the newer version', async () => {
        await saveWritingText(saturday, '今日は');
        await saveWritingText(saturday, '今日は雨だった。');

        expect((await loadWritingEntry(saturday))?.text).toBe(
          '今日は雨だった。',
        );
      });
    });
  });

  describe('adding time spent writing', () => {
    it('adds to the day’s total', async () => {
      await addWritingSeconds(saturday, 300);
      await addWritingSeconds(saturday, 45);

      expect((await loadWritingEntry(saturday))?.secondsWritten).toBe(345);
    });

    it('keeps the day’s text', async () => {
      await saveWritingText(saturday, '雨');
      await addWritingSeconds(saturday, 60);

      expect((await loadWritingEntry(saturday))?.text).toBe('雨');
    });

    describe('then saving new text', () => {
      it('keeps the time already written', async () => {
        await addWritingSeconds(saturday, 60);
        await saveWritingText(saturday, '雨');

        expect((await loadWritingEntry(saturday))?.secondsWritten).toBe(60);
      });
    });
  });

  describe('continuing an earlier piece', () => {
    beforeEach(async () => {
      await saveWritingText(saturday, 'パン屋ができた。');
      await addWritingSeconds(saturday, 600);
    });

    it('copies the earlier piece into the day', async () => {
      await continueWritingFrom(sunday, saturday);

      const entry = await loadWritingEntry(sunday);
      expect(entry?.text).toBe('パン屋ができた。');
      expect(entry?.continuedFrom?.equals(saturday)).toBe(true);
    });

    it('leaves the earlier day as it was', async () => {
      await continueWritingFrom(sunday, saturday);
      await saveWritingText(sunday, 'パン屋ができた。また行った。');

      const earlier = await loadWritingEntry(saturday);
      expect(earlier?.text).toBe('パン屋ができた。');
      expect(earlier?.secondsWritten).toBe(600);
    });

    describe('when the day already has writing', () => {
      beforeEach(async () => {
        await saveWritingText(sunday, '雨');
        await addWritingSeconds(sunday, 120);
        await continueWritingFrom(sunday, saturday);
      });

      it('replaces its text', async () => {
        expect((await loadWritingEntry(sunday))?.text).toBe('パン屋ができた。');
      });

      it('keeps the time already written that day', async () => {
        expect((await loadWritingEntry(sunday))?.secondsWritten).toBe(120);
      });
    });

    describe('then writing more', () => {
      it('keeps where the piece came from', async () => {
        await continueWritingFrom(sunday, saturday);
        await saveWritingText(sunday, 'パン屋ができた。また行った。');
        await addWritingSeconds(sunday, 60);

        const entry = await loadWritingEntry(sunday);
        expect(entry?.continuedFrom?.equals(saturday)).toBe(true);
      });
    });
  });

  describe('loading a piece', () => {
    it('lists every day it was worked on, oldest first', async () => {
      await saveWritingText(saturday, 'パン屋');
      await continueWritingFrom(sunday, saturday);
      await continueWritingFrom(monday, sunday);

      const piece = await loadWritingPiece(monday);

      expect(piece.map((entry) => entry.date.toString())).toEqual([
        '2026-12-12',
        '2026-12-13',
        '2026-12-14',
      ]);
    });

    describe('when the day began a new piece', () => {
      it('holds only that day', async () => {
        await saveWritingText(saturday, 'パン屋');
        await saveWritingText(sunday, '雨');

        const piece = await loadWritingPiece(sunday);

        expect(piece.map((entry) => entry.text)).toEqual(['雨']);
      });
    });
  });

  describe('correcting a day’s writing', () => {
    const particleFix = {
      start: 4,
      end: 6,
      original: 'をを',
      correction: 'を',
      tag: 'を twice',
    };

    beforeEach(() => saveWritingText(saturday, 'コーヒーをを飲んだ。'));

    it('keeps the correction with the day', async () => {
      await addWritingCorrection(saturday, particleFix);

      expect((await loadWritingEntry(saturday))?.corrections).toEqual([
        { ...particleFix, id: expect.any(String) },
      ]);
    });

    it('keeps the correction on its words when text is added before them', async () => {
      await addWritingCorrection(saturday, particleFix);

      await saveWritingText(saturday, '朝、コーヒーをを飲んだ。');

      expect((await loadWritingEntry(saturday))?.corrections).toEqual([
        { ...particleFix, id: expect.any(String), start: 6, end: 8 },
      ]);
    });

    it('keeps the correction when the day’s text is saved again', async () => {
      await addWritingCorrection(saturday, particleFix);

      await saveWritingText(saturday, 'コーヒーをを飲んだ。');

      expect((await loadWritingEntry(saturday))?.corrections).toHaveLength(1);
    });

    describe('when a new correction overlaps an earlier one', () => {
      it('replaces the earlier one', async () => {
        await addWritingCorrection(saturday, particleFix);

        await addWritingCorrection(saturday, {
          start: 0,
          end: 6,
          original: 'コーヒーをを',
          correction: 'コーヒーを',
        });

        expect(
          (await loadWritingEntry(saturday))?.corrections.map(
            ({ original }) => original,
          ),
        ).toEqual(['コーヒーをを']);
      });
    });

    it('changes a correction’s tag', async () => {
      await addWritingCorrection(saturday, particleFix);
      const [{ id }] = (await loadWritingEntry(saturday))!.corrections;

      await changeWritingCorrectionTag(saturday, id, 'doubled particle');

      expect((await loadWritingEntry(saturday))?.corrections[0].tag).toBe(
        'doubled particle',
      );
    });

    it('deletes a correction', async () => {
      await addWritingCorrection(saturday, particleFix);
      const [{ id }] = (await loadWritingEntry(saturday))!.corrections;

      await deleteWritingCorrection(saturday, id);

      expect((await loadWritingEntry(saturday))?.corrections).toEqual([]);
    });

    it('lists every day’s corrections, newest day first', async () => {
      await addWritingCorrection(saturday, particleFix);
      await saveWritingText(sunday, '寒いだから。');
      await addWritingCorrection(sunday, {
        start: 0,
        end: 5,
        original: '寒いだから',
        correction: '寒いから',
      });

      expect(
        (await loadAllWritingCorrections()).map(({ date, correction }) => [
          date.toString(),
          correction.original,
        ]),
      ).toEqual([
        ['2026-12-13', '寒いだから'],
        ['2026-12-12', 'をを'],
      ]);
    });
  });
});

import { describe, expect, it } from 'vitest';
import type {
  Assignment,
  Resource,
  SpacedRepetitionSystem,
  Subject,
} from '../api/types';
import type { SessionItem } from '../quiz/session';
import { getFeedEntry } from './getFeedEntry';

const system: SpacedRepetitionSystem = {
  name: 'Default',
  description: '',
  unlocking_stage_position: 0,
  starting_stage_position: 1,
  passing_stage_position: 5,
  burning_stage_position: 9,
  stages: [],
};
const srsSystems = new Map([[1, system]]);

function makeReviewedItem(
  srsStage: number,
  incorrectAnswers: number,
): SessionItem {
  return {
    assignment: {
      id: 7,
      data: { subject_id: 7, srs_stage: srsStage },
    } as Resource<Assignment>,
    subject: {
      id: 7,
      data: { characters: '火', spaced_repetition_system_id: 1 },
    } as unknown as Resource<Subject>,
    isMeaningDone: true,
    isReadingDone: true,
    incorrectMeaningAnswers: incorrectAnswers,
    incorrectReadingAnswers: 0,
  };
}

describe('getFeedEntry', () => {
  describe('when an Enlightened item is answered correctly', () => {
    it('shows it burning', () => {
      expect(getFeedEntry(makeReviewedItem(8, 0), srsSystems)).toEqual({
        id: 7,
        characters: '火',
        isUp: true,
        stageName: 'Burned',
        isBurned: true,
      });
    });
  });

  describe('when an Enlightened item is answered wrongly', () => {
    it('shows it dropping without burning', () => {
      expect(getFeedEntry(makeReviewedItem(8, 1), srsSystems)).toEqual({
        id: 7,
        characters: '火',
        isUp: false,
        stageName: 'Guru 2',
        isBurned: false,
      });
    });
  });

  describe('when a Master item is answered correctly', () => {
    it('shows it moving up without burning', () => {
      expect(getFeedEntry(makeReviewedItem(7, 0), srsSystems)).toEqual({
        id: 7,
        characters: '火',
        isUp: true,
        stageName: 'Enlightened',
        isBurned: false,
      });
    });
  });
});

import { describe, expect, it } from 'vitest';
import { Rating } from 'ts-fsrs';
import { convertResponseTimeToGrade } from './time-to-rating';

describe('convertResponseTimeToGrade', () => {
  it('maps incorrect to Again regardless of mode', () => {
    expect(convertResponseTimeToGrade('vocab_oral_en', 100, false)).toBe(
      Rating.Again,
    );
    expect(
      convertResponseTimeToGrade('grammar_type_construction', 999_000, false),
    ).toBe(Rating.Again);
  });

  it('oral: fast reveal → Easy', () => {
    expect(convertResponseTimeToGrade('vocab_oral_en', 500, true)).toBe(
      Rating.Easy,
    );
  });

  it('grammar typing tolerates longer reveal than oral for same FSRS tier', () => {
    expect(
      convertResponseTimeToGrade('grammar_type_construction', 25_000, true),
    ).toBe(Rating.Good);
    expect(convertResponseTimeToGrade('vocab_oral_en', 25_000, true)).toBe(
      Rating.Hard,
    );
  });

  it('null timing → Good when correct', () => {
    expect(convertResponseTimeToGrade('vocab_type_reading', null, true)).toBe(
      Rating.Good,
    );
  });

  it('correct but very slow → Hard, never Again', () => {
    expect(convertResponseTimeToGrade('vocab_oral_en', 999_000, true)).toBe(
      Rating.Hard,
    );
    expect(
      convertResponseTimeToGrade('grammar_type_construction', 999_000, true),
    ).toBe(Rating.Hard);
  });
});

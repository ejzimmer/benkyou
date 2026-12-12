import { describe, expect, it } from 'vitest';
import { containsKanji } from './kanji';

describe('containsKanji', () => {
  it('is false for kana only', () => {
    expect(containsKanji('すし')).toBe(false);
  });

  it('is true for CJK unified ideographs', () => {
    expect(containsKanji('寿司')).toBe(true);
    expect(containsKanji('勉強する')).toBe(true);
  });

  it('is true for a kanji outside the Basic Multilingual Plane', () => {
    expect(containsKanji('𠮟る')).toBe(true);
  });
});

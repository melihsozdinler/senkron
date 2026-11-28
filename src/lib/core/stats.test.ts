import { describe, expect, it } from 'vitest';
import { describeStats, textStats } from './stats';

describe('textStats', () => {
  it.each([
    ['', 0, 0],
    ['one', 1, 3],
    ['two words', 2, 9],
    ['  spaced\n\nout\ttext  ', 3, 18],
    ['# Heading\n\n- item', 2, 15],
    ['--- *** > #', 0, 11],
    ['İstanbul’da çay', 2, 15],
    ['日本語 テキスト', 2, 8],
    ['emoji 👍 ok', 2, 10]
  ])('%j has %i words and %i characters', (text, words, characters) => {
    expect(textStats(text)).toEqual({ words, characters });
  });
});

describe('describeStats', () => {
  it('uses singular and plural forms and groups thousands', () => {
    expect(describeStats({ words: 1, characters: 1 })).toBe('1 word · 1 character');
    expect(describeStats({ words: 0, characters: 12345 })).toBe('0 words · 12,345 characters');
    expect(describeStats({ words: 2, characters: 1234 }, 'tr')).toBe('2 kelime · 1.234 karakter');
  });
});

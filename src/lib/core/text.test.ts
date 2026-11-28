import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { foldCase } from './text';

describe('foldCase', () => {
  it.each([
    ['Hello World', 'hello world'],
    ['İstanbul', 'istanbul'],
    ['ISTANBUL', 'istanbul'],
    ['ılık', 'ilik'],
    ['ÇAĞRI', 'çağri'],
    ['Straße', 'straße'],
    ['日本語', '日本語']
  ])('%s -> %s', (text, expected) => {
    expect(foldCase(text)).toBe(expected);
  });

  it('never changes the length, so positions stay valid', () => {
    fc.assert(fc.property(fc.string({ unit: 'grapheme' }), (text) => foldCase(text).length === text.length));
  });
});

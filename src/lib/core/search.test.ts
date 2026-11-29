import { describe, expect, it } from 'vitest';
import { countMatches, positionOf, searchText } from './search';

describe('searchText', () => {
  it('finds one match per line with its line and column', () => {
    const matches = searchText('alpha\nbeta alpha alpha\n\ngamma', 'alpha');
    expect(matches.map((m) => [m.line, m.column])).toEqual([
      [1, 0],
      [2, 5]
    ]);
    expect(matches[1].preview).toBe('beta alpha alpha');
    expect(matches[1].preview.slice(matches[1].previewFrom, matches[1].previewTo)).toBe('alpha');
  });

  it('ignores case, including Turkish letters, and trims the query', () => {
    expect(searchText('Go to İSTANBUL today', ' istanbul ')).toHaveLength(1);
    expect(searchText('ilik su', 'ILIK')).toHaveLength(1);
    expect(searchText('Hello', 'HELLO')[0].column).toBe(0);
  });

  it('counts like the editor for a byte-order mark and old Mac line endings', () => {
    expect(searchText('\uFEFFneedle here', 'needle')[0]).toMatchObject({
      column: 0,
      preview: 'needle here'
    });
    expect(searchText('a\rb x\rc x', 'x').map((m) => [m.line, m.column])).toEqual([
      [2, 2],
      [3, 2]
    ]);
  });

  it('handles Windows line endings', () => {
    expect(searchText('a\r\nb x\r\nc', 'x').map((m) => m.line)).toEqual([2]);
  });

  it('shortens long lines around the match', () => {
    const line = `${'a'.repeat(100)} needle ${'b'.repeat(200)}`;
    const [match] = searchText(line, 'needle');
    expect(match.column).toBe(101);
    expect(match.preview.startsWith('…')).toBe(true);
    expect(match.preview.endsWith('…')).toBe(true);
    expect(match.preview.length).toBeLessThan(150);
    expect(match.preview.slice(match.previewFrom, match.previewTo)).toBe('needle');
  });

  it('returns nothing for an empty query or no match, and respects the limit', () => {
    expect(searchText('text', '  ')).toEqual([]);
    expect(searchText('text', 'zzz')).toEqual([]);
    expect(searchText('x\n'.repeat(50), 'x', 5)).toHaveLength(5);
    expect(searchText('x\n'.repeat(50), 'x')).toHaveLength(20);
  });
});

describe('positionOf', () => {
  const text = 'one\ntwo three\n\nfour';

  it.each([
    [1, 0, 0],
    [2, 4, 8],
    [3, 0, 14],
    [4, 2, 17]
  ])('line %i column %i -> %i', (line, column, expected) => {
    expect(positionOf(text, line, column)).toBe(expected);
  });

  it('stays inside the line and the document', () => {
    expect(positionOf(text, 1, 99)).toBe(3);
    expect(positionOf(text, 99, 0)).toBe(text.length);
    expect(positionOf(text, 4, 99)).toBe(text.length);
  });

  it('agrees with searchText', () => {
    const [match] = searchText(text, 'three');
    expect(text.slice(positionOf(text, match.line, match.column)).startsWith('three')).toBe(true);
  });
});

describe('countMatches', () => {
  it('adds up the matches of every file', () => {
    const file = (count: number) => ({ path: '', name: '', matches: searchText('x\n'.repeat(count), 'x') });
    expect(countMatches([file(2), file(3)])).toBe(5);
    expect(countMatches([])).toBe(0);
  });
});

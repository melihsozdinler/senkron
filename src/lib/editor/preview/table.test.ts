import { describe, expect, it } from 'vitest';
import { parseTable, splitRow } from './table';

describe('splitRow', () => {
  it.each([
    ['| a | b |', ['a', 'b']],
    ['a | b', ['a', 'b']],
    ['|a|b|', ['a', 'b']],
    ['  | a |  b  |  ', ['a', 'b']],
    ['| a | |', ['a', '']],
    ['| | b |', ['', 'b']],
    ['| a \\| b | c |', ['a | b', 'c']],
    ['| a | b \\|', ['a', 'b |']],
    ['| only |', ['only']],
    ['|', []],
    ['', ['']]
  ])('%s', (line, cells) => {
    expect(splitRow(line)).toEqual(cells);
  });
});

describe('parseTable', () => {
  it('reads header, alignment and rows', () => {
    expect(parseTable(['| a | b | c | d |', '|:--|:-:|--:|---|', '| 1 | 2 | 3 | 4 |'])).toEqual({
      header: ['a', 'b', 'c', 'd'],
      align: ['left', 'center', 'right', null],
      rows: [['1', '2', '3', '4']]
    });
  });

  it('pads short rows and drops extra cells', () => {
    const table = parseTable(['| a | b |', '|---|---|', '| 1 |', '| 1 | 2 | 3 |']);
    expect(table?.rows).toEqual([
      ['1', ''],
      ['1', '2']
    ]);
  });

  it('accepts a table with no body rows', () => {
    expect(parseTable(['a | b', '--|--'])?.rows).toEqual([]);
  });

  it.each([
    ['a single line', ['| a |']],
    ['a bad delimiter row', ['| a |', '| x |']],
    ['a column count mismatch', ['| a | b |', '|---|']],
    ['no lines', []]
  ])('rejects %s', (_name, lines) => {
    expect(parseTable(lines)).toBeNull();
  });
});

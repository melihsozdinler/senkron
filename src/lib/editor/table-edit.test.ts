import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  alignColumn,
  cellIndex,
  cellRange,
  deleteColumn,
  deleteRow,
  formatGrid,
  insertColumn,
  insertRow,
  toGrid,
  type Grid
} from './table-edit';

const SOURCE = ['| Name | Qty |', '|:--|--:|', '| Tea | 2 |', '|Coffee a\\|b|10|'];
const grid = () => toGrid(SOURCE) as Grid;

describe('toGrid and formatGrid', () => {
  it('reads a table as rows, the header first', () => {
    expect(grid()).toEqual({
      rows: [
        ['Name', 'Qty'],
        ['Tea', '2'],
        ['Coffee a|b', '10']
      ],
      align: ['left', 'right']
    });
    expect(toGrid(['not a table'])).toBeNull();
  });

  it('lines the columns up, each the way it is aligned', () => {
    expect(formatGrid(grid())).toEqual([
      '| Name        | Qty |',
      '| :---------- | --: |',
      '| Tea         |   2 |',
      '| Coffee a\\|b |  10 |'
    ]);
    const centred = alignColumn(alignColumn(grid(), 0, 'center'), 1, null);
    expect(formatGrid(centred)).toEqual([
      '|    Name     | Qty |',
      '| :---------: | --- |',
      '|     Tea     | 2   |',
      '| Coffee a\\|b | 10  |'
    ]);
  });

  it('reads back what it wrote', () => {
    const cell = fc.stringMatching(/^[a-z|çğ ]{0,6}$/).map((text) => text.trim());
    const align = fc.constantFrom('left', 'center', 'right', null);
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 4 }),
        fc.integer({ min: 1, max: 4 }),
        fc.infiniteStream(cell),
        fc.infiniteStream(align),
        (columns, rows, cells, aligns) => {
          const made: Grid = {
            rows: Array.from({ length: rows }, () => [...cells.take(columns)]),
            align: [...aligns.take(columns)]
          };
          const lines = formatGrid(made);
          expect(new Set(lines.map((line) => line.length)).size).toBe(1);
          expect(toGrid(lines)).toEqual(made);
        }
      )
    );
  });

  it('says where the text of a cell is', () => {
    const lines = formatGrid(grid());
    const text = (row: number, column: number) => {
      const range = cellRange(grid(), row, column);
      return lines[row === 0 ? 0 : row + 1].slice(range.from, range.to);
    };
    expect(text(0, 0)).toBe('Name');
    expect(text(1, 1)).toBe('2');
    expect(text(2, 0)).toBe('Coffee a\\|b');
    expect(text(2, 1)).toBe('10');
    const centred = alignColumn(grid(), 0, 'center');
    const range = cellRange(centred, 1, 0);
    expect(formatGrid(centred)[2].slice(range.from, range.to)).toBe('Tea');
  });
});

describe('cellIndex', () => {
  it('counts the cells before a position', () => {
    const line = '| a | b\\|c | d |';
    expect(cellIndex(line, 0, 3)).toBe(0);
    expect(cellIndex(line, 3, 3)).toBe(0);
    expect(cellIndex(line, 6, 3)).toBe(1);
    expect(cellIndex(line, 10, 3)).toBe(1);
    expect(cellIndex(line, line.length, 3)).toBe(2);
  });

  it('copes with a table without borders or with an indent', () => {
    expect(cellIndex('a | b', 0, 2)).toBe(0);
    expect(cellIndex('a | b', 5, 2)).toBe(1);
    expect(cellIndex('  | a | b |', 1, 2)).toBe(0);
    expect(cellIndex('  | a | b |', 9, 2)).toBe(1);
  });
});

describe('changing the shape', () => {
  it('adds a row anywhere but above the header', () => {
    expect(insertRow(grid(), 0).rows[1]).toEqual(['', '']);
    expect(insertRow(grid(), 2).rows.map((row) => row[0])).toEqual([
      'Name',
      'Tea',
      '',
      'Coffee a|b'
    ]);
    expect(insertRow(grid(), 99).rows[3]).toEqual(['', '']);
  });

  it('removes a row but never the header', () => {
    expect(deleteRow(grid(), 1).rows).toHaveLength(2);
    expect(deleteRow(grid(), 0)).toEqual(grid());
    expect(deleteRow(grid(), 9)).toEqual(grid());
  });

  it('adds a column with no alignment', () => {
    const wider = insertColumn(grid(), 1);
    expect(wider.align).toEqual(['left', null, 'right']);
    expect(wider.rows[1]).toEqual(['Tea', '', '2']);
    expect(insertColumn(grid(), 99).align).toEqual(['left', 'right', null]);
    expect(insertColumn(grid(), -1).align).toEqual([null, 'left', 'right']);
  });

  it('removes a column but never the last one', () => {
    const narrow = deleteColumn(grid(), 0);
    expect(narrow).toEqual({ rows: [['Qty'], ['2'], ['10']], align: ['right'] });
    expect(deleteColumn(narrow, 0)).toEqual(narrow);
    expect(deleteColumn(grid(), 5)).toEqual(grid());
  });

  it('aligns a column, and takes the alignment off when asked twice', () => {
    expect(alignColumn(grid(), 1, 'center').align).toEqual(['left', 'center']);
    expect(alignColumn(grid(), 0, 'left').align).toEqual([null, 'right']);
  });
});

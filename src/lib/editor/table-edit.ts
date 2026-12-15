import { parseTable, type Align } from './preview/table';

/**
 * A table as rows of cells, for changing its shape. The first row is the
 * header. Nothing here knows about the editor.
 */
export interface Grid {
  rows: string[][];
  align: Align[];
}

/** Reads the source lines of a table; null when they are not one. */
export function toGrid(lines: string[]): Grid | null {
  const table = parseTable(lines);
  return table && { rows: [table.header, ...table.rows], align: table.align };
}

/** A cell as it is written: a `|` inside it must not end it. */
const written = (cell: string) => cell.replace(/\|/g, '\\|');

function widths(grid: Grid): number[] {
  return grid.align.map((_, column) =>
    Math.max(3, ...grid.rows.map((row) => written(row[column]).length))
  );
}

/** How much space goes before a cell's text in a column of `width`. */
function lead(text: string, width: number, align: Align): number {
  if (align === 'right') return width - text.length;
  if (align === 'center') return Math.floor((width - text.length) / 2);
  return 0;
}

function rule(width: number, align: Align): string {
  if (align === 'center') return `:${'-'.repeat(width - 2)}:`;
  if (align === 'right') return `${'-'.repeat(width - 1)}:`;
  if (align === 'left') return `:${'-'.repeat(width - 1)}`;
  return '-'.repeat(width);
}

/** The table written out with its columns lined up: header, rule, then the other rows. */
export function formatGrid(grid: Grid): string[] {
  const size = widths(grid);
  const line = (cells: string[]) => `| ${cells.join(' | ')} |`;
  const row = (cells: string[]) =>
    line(
      cells.map((cell, column) => {
        const text = written(cell);
        const before = lead(text, size[column], grid.align[column]);
        return ' '.repeat(before) + text + ' '.repeat(size[column] - text.length - before);
      })
    );
  return [
    row(grid.rows[0]),
    line(grid.align.map((align, column) => rule(size[column], align))),
    ...grid.rows.slice(1).map(row)
  ];
}

/** Where the text of a cell is in its line of the formatted table. */
export function cellRange(grid: Grid, row: number, column: number): { from: number; to: number } {
  const size = widths(grid);
  const text = written(grid.rows[row][column]);
  let from = 2;
  for (let before = 0; before < column; before++) from += size[before] + 3;
  from += lead(text, size[column], grid.align[column]);
  return { from, to: from + text.length };
}

/** Which cell of a source line the position `offset` in it falls into. */
export function cellIndex(line: string, offset: number, columns: number): number {
  const indent = line.length - line.trimStart().length;
  let index = line.trimStart().startsWith('|') ? -1 : 0;
  for (let at = indent; at < Math.min(offset, line.length); at++) {
    if (line[at] === '|' && line[at - 1] !== '\\') index++;
  }
  return Math.min(Math.max(index, 0), columns - 1);
}

const blank = (grid: Grid) => grid.align.map(() => '');

/** Adds an empty row so that it becomes row `at`; the header stays first. */
export function insertRow(grid: Grid, at: number): Grid {
  const index = Math.min(Math.max(at, 1), grid.rows.length);
  return { ...grid, rows: [...grid.rows.slice(0, index), blank(grid), ...grid.rows.slice(index)] };
}

/** Removes a row; the header cannot be removed. */
export function deleteRow(grid: Grid, row: number): Grid {
  if (row < 1 || row >= grid.rows.length) return grid;
  return { ...grid, rows: grid.rows.filter((_, index) => index !== row) };
}

/** Adds an empty column so that it becomes column `at`. */
export function insertColumn(grid: Grid, at: number): Grid {
  const index = Math.min(Math.max(at, 0), grid.align.length);
  const put = <T>(list: T[], item: T) => [...list.slice(0, index), item, ...list.slice(index)];
  return { rows: grid.rows.map((row) => put(row, '')), align: put(grid.align, null) };
}

/** Removes a column; the last one stays. */
export function deleteColumn(grid: Grid, column: number): Grid {
  if (grid.align.length < 2 || column < 0 || column >= grid.align.length) return grid;
  const without = <T>(list: T[]) => list.filter((_, index) => index !== column);
  return { rows: grid.rows.map(without), align: without(grid.align) };
}

/** Sets how a column lines up; the same value again takes the alignment off. */
export function alignColumn(grid: Grid, column: number, align: Align): Grid {
  const next = grid.align[column] === align ? null : align;
  return { ...grid, align: grid.align.map((old, index) => (index === column ? next : old)) };
}

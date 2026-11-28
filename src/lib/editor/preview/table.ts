export type Align = 'left' | 'center' | 'right' | null;

export interface TableData {
  header: string[];
  align: Align[];
  rows: string[][];
}

/** Splits one table line into trimmed cells, honouring `\|` escapes. */
export function splitRow(line: string): string[] {
  const cells: string[] = [];
  let cell = '';
  const text = line.trim();
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '\\' && text[i + 1] === '|') {
      cell += '|';
      i++;
    } else if (char === '|') {
      cells.push(cell.trim());
      cell = '';
    } else {
      cell += char;
    }
  }
  cells.push(cell.trim());
  // A leading or trailing pipe is a border, not an empty cell.
  if (text.startsWith('|')) cells.shift();
  if (cells.length > 0 && /(^|[^\\])\|$/.test(text)) cells.pop();
  return cells;
}

function alignment(cell: string): Align | undefined {
  if (!/^:?-+:?$/.test(cell)) return undefined;
  const left = cell.startsWith(':');
  const right = cell.endsWith(':');
  return left && right ? 'center' : right ? 'right' : left ? 'left' : null;
}

/** Parses the source lines of a GFM table, or returns null when malformed. */
export function parseTable(lines: string[]): TableData | null {
  if (lines.length < 2) return null;
  const header = splitRow(lines[0]);
  const align: Align[] = [];
  for (const cell of splitRow(lines[1])) {
    const value = alignment(cell);
    if (value === undefined) return null;
    align.push(value);
  }
  if (header.length === 0 || align.length !== header.length) return null;

  const rows = lines.slice(2).map((line) => {
    const cells = splitRow(line).slice(0, header.length);
    while (cells.length < header.length) cells.push('');
    return cells;
  });
  return { header, align, rows };
}

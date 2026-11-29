import { foldCase } from './text';

export interface LineMatch {
  /** 1-based line number. */
  line: number;
  /** 0-based position of the match within the line. */
  column: number;
  /** The line's text, shortened around the match when it is long. */
  preview: string;
  /** Where the match starts and ends inside `preview`. */
  previewFrom: number;
  previewTo: number;
}

export interface FileMatches {
  path: string;
  name: string;
  matches: LineMatch[];
}

export const MAX_MATCHES_PER_FILE = 20;
const CONTEXT_BEFORE = 30;
const PREVIEW_LENGTH = 140;

/** Finds `query` in `text`, ignoring case, at most one match per line. */
export function searchText(text: string, query: string, limit = MAX_MATCHES_PER_FILE): LineMatch[] {
  const needle = foldCase(query.trim());
  if (needle === '') return [];
  const matches: LineMatch[] = [];
  // Counted the way the editor shows the file: without a byte-order mark.
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
  for (let index = 0; index < lines.length && matches.length < limit; index++) {
    const line = lines[index];
    const column = foldCase(line).indexOf(needle);
    if (column < 0) continue;
    const start = column > CONTEXT_BEFORE ? column - CONTEXT_BEFORE : 0;
    const cut = line.slice(start, start + PREVIEW_LENGTH);
    const prefix = start > 0 ? '…' : '';
    matches.push({
      line: index + 1,
      column,
      preview: prefix + cut + (start + PREVIEW_LENGTH < line.length ? '…' : ''),
      previewFrom: prefix.length + column - start,
      previewTo: prefix.length + column - start + needle.length
    });
  }
  return matches;
}

/** The position in `text` (with `\n` line breaks) of a line and column. */
export function positionOf(text: string, line: number, column: number): number {
  let offset = 0;
  for (let current = 1; current < line; current++) {
    const next = text.indexOf('\n', offset);
    if (next < 0) return text.length;
    offset = next + 1;
  }
  const lineEnd = text.indexOf('\n', offset);
  return Math.min(offset + column, lineEnd < 0 ? text.length : lineEnd);
}

export function countMatches(results: FileMatches[]): number {
  return results.reduce((total, file) => total + file.matches.length, 0);
}

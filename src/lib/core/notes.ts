/**
 * Notes and comments on a document. They are kept beside the document in a
 * file that carries its name (`plan.md` → `plan.md.notes.json`), so the
 * Markdown itself stays untouched.
 */

/** A stretch of the document's text, as character offsets. */
export interface Range {
  from: number;
  to: number;
}

/** Where a comment sits, with enough of the text to find the place again. */
export interface Anchor extends Range {
  /** The text the comment is on. */
  quote: string;
  /** The text just before and just after it. */
  before: string;
  after: string;
}

export interface Note {
  id: string;
  text: string;
  /** ISO 8601 times. */
  created: string;
  updated: string | null;
  /** Null for a note about the whole document. */
  anchor: Anchor | null;
  /** Set when the note was dealt with; left out otherwise. */
  resolved?: true;
}

/** The notes of one document of a folder. */
export interface DocNotes {
  path: string;
  notes: Note[];
}

/** A note of the open document. `range` is null when its text cannot be found (or it has none). */
export interface LiveNote extends Note {
  range: Range | null;
}

export const NOTES_SUFFIX = '.notes.json';
const VERSION = 1;
/** How much text around a comment is remembered. */
const CONTEXT = 32;

/** The file that holds the notes of the document at `docPath`. */
export function notesPath(docPath: string): string {
  return docPath + NOTES_SUFFIX;
}

export function anchorAt(text: string, range: Range): Anchor {
  return {
    from: range.from,
    to: range.to,
    quote: text.slice(range.from, range.to),
    before: text.slice(Math.max(0, range.from - CONTEXT), range.from),
    after: text.slice(range.to, range.to + CONTEXT)
  };
}

function commonSuffix(a: string, b: string): number {
  let length = 0;
  while (length < a.length && length < b.length && a.at(-1 - length) === b.at(-1 - length))
    length++;
  return length;
}

function commonPrefix(a: string, b: string): number {
  let length = 0;
  while (length < a.length && length < b.length && a[length] === b[length]) length++;
  return length;
}

/**
 * Finds the text of `anchor` in `text`, which may have changed since the
 * anchor was made. Of several places with the same words, the one with the
 * most familiar surroundings wins, then the one nearest to where it was.
 */
export function locate(text: string, anchor: Anchor): Range | null {
  const { quote } = anchor;
  if (quote === '') return null;
  if (text.slice(anchor.from, anchor.to) === quote) return { from: anchor.from, to: anchor.to };
  let best: { from: number; score: number; distance: number } | null = null;
  for (let from = text.indexOf(quote); from >= 0; from = text.indexOf(quote, from + 1)) {
    const to = from + quote.length;
    const score =
      commonSuffix(text.slice(Math.max(0, from - CONTEXT), from), anchor.before) +
      commonPrefix(text.slice(to, to + CONTEXT), anchor.after);
    const distance = Math.abs(from - anchor.from);
    if (best === null || score > best.score || (score === best.score && distance < best.distance)) {
      best = { from, score, distance };
    }
  }
  return best === null ? null : { from: best.from, to: best.from + quote.length };
}

/** Places stored notes in the text of the document as it is now. */
export function attach(notes: Note[], text: string): LiveNote[] {
  return notes.map((note) => ({
    ...note,
    range: note.anchor === null ? null : locate(text, note.anchor)
  }));
}

/** Looks again for comments whose text was missing; it may be back. */
export function reattach(notes: LiveNote[], text: string): LiveNote[] {
  return notes.map((note) =>
    note.anchor !== null && note.range === null
      ? { ...note, range: locate(text, note.anchor) }
      : note
  );
}

/**
 * Takes over where the editor has the comments after an edit. A comment the
 * editor no longer has lost its text.
 */
export function moveNotes(notes: LiveNote[], ranges: (Range & { id: string })[]): LiveNote[] {
  const byId = new Map(ranges.map((range) => [range.id, range]));
  return notes.map((note) => {
    if (note.anchor === null) return note;
    const range = byId.get(note.id);
    const next = range ? { from: range.from, to: range.to } : null;
    const same =
      next === null
        ? note.range === null
        : note.range !== null && note.range.from === next.from && note.range.to === next.to;
    return same ? note : { ...note, range: next };
  });
}

/** The notes as they are stored: each comment described by the text it is on now. */
export function detach(notes: LiveNote[], text: string): Note[] {
  return notes.map(({ range, ...note }) =>
    range === null ? note : { ...note, anchor: anchorAt(text, range) }
  );
}

/** Notes about the whole document first, then comments in the order of the text. */
export function sortNotes<T extends LiveNote>(notes: T[]): T[] {
  const rank = (note: LiveNote) => (note.anchor === null ? 0 : note.range === null ? 2 : 1);
  return [...notes].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      (a.range?.from ?? 0) - (b.range?.from ?? 0) ||
      a.created.localeCompare(b.created)
  );
}

export function serializeNotes(notes: Note[]): string {
  return JSON.stringify({ version: VERSION, notes }, null, 2) + '\n';
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function parseAnchor(value: unknown): Anchor | null {
  if (value === null || value === undefined) return null;
  if (
    !isRecord(value) ||
    !Number.isInteger(value.from) ||
    !Number.isInteger(value.to) ||
    (value.from as number) < 0 ||
    (value.to as number) < (value.from as number) ||
    typeof value.quote !== 'string'
  ) {
    throw new Error('Unknown notes format');
  }
  return {
    from: value.from as number,
    to: value.to as number,
    quote: value.quote,
    before: typeof value.before === 'string' ? value.before : '',
    after: typeof value.after === 'string' ? value.after : ''
  };
}

/**
 * Reads a notes file. Anything unexpected is an error rather than a guess,
 * so a file this version does not understand is never written over.
 */
export function parseNotes(raw: string): Note[] {
  const data: unknown = JSON.parse(raw);
  if (!isRecord(data) || data.version !== VERSION || !Array.isArray(data.notes)) {
    throw new Error('Unknown notes format');
  }
  return data.notes.map((note: unknown) => {
    if (
      !isRecord(note) ||
      typeof note.id !== 'string' ||
      typeof note.text !== 'string' ||
      typeof note.created !== 'string'
    ) {
      throw new Error('Unknown notes format');
    }
    return {
      id: note.id,
      text: note.text,
      created: note.created,
      updated: typeof note.updated === 'string' ? note.updated : null,
      anchor: parseAnchor(note.anchor),
      ...(note.resolved === true ? { resolved: true as const } : {})
    };
  });
}

/** A short form of the commented text for a list. */
export function excerpt(quote: string, max = 120): string {
  const flat = quote.replace(/\s+/g, ' ').trim();
  return flat.length <= max ? flat : flat.slice(0, max - 1).trimEnd() + '…';
}

/** `note` marked as dealt with, or as open again. */
export function withResolved<T extends Note>(note: T, resolved: boolean): T {
  const { resolved: _was, ...rest } = note;
  return (resolved ? { ...rest, resolved: true } : rest) as T;
}

/**
 * The notes of a folder with those of the open document as they are now,
 * which may be ahead of its notes file. Documents without notes are left out.
 */
export function withOpenNotes(
  folder: DocNotes[],
  openPath: string | null,
  open: Note[]
): DocNotes[] {
  const merged =
    openPath === null
      ? folder
      : [...folder.filter((doc) => doc.path !== openPath), { path: openPath, notes: open }];
  return merged.filter((doc) => doc.notes.length > 0).sort((a, b) => a.path.localeCompare(b.path));
}

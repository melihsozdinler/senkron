/**
 * Notes and comments in an export. The comments of a document are marked in
 * the tree the Markdown was parsed into, before it becomes HTML or a Word
 * file, so both carry them at the same places.
 */

/** A note as an export needs it. */
export interface ExportNote {
  text: string;
  /** The commented text, or null for a note about the whole document. */
  quote: string | null;
  /** Where the commented text is in the Markdown; null when it is not there. */
  range: { from: number; to: number } | null;
  /** When it was written, as an ISO 8601 time. */
  created?: string;
}

export interface ExportNotes {
  /** The heading over the list of notes. */
  title: string;
  notes: ExportNote[];
}

/** A note with the number its mark carries in the text; null when nothing could be marked. */
export interface PlacedNote extends ExportNote {
  number: number | null;
}

/** The parts of a Markdown tree this file reads and writes. */
export interface MarkNode {
  type: string;
  value?: string;
  children?: MarkNode[];
  position?: { start: { offset?: number }; end: { offset?: number } };
  /** On the marks this file adds: the number of the note. */
  note?: number;
  /** Set on the first mark of a note. */
  first?: boolean;
  data?: Record<string, unknown>;
}

/**
 * Turns a position in `source` into the one in `changed`, which is `source`
 * with characters added here and there (as when stray `$` signs are escaped).
 */
export function offsetMapper(source: string, changed: string): (offset: number) => number {
  if (source === changed) return (offset) => offset;
  // added[i] is how many characters were put in before position i of the source.
  const added = new Array<number>(source.length + 1);
  let at = 0;
  for (let index = 0; index <= source.length; index++) {
    while (at < changed.length && changed[at] !== source[index]) at++;
    added[index] = at - index;
    at++;
  }
  return (offset) => {
    const inside = Math.min(Math.max(offset, 0), source.length);
    return inside + added[inside];
  };
}

interface Piece {
  parent: MarkNode;
  node: MarkNode;
  /** Where its text starts, to put the pieces of a note in the order of the text. */
  at: number;
}

const mark = (note: number, child: MarkNode): MarkNode => ({
  type: 'noteMark',
  note,
  children: [child],
  data: { hName: 'mark', hProperties: { className: ['note'] } }
});

/**
 * Wraps the commented text of `tree` in marks and puts a numbered reference
 * after each comment. `shift` turns a position in the Markdown the notes
 * were made for into one in the text that was parsed. Comments are numbered
 * in the order they appear; a comment in a place that cannot be marked (a
 * code block, a formula) keeps no number.
 */
export function markNotes(
  tree: MarkNode,
  notes: ExportNote[],
  shift: (offset: number) => number = (offset) => offset
): PlacedNote[] {
  const ranges = notes
    .map((note, index) => ({ index, range: note.range }))
    .filter((item): item is { index: number; range: { from: number; to: number } } => !!item.range)
    .map(({ index, range }) => ({ index, from: shift(range.from), to: shift(range.to) }))
    .filter((range) => range.to > range.from)
    .sort((a, b) => a.from - b.from || a.to - b.to);
  /** The marks made for each note, in the order of the text. */
  const pieces = new Map<number, Piece[]>();

  const cover = (from: number, to: number) => ranges.find((r) => r.from < to && r.to > from);

  const split = (node: MarkNode, parent: MarkNode): MarkNode[] => {
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    if (start === undefined || end === undefined || !cover(start, end)) return [node];
    const value = node.value ?? '';
    const whole = node.type !== 'text' || value.length !== end - start;
    // Text written with escapes does not line up with its source, so it is marked as one piece.
    const cuts = whole
      ? [start, end]
      : [
          ...new Set([
            start,
            end,
            ...ranges.flatMap((r) => [r.from, r.to]).filter((at) => at > start && at < end)
          ])
        ].sort((a, b) => a - b);
    const result: MarkNode[] = [];
    for (let index = 0; index < cuts.length - 1; index++) {
      const [from, to] = [cuts[index], cuts[index + 1]];
      const inner: MarkNode = whole
        ? { ...node, position: undefined }
        : { type: 'text', value: value.slice(from - start, to - start) };
      const range = cover(from, to);
      if (!range) {
        result.push(inner);
        continue;
      }
      const made = mark(range.index, inner);
      result.push(made);
      pieces.set(range.index, [
        ...(pieces.get(range.index) ?? []),
        { parent, node: made, at: from }
      ]);
    }
    return result;
  };

  const visit = (parent: MarkNode) => {
    if (!parent.children) return;
    parent.children = parent.children.flatMap((child) =>
      child.type === 'text' || child.type === 'inlineCode' ? split(child, parent) : [child]
    );
    for (const child of parent.children) if (child.type !== 'noteMark') visit(child);
  };
  visit(tree);

  const numbers = new Map<number, number>();
  for (const range of ranges) {
    const made = pieces.get(range.index)?.sort((a, b) => a.at - b.at);
    if (!made || numbers.has(range.index)) continue;
    const number = numbers.size + 1;
    numbers.set(range.index, number);
    for (const piece of made) piece.node.note = number;
    made[0].node.first = true;
    const last = made[made.length - 1];
    const reference: MarkNode = {
      type: 'noteRef',
      note: number,
      data: {
        hName: 'sup',
        hProperties: { className: ['note-ref'] },
        hChildren: [
          {
            type: 'element',
            tagName: 'a',
            properties: { href: `#note-${number}` },
            children: [{ type: 'text', value: String(number) }]
          }
        ]
      }
    };
    const siblings = last.parent.children as MarkNode[];
    siblings.splice(siblings.indexOf(last.node) + 1, 0, reference);
  }
  return notes.map((note, index) => ({ ...note, number: numbers.get(index) ?? null }));
}

/** Placed comments in the order of their numbers, then the notes without a place. */
export function orderNotes(placed: PlacedNote[]): PlacedNote[] {
  const numbered = placed.filter((note) => note.number !== null);
  numbered.sort((a, b) => (a.number as number) - (b.number as number));
  return [...numbered, ...placed.filter((note) => note.number === null)];
}

const WIKI = /\[\[([^[\]|\n]+)(?:\|([^[\]|\n]+))?\]\]/g;

/** Writes `[[Name]]` and `[[Name|label]]` as the words a reader should see. */
export function plainWikiLinks(tree: MarkNode): void {
  if (tree.type === 'text' && tree.value?.includes('[[')) {
    tree.value = tree.value.replace(WIKI, (_, name: string, label?: string) =>
      (label ?? name).trim()
    );
  }
  for (const child of tree.children ?? []) plainWikiLinks(child);
}

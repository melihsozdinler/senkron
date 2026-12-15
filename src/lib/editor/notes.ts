import { StateEffect, StateField, type EditorState, type Extension } from '@codemirror/state';
import { Decoration, EditorView, type DecorationSet } from '@codemirror/view';

/** The text a comment is on. */
export interface NoteRange {
  id: string;
  from: number;
  to: number;
  /** The comment was dealt with: its text is marked faintly. */
  resolved?: boolean;
}

/** Replaces the comments the editor marks. */
export const setNotes = StateEffect.define<NoteRange[]>();

function build(ranges: NoteRange[], length: number): DecorationSet {
  const marks = ranges
    .filter((range) => range.from >= 0 && range.from < range.to && range.to <= length)
    .map((range) =>
      Decoration.mark({
        class: range.resolved ? 'cm-note cm-note-resolved' : 'cm-note',
        attributes: { 'data-note': range.id },
        id: range.id,
        resolved: range.resolved === true
      }).range(range.from, range.to)
    );
  return Decoration.set(marks, true);
}

/**
 * Marks the commented text and keeps the marks on it while the text around
 * them changes. A comment whose text is deleted loses its mark.
 */
const noteField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(marks, transaction) {
    let next = marks.map(transaction.changes);
    for (const effect of transaction.effects) {
      if (effect.is(setNotes)) next = build(effect.value, transaction.newDoc.length);
    }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field)
});

export function noteMarks(): Extension {
  return noteField;
}

/** Where the marked comments are now, in the order of the text. */
export function noteRanges(state: EditorState): NoteRange[] {
  const ranges: NoteRange[] = [];
  const cursor = state.field(noteField).iter();
  for (; cursor.value !== null; cursor.next()) {
    ranges.push({
      id: cursor.value.spec.id as string,
      from: cursor.from,
      to: cursor.to,
      ...(cursor.value.spec.resolved ? { resolved: true } : {})
    });
  }
  return ranges;
}

/** Whether two lists name the same comments at the same places and in the same state, in any order. */
export function sameRanges(a: NoteRange[], b: NoteRange[]): boolean {
  if (a.length !== b.length) return false;
  const places = new Map(a.map((range) => [range.id, range]));
  return b.every((range) => {
    const other = places.get(range.id);
    return (
      other !== undefined &&
      other.from === range.from &&
      other.to === range.to &&
      (other.resolved === true) === (range.resolved === true)
    );
  });
}

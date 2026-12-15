import { EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { noteMarks, noteRanges, sameRanges, setNotes } from './notes';

const TEXT = 'Hello brave new world';

function stateWith(ranges: { id: string; from: number; to: number }[]) {
  const state = EditorState.create({ doc: TEXT, extensions: [noteMarks()] });
  return state.update({ effects: setNotes.of(ranges) }).state;
}

describe('note marks', () => {
  it('start empty and take the comments they are given', () => {
    expect(noteRanges(EditorState.create({ doc: TEXT, extensions: [noteMarks()] }))).toEqual([]);
    const state = stateWith([
      { id: 'b', from: 12, to: 15 },
      { id: 'a', from: 6, to: 11 }
    ]);
    expect(noteRanges(state)).toEqual([
      { id: 'a', from: 6, to: 11 },
      { id: 'b', from: 12, to: 15 }
    ]);
  });

  it('leave out what does not fit the text', () => {
    const state = stateWith([
      { id: 'empty', from: 3, to: 3 },
      { id: 'beyond', from: 10, to: 99 },
      { id: 'negative', from: -1, to: 2 },
      { id: 'fine', from: 0, to: 5 }
    ]);
    expect(noteRanges(state).map((range) => range.id)).toEqual(['fine']);
  });

  it('stay on their text while the text around it changes', () => {
    let state = stateWith([{ id: 'a', from: 6, to: 11 }]);
    state = state.update({ changes: { from: 0, insert: '> ' } }).state;
    expect(noteRanges(state)).toEqual([{ id: 'a', from: 8, to: 13 }]);
    // Typing at either end does not become part of the comment; typing inside does.
    state = state.update({ changes: { from: 8, insert: 'very ' } }).state;
    state = state.update({ changes: { from: 18, insert: '!' } }).state;
    expect(noteRanges(state)).toEqual([{ id: 'a', from: 13, to: 18 }]);
    state = state.update({ changes: { from: 15, insert: '-' } }).state;
    expect(noteRanges(state)).toEqual([{ id: 'a', from: 13, to: 19 }]);
  });

  it('lose a comment whose text is deleted', () => {
    let state = stateWith([
      { id: 'a', from: 6, to: 11 },
      { id: 'b', from: 16, to: 21 }
    ]);
    state = state.update({ changes: { from: 4, to: 12 } }).state;
    expect(noteRanges(state)).toEqual([{ id: 'b', from: 8, to: 13 }]);
  });

  it('are replaced as a whole', () => {
    let state = stateWith([{ id: 'a', from: 6, to: 11 }]);
    state = state.update({ effects: setNotes.of([{ id: 'c', from: 0, to: 5 }]) }).state;
    expect(noteRanges(state)).toEqual([{ id: 'c', from: 0, to: 5 }]);
  });
});

describe('sameRanges', () => {
  const a = { id: 'a', from: 1, to: 2 };
  const b = { id: 'b', from: 3, to: 4 };

  it('compares comments and places, not the order', () => {
    expect(sameRanges([a, b], [b, a])).toBe(true);
    expect(sameRanges([], [])).toBe(true);
    expect(sameRanges([a], [a, b])).toBe(false);
    expect(sameRanges([a], [b])).toBe(false);
    expect(sameRanges([a], [{ ...a, to: 3 }])).toBe(false);
    expect(sameRanges([a], [{ ...a, from: 0 }])).toBe(false);
  });

  it('tells a resolved comment from an open one', () => {
    expect(sameRanges([a], [{ ...a, resolved: true }])).toBe(false);
    expect(sameRanges([{ ...a, resolved: true }], [{ ...a, resolved: true }])).toBe(true);
    expect(sameRanges([a], [{ ...a, resolved: false }])).toBe(true);
  });
});

describe('resolved comments', () => {
  it('keep their place and are marked as resolved', () => {
    const state = stateWith([{ id: 'a', from: 6, to: 11, resolved: true }]);
    expect(noteRanges(state)).toEqual([{ id: 'a', from: 6, to: 11, resolved: true }]);
    const moved = state.update({ changes: { from: 0, insert: 'xx' } }).state;
    expect(noteRanges(moved)).toEqual([{ id: 'a', from: 8, to: 13, resolved: true }]);
  });
});

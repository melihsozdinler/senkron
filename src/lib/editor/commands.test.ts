import { EditorSelection, EditorState, type StateCommand } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import {
  formatKeymap,
  insertLink,
  toggleBold,
  toggleCode,
  toggleItalic,
  toggleStrikethrough
} from './commands';

/** Runs `command` on `source`, where `[` and `]` delimit the selection, and returns the result in the same notation. */
function run(command: StateCommand, source: string): string {
  const anchor = source.indexOf('[');
  const head = source.indexOf(']') - 1;
  let state = EditorState.create({
    doc: source.replace('[', '').replace(']', ''),
    selection: { anchor, head }
  });
  expect(command({ state, dispatch: (tr) => (state = tr.state) })).toBe(true);
  const { from, to } = state.selection.main;
  const doc = state.doc.toString();
  return `${doc.slice(0, from)}[${doc.slice(from, to)}]${doc.slice(to)}`;
}

describe('toggleWrap', () => {
  it('wraps the selection and keeps it selected', () => {
    expect(run(toggleBold, 'a [word] b')).toBe('a **[word]** b');
    expect(run(toggleItalic, 'a [word] b')).toBe('a _[word]_ b');
    expect(run(toggleStrikethrough, 'a [word] b')).toBe('a ~~[word]~~ b');
    expect(run(toggleCode, 'a [word] b')).toBe('a `[word]` b');
  });

  it('unwraps when the marker is just outside the selection', () => {
    expect(run(toggleBold, 'a **[word]** b')).toBe('a [word] b');
  });

  it('unwraps when the marker is inside the selection', () => {
    expect(run(toggleBold, 'a [**word**] b')).toBe('a [word] b');
  });

  it('inserts an empty pair at the cursor and removes it again', () => {
    expect(run(toggleBold, 'a [] b')).toBe('a **[]** b');
    expect(run(toggleBold, 'a **[]** b')).toBe('a [] b');
  });

  it('works at the very start and end of the document', () => {
    expect(run(toggleBold, '[all]')).toBe('**[all]**');
    expect(run(toggleCode, '[]')).toBe('`[]`');
  });

  it('does not treat a lone marker as wrapped', () => {
    expect(run(toggleBold, '[**]')).toBe('**[**]**');
  });

  it('applies to every selection', () => {
    let state = EditorState.create({
      doc: 'one two',
      selection: EditorSelection.create([EditorSelection.range(0, 3), EditorSelection.range(4, 7)]),
      extensions: [EditorState.allowMultipleSelections.of(true)]
    });
    toggleBold({ state, dispatch: (tr) => (state = tr.state) });
    expect(state.doc.toString()).toBe('**one** **two**');
  });
});

describe('insertLink', () => {
  it('uses the selection as the text and selects the address', () => {
    expect(run(insertLink, 'see [the docs] now')).toBe('see [the docs]([url]) now');
  });

  it('inserts a template at the cursor and selects the text', () => {
    expect(run(insertLink, 'see [] now')).toBe('see [[text]](url) now');
  });
});

describe('formatKeymap', () => {
  it('binds each shortcut once', () => {
    const keys = formatKeymap.map((binding) => binding.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toContain('Mod-b');
  });
});

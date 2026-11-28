import { EditorState, type StateCommand } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { indentListItem, listIndent, outdentListItem } from './lists';
import { markdownSupport } from './preview/language';

/** `|` marks the cursor; two of them mark a selection. */
function run(command: StateCommand, source: string): string {
  const first = source.indexOf('|');
  const second = source.indexOf('|', first + 1);
  let state = EditorState.create({
    doc: source.replaceAll('|', ''),
    selection: { anchor: first, head: second < 0 ? first : second - 1 },
    extensions: [markdownSupport()]
  });
  expect(command({ state, dispatch: (tr) => (state = tr.state) })).toBe(true);
  return state.doc.toString();
}

const state = (doc: string) => EditorState.create({ doc, extensions: [markdownSupport()] });

describe('listIndent', () => {
  it.each([
    ['- item', 2],
    ['* item', 2],
    ['+ item', 2],
    ['1. item', 3],
    ['10. item', 4],
    ['3) item', 3],
    ['plain text', 0],
    ['-not a list', 0],
    ['# heading', 0]
  ])('%j -> %i', (doc, expected) => {
    expect(listIndent(state(doc), 0)).toBe(expected);
  });

  it('measures nested items by their own marker', () => {
    const doc = '- a\n  1. b';
    expect(listIndent(state(doc), doc.length)).toBe(3);
  });

  it('ignores list-like lines inside code', () => {
    const doc = '```\n- not a list\n```';
    expect(listIndent(state(doc), 5)).toBe(0);
  });
});

describe('indentListItem', () => {
  it('nests a bullet under the previous one', () => {
    expect(run(indentListItem, '- a\n- b|')).toBe('- a\n  - b');
  });

  it('nests a numbered item by the width of its number', () => {
    expect(run(indentListItem, '1. a\n2. b|')).toBe('1. a\n   2. b');
  });

  it('indents every selected item', () => {
    expect(run(indentListItem, '- a\n|- b\n- c|')).toBe('- a\n  - b\n  - c');
  });

  it('indents normally outside lists', () => {
    expect(run(indentListItem, 'plain|')).toBe('  plain');
    expect(run(indentListItem, '|- a\ntext|')).toBe('  - a\n  text');
  });
});

describe('outdentListItem', () => {
  it('moves a nested item one level out', () => {
    expect(run(outdentListItem, '- a\n  - b|')).toBe('- a\n- b');
    expect(run(outdentListItem, '1. a\n   2. b|')).toBe('1. a\n2. b');
  });

  it('leaves a top-level item alone', () => {
    expect(run(outdentListItem, '- a|')).toBe('- a');
  });

  it('removes only the spaces that are there', () => {
    expect(run(outdentListItem, '- a\n - b|')).toBe('- a\n- b');
  });

  it('outdents normally outside lists', () => {
    expect(run(outdentListItem, '  plain|')).toBe('plain');
  });
});

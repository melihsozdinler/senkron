import { EditorSelection, EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { isUrl, linkPaste } from './paste';
import { markdownSupport } from './preview/language';

/** `[` and `]` delimit the selection. Returns the document after the paste, or null when it is left alone. */
function paste(source: string, pasted: string): string | null {
  const anchor = source.indexOf('[');
  const head = source.indexOf(']') - 1;
  const state = EditorState.create({
    doc: source.replace('[', '').replace(']', ''),
    selection: { anchor, head },
    extensions: [markdownSupport()]
  });
  const spec = linkPaste(state, pasted);
  return spec === null ? null : state.update(spec).state.doc.toString();
}

describe('isUrl', () => {
  it.each(['https://example.com', 'http://a.b/c?d=e#f', 'HTTPS://X.DEV', 'mailto:a@b.c'])(
    'accepts %s',
    (text) => expect(isUrl(text)).toBe(true)
  );
  it.each(['example.com', 'ftp://x', 'https://a b', 'see https://x.dev', '', 'javascript:alert(1)'])(
    'rejects %j',
    (text) => expect(isUrl(text)).toBe(false)
  );
});

describe('linkPaste', () => {
  it('turns the selected text into a link', () => {
    expect(paste('see [the docs] now', 'https://x.dev')).toBe('see [the docs](https://x.dev) now');
    expect(paste('see [the docs] now', '  https://x.dev\n')).toBe('see [the docs](https://x.dev) now');
  });

  it('puts the cursor after the link', () => {
    const state = EditorState.create({ doc: 'word', selection: { anchor: 0, head: 4 } });
    const next = state.update(linkPaste(state, 'https://x.dev')!).state;
    expect(next.selection.main.empty).toBe(true);
    expect(next.selection.main.head).toBe(next.doc.length);
  });

  it.each([
    ['nothing is selected', 'see [] now', 'https://x.dev'],
    ['the clipboard is not an address', 'see [docs] now', 'just text'],
    ['the selection is already an address', '[https://old.dev]', 'https://x.dev'],
    ['the selection spans lines', '[one\ntwo]', 'https://x.dev'],
    ['the selection is inline code', 'run `[npm test]` now', 'https://x.dev'],
    ['the selection is in a code block', '```\n[code]\n```', 'https://x.dev']
  ])('pastes normally when %s', (_name, source, pasted) => {
    expect(paste(source, pasted)).toBeNull();
  });

  it('links every selection', () => {
    const state = EditorState.create({
      doc: 'one two',
      selection: EditorSelection.create([EditorSelection.range(0, 3), EditorSelection.range(4, 7)]),
      extensions: [EditorState.allowMultipleSelections.of(true)]
    });
    expect(state.update(linkPaste(state, 'https://x.dev')!).state.doc.toString()).toBe(
      '[one](https://x.dev) [two](https://x.dev)'
    );
  });
});

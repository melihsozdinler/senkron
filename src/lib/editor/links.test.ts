// @vitest-environment jsdom
import { CompletionContext, type CompletionResult } from '@codemirror/autocomplete';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { describe, expect, it } from 'vitest';
import { linkAt, linkCompletion, tagCompletions, wikiCompletions } from './links';
import { markdownSupport } from './preview/language';

/** A state from `source`, with the cursor where `^` is. */
function at(source: string) {
  const pos = source.indexOf('^');
  const state = EditorState.create({
    doc: source.replace('^', ''),
    selection: { anchor: pos },
    extensions: [markdownSupport()]
  });
  return { state, pos };
}

describe('linkAt', () => {
  const link = (source: string) => {
    const { state, pos } = at(source);
    return linkAt(state, pos);
  };

  it('finds the document link, link or tag at a position', () => {
    expect(link('See [[Pl^an#Top|plan]].')).toEqual({ kind: 'wiki', target: 'Plan#Top' });
    expect(link('See [[Plan|the pl^an]].')).toEqual({ kind: 'wiki', target: 'Plan' });
    expect(link('See [te^xt](a%20b.md#h "t").')).toEqual({ kind: 'link', target: 'a%20b.md#h' });
    expect(link('A #dra^ft.')).toEqual({ kind: 'tag', target: 'draft' });
  });

  it('counts the edges of a link as the link', () => {
    expect(link('^[[Plan]]')?.target).toBe('Plan');
    expect(link('[[Plan]]^')?.target).toBe('Plan');
  });

  it('has nothing for plain text, code or a link by reference', () => {
    expect(link('just te^xt')).toBeNull();
    expect(link('`[[Pl^an]]`')).toBeNull();
    expect(link('[te^xt][ref]\n\n[ref]: a.md')).toBeNull();
  });
});

const FILES = [
  { name: 'plan.md', path: '/w/plan.md', location: '' },
  { name: 'Plan.md', path: '/w/notes/Plan.md', location: 'notes' },
  { name: 'ideas.md', path: '/w/notes/ideas.md', location: 'notes' }
];

describe('completing document links', () => {
  const complete = (source: string) => {
    const { state, pos } = at(source);
    const result = wikiCompletions(() => FILES)(new CompletionContext(state, pos, false));
    return { state, pos, result: result as CompletionResult | null };
  };

  it('offers the documents after the brackets, telling apart the ones that share a name', () => {
    const { result, pos } = complete('See [[id^');
    expect(result?.from).toBe(pos - 2);
    expect(result?.options.map((option) => [option.label, option.detail])).toEqual([
      ['plan', ''],
      ['notes/Plan', undefined],
      ['ideas', 'notes']
    ]);
  });

  it('offers nothing outside brackets, after a heading or label began, or in code', () => {
    expect(complete('See id^').result).toBeNull();
    expect(complete('[[Plan#^').result).toBeNull();
    expect(complete('[[Plan|la^').result).toBeNull();
    expect(complete('`[[id^`').result).toBeNull();
    expect(complete('```\n[[id^\n```').result).toBeNull();
  });

  it('writes the name and closes the brackets, or steps over the ones that are there', () => {
    for (const [source, expected] of [
      ['See [[id^', 'See [[ideas]]'],
      ['See [[id^]] and more', 'See [[ideas]] and more']
    ]) {
      const { state, pos, result } = complete(source);
      const view = new EditorView({ state });
      const option = result!.options[2];
      (option.apply as (view: EditorView, option: unknown, from: number, to: number) => void)(
        view,
        option,
        result!.from,
        pos
      );
      expect(view.state.doc.toString()).toBe(expected);
      expect(view.state.selection.main.head).toBe('See [[ideas]]'.length);
      view.destroy();
    }
  });
});

describe('completing tags', () => {
  const complete = (source: string) => {
    const { state, pos } = at(source);
    return tagCompletions(() => ['draft', 'work/alpha'])(
      new CompletionContext(state, pos, false)
    ) as CompletionResult | null;
  };

  it('offers the tags in use once a tag has begun', () => {
    const result = complete('A #dr^');
    expect(result?.options.map((option) => option.label)).toEqual(['draft', 'work/alpha']);
    expect(result?.from).toBe(3);
    expect(complete('(#w^')?.from).toBe(2);
  });

  it('stays quiet for a bare #, inside a word and in code', () => {
    expect(complete('#^')).toBeNull();
    expect(complete('a#b^')).toBeNull();
    expect(complete('`#dr^`')).toBeNull();
  });
});

describe('linkCompletion', () => {
  it('can be added to an editor', () => {
    const state = EditorState.create({
      extensions: [
        linkCompletion(
          () => [],
          () => []
        )
      ]
    });
    expect(state.doc.length).toBe(0);
  });
});

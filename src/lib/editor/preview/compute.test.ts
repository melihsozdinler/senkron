import { EditorState } from '@codemirror/state';
import { markdownSupport } from './language';
import { describe, expect, it } from 'vitest';
import { computePreview, imageTargetRange, toggleTaskMarker, type PreviewItem } from './compute';

/**
 * Builds a state from `source`, where `marker` marks the cursor (or two of
 * them mark a selection). Without a `|` the cursor sits on an extra last line,
 * away from everything.
 */
function preview(source: string, marker = '|') {
  let doc = source;
  let anchor: number;
  let head: number;
  const first = source.indexOf(marker);
  if (first < 0) {
    doc = `${source}\n\nend`;
    anchor = head = doc.length;
  } else {
    const second = source.indexOf(marker, first + 1);
    doc = source.replaceAll(marker, '');
    anchor = first;
    head = second < 0 ? first : second - 1;
  }
  const state = EditorState.create({
    doc,
    selection: { anchor, head },
    extensions: [markdownSupport()]
  });
  const items = computePreview(state);
  const text = (item: { from: number; to: number }) => doc.slice(item.from, item.to);
  return {
    items,
    hidden: items.filter((i) => i.type === 'hide').map(text),
    marks: items
      .filter((i): i is Extract<PreviewItem, { type: 'mark' }> => i.type === 'mark')
      .map((i) => [i.class, text(i)]),
    lines: items
      .filter((i): i is Extract<PreviewItem, { type: 'line' }> => i.type === 'line')
      .map((i) => [
        i.class,
        doc.slice(i.pos, doc.indexOf('\n', i.pos) < 0 ? undefined : doc.indexOf('\n', i.pos))
      ]),
    widgets: items
      .filter((i): i is Extract<PreviewItem, { type: 'widget' }> => i.type === 'widget')
      .map((i) => ({ ...i.widget, replaces: text(i) }))
  };
}

describe('headings', () => {
  it('styles the line and hides the marker with its space', () => {
    const result = preview('## Title');
    expect(result.lines).toEqual([['cm-md-h2', '## Title']]);
    expect(result.hidden).toEqual(['## ']);
  });

  it('shows the marker while the cursor is on the line', () => {
    const result = preview('## Tit|le');
    expect(result.lines).toEqual([['cm-md-h2', '## Title']]);
    expect(result.hidden).toEqual([]);
  });

  it('hides a closing marker too', () => {
    expect(preview('# Title #').hidden).toEqual(['# ', '#']);
  });

  it.each([1, 2, 3, 4, 5, 6])('recognises level %i', (level) => {
    expect(preview(`${'#'.repeat(level)} T`).lines).toEqual([
      [`cm-md-h${level}`, `${'#'.repeat(level)} T`]
    ]);
  });

  it('handles underlined headings', () => {
    const result = preview('Title\n=====');
    expect(result.lines).toEqual([['cm-md-h1', 'Title']]);
    expect(result.hidden).toEqual(['=====']);
    expect(preview('Ti|tle\n-----').hidden).toEqual([]);
  });
});

describe('inline formatting', () => {
  it('hides emphasis, strong and strikethrough markers', () => {
    expect(preview('a *b* **c** ~~d~~').hidden).toEqual(['*', '*', '**', '**', '~~', '~~']);
  });

  it('shows only the markers of the element under the cursor', () => {
    expect(preview('a *b|* **c**').hidden).toEqual(['**', '**']);
  });

  it('treats the edge of an element as inside it', () => {
    expect(preview('a |*b* c').hidden).toEqual([]);
    expect(preview('a *b*| c').hidden).toEqual([]);
    expect(preview('a *b* |c').hidden).toEqual(['*', '*']);
  });

  it('shows markers of everything a selection covers', () => {
    expect(preview('|*a* **b**| *c*').hidden).toEqual(['*', '*']);
  });

  it('shows nested markers together', () => {
    expect(preview('**a *b* c**').hidden).toEqual(['**', '*', '*', '**']);
    expect(preview('**a *b|* c**').hidden).toEqual([]);
    expect(preview('**a| *b* c**').hidden).toEqual(['*', '*']);
  });

  it('styles inline code and hides its backticks', () => {
    const result = preview('use `npm test` now');
    expect(result.marks).toEqual([['cm-md-code', '`npm test`']]);
    expect(result.hidden).toEqual(['`', '`']);
    expect(preview('use `npm| test` now').hidden).toEqual([]);
  });
});

describe('links', () => {
  it('shows only the link text', () => {
    const result = preview('see [the docs](https://x.dev "Docs") here');
    expect(result.marks).toEqual([['cm-md-link', 'the docs']]);
    expect(result.hidden).toEqual(['[', '](https://x.dev "Docs")']);
  });

  it('shows the full source under the cursor but keeps the styling', () => {
    const result = preview('see [the| docs](https://x.dev) here');
    expect(result.hidden).toEqual([]);
    expect(result.marks).toEqual([['cm-md-link', 'the docs']]);
  });

  it('handles reference links', () => {
    expect(preview('[text][ref]\n\n[ref]: https://x.dev').hidden).toEqual(['[', '][ref]']);
  });

  it('handles formatting inside the link text', () => {
    expect(preview('[**bold**](u)').hidden.sort()).toEqual(['**', '**', '[', '](u)']);
  });

  it('handles links with empty text', () => {
    const result = preview('[](u)');
    expect(result.marks).toEqual([]);
    expect(result.hidden).toEqual(['[', '](u)']);
  });

  it('hides the angle brackets of an autolink', () => {
    const result = preview('<https://x.dev>');
    expect(result.marks).toEqual([['cm-md-link', 'https://x.dev']]);
    expect(result.hidden).toEqual(['<', '>']);
    expect(preview('<https://x|.dev>').hidden).toEqual([]);
  });
});

describe('images', () => {
  it('replaces the source with the image', () => {
    const result = preview('![A *cat*](img/cat.png "Cat")');
    expect(result.widgets).toEqual([
      {
        kind: 'image',
        target: 'img/cat.png',
        alt: 'A *cat*',
        replaces: '![A *cat*](img/cat.png "Cat")'
      }
    ]);
    // Nothing inside the replaced image is decorated separately.
    expect(result.hidden).toEqual([]);
  });

  it('keeps the source visible with the image after it while editing', () => {
    expect(preview('![cat](c|at.png)').widgets).toEqual([
      { kind: 'image', target: 'cat.png', alt: 'cat', replaces: '' }
    ]);
  });

  it('shows an image inside a link', () => {
    const result = preview('[![logo](l.png)](https://x.dev)');
    expect(result.widgets).toHaveLength(1);
    expect(result.hidden).toEqual(['[', '](https://x.dev)']);
  });

  it('leaves reference-style images as text', () => {
    expect(preview('![cat][ref]\n\n[ref]: cat.png').widgets).toEqual([]);
  });
});

describe('block quotes', () => {
  it('styles every line and hides the markers', () => {
    const result = preview('> one\n> two');
    expect(result.lines).toEqual([
      ['cm-md-quote', '> one'],
      ['cm-md-quote', '> two']
    ]);
    expect(result.hidden).toEqual(['> ', '> ']);
  });

  it('shows the marker on the line being edited only', () => {
    expect(preview('> on|e\n> two').hidden).toEqual(['> ']);
  });

  it('styles a nested quote line once', () => {
    const result = preview('> > deep');
    expect(result.lines).toEqual([['cm-md-quote', '> > deep']]);
    expect(result.hidden).toEqual(['> ', '> ']);
  });

  it('hides a marker that has no space after it', () => {
    expect(preview('>tight').hidden).toEqual(['>']);
  });
});

describe('lists', () => {
  it('draws bullets for unordered lists', () => {
    const result = preview('- one\n* two\n+ three');
    expect(result.widgets.map((w) => [w.kind, w.replaces])).toEqual([
      ['bullet', '-'],
      ['bullet', '*'],
      ['bullet', '+']
    ]);
  });

  it('keeps the marker on the line being edited', () => {
    expect(preview('- on|e\n- two').widgets).toHaveLength(1);
  });

  it('keeps the numbers of ordered lists', () => {
    const result = preview('1. one\n2. two');
    expect(result.widgets).toEqual([]);
    expect(result.marks).toEqual([
      ['cm-md-list-mark', '1.'],
      ['cm-md-list-mark', '2.']
    ]);
  });

  it('draws nested bullets', () => {
    expect(preview('- a\n  - b').widgets).toHaveLength(2);
  });
});

describe('task lists', () => {
  it('shows a checkbox in place of the bullet and marker', () => {
    const result = preview('- [ ] todo\n- [x] done');
    expect(result.widgets).toEqual([
      { kind: 'checkbox', checked: false, replaces: '[ ]' },
      { kind: 'checkbox', checked: true, replaces: '[x]' }
    ]);
    expect(result.hidden).toEqual(['- ', '- ']);
    expect(result.marks).toEqual([['cm-md-task-done', 'done']]);
  });

  it('accepts an upper-case X', () => {
    expect(preview('- [X] done').widgets[0]).toMatchObject({ kind: 'checkbox', checked: true });
  });

  it('keeps the checkbox while editing the task text', () => {
    const result = preview('- [ ] to|do');
    expect(result.widgets).toEqual([{ kind: 'checkbox', checked: false, replaces: '[ ]' }]);
    expect(result.hidden).toEqual([]);
  });

  it('shows the marker source when the cursor is on it', () => {
    expect(preview('- [|x] done').widgets).toEqual([]);
  });

  it('works in ordered lists', () => {
    const result = preview('1. [ ] todo');
    expect(result.widgets).toHaveLength(1);
    expect(result.hidden).toEqual(['1. ']);
  });
});

describe('rules and code blocks', () => {
  it('draws a horizontal rule', () => {
    expect(preview('a\n\n---\n\nb').widgets).toEqual([{ kind: 'rule', replaces: '---' }]);
    expect(preview('a\n\n--|-\n\nb').widgets).toEqual([]);
  });

  it('styles every line of a fenced code block and shows its source under the cursor', () => {
    const result = preview('```js\nconst a = `x`;|\n```');
    expect(result.lines).toEqual([
      ['cm-md-codeblock', '```js'],
      ['cm-md-codeblock', 'const a = `x`;'],
      ['cm-md-codeblock', '```']
    ]);
    expect(result.hidden).toEqual([]);
    expect(result.marks).toEqual([]);
  });

  it('hides the fences away from the cursor and keeps the language as a label', () => {
    const result = preview('```js\nconst a = `x`;\n```\n\ntext|');
    expect(result.hidden).toEqual(['```', '```']);
    expect(result.marks).toEqual([['cm-md-code-info', 'js']]);
    expect(result.lines).toEqual([
      ['cm-md-codeblock', '```js'],
      ['cm-md-codeblock', 'const a = `x`;'],
      ['cm-md-codeblock', '```'],
      ['cm-md-codeblock-end', '```']
    ]);
  });

  it('hides longer fences, fences in a quote, and a fence that is never closed', () => {
    expect(preview('````\n```\n````\n\ntext|').hidden).toEqual(['````', '````']);
    expect(preview('> ```\n> q\n> ```\n\ntext|').hidden).toEqual(
      expect.arrayContaining(['```', '```'])
    );
    const open = preview('text|\n\n```\ncode');
    expect(open.hidden).toEqual(['```']);
    expect(open.lines.map(([cls]) => cls)).not.toContain('cm-md-codeblock-end');
  });

  it('leaves Markdown inside code alone', () => {
    const result = preview('```\n# not a heading *x*|\n```');
    expect(result.hidden).toEqual([]);
    expect(result.widgets).toEqual([{ kind: 'copy', code: '# not a heading *x*', replaces: '' }]);
  });

  it('styles indented code blocks', () => {
    expect(preview('text\n\n    code').lines).toEqual([['cm-md-codeblock', '    code']]);
  });

  it('offers the code for copying from the end of the first line', () => {
    const source = '```js\nlet a = 1;\n\n  b\n```';
    const [item] = preview(source).items.filter((i) => i.type === 'widget');
    expect(item).toEqual({
      type: 'widget',
      from: 5,
      to: 5,
      widget: { kind: 'copy', code: 'let a = 1;\n\n  b' }
    });
  });

  it('keeps the offer while the cursor is in the block', () => {
    expect(preview('```\nco|de\n```').widgets).toEqual([
      { kind: 'copy', code: 'code', replaces: '' }
    ]);
  });

  it('copies the code without quote markers or list indentation', () => {
    expect(preview('> ```\n> q1\n> q2\n> ```').widgets).toEqual([
      { kind: 'copy', code: 'q1\nq2', replaces: '' }
    ]);
    expect(preview('- item\n\n  ```\n  l1\n  l2\n  ```').widgets).toContainEqual({
      kind: 'copy',
      code: 'l1\nl2',
      replaces: ''
    });
  });

  it('copies indented code without its indentation', () => {
    expect(preview('text\n\n    one\n      two').widgets).toEqual([
      { kind: 'copy', code: 'one\n  two', replaces: '' }
    ]);
  });

  it('offers nothing for a block without code', () => {
    expect(preview('```\n```').widgets).toEqual([]);
    expect(preview('```\n\n```').widgets).toEqual([]);
  });

  it('leaves a drawn diagram to its own widget and offers its source while it is edited', () => {
    expect(preview('text\n\n```mermaid\ngraph TD\n```').widgets.map((w) => w.kind)).toEqual([
      'mermaid'
    ]);
    expect(preview('```mermaid\ngra|ph TD\n```').widgets).toEqual([
      { kind: 'copy', code: 'graph TD', replaces: '' }
    ]);
  });
});

describe('math', () => {
  it('renders inline math in place of its source', () => {
    expect(preview('so $a^2 + b^2$ holds').widgets).toEqual([
      { kind: 'math', tex: 'a^2 + b^2', display: false, replaces: '$a^2 + b^2$' }
    ]);
  });

  it('keeps the source visible with the result after it while editing', () => {
    const result = preview('so $a^2| + b^2$ holds');
    expect(result.widgets).toEqual([
      { kind: 'math', tex: 'a^2 + b^2', display: false, replaces: '' }
    ]);
    expect(result.marks).toEqual([['cm-md-math-source', '$a^2 + b^2$']]);
  });

  it('renders display math, also across lines', () => {
    expect(preview('$$E = mc^2$$').widgets[0]).toMatchObject({ tex: 'E = mc^2', display: true });
    expect(preview('$$\nx = 1\n$$').widgets).toEqual([
      { kind: 'math', tex: 'x = 1', display: true, replaces: '$$\nx = 1\n$$' }
    ]);
  });

  it('does not format Markdown inside math', () => {
    const result = preview('$a*b*c$');
    expect(result.hidden).toEqual([]);
    expect(result.widgets).toHaveLength(1);
  });

  it.each([
    ['prices', 'costs $5 and $10 today'],
    ['a lone dollar', 'only $ here'],
    ['spaced delimiters', 'a $ x $ b'],
    ['an escaped dollar', 'a \\$x$ b'],
    ['code', 'a `$x$` b'],
    ['empty display math', '$$ $$'],
    ['an amount before a number', 'from $a$5']
  ])('leaves %s alone', (_name, source) => {
    expect(preview(source).widgets).toEqual([]);
  });
});

describe('diagrams', () => {
  const source = '```mermaid\ngraph TD\n  A --> B\n```';

  it('replaces a mermaid block with the diagram', () => {
    const result = preview(source);
    expect(result.widgets).toEqual([
      { kind: 'mermaid', code: 'graph TD\n  A --> B', replaces: source }
    ]);
    expect(result.items[0]).toMatchObject({ block: true });
    expect(result.lines).toEqual([]);
  });

  it('shows the source as a code block while the cursor is inside', () => {
    const result = preview('```mermaid\ngraph TD\n  A --|> B\n```');
    expect(result.widgets.map((w) => w.kind)).toEqual(['copy']);
    expect(result.lines).toHaveLength(4);
  });

  it('leaves other languages and empty diagrams as code', () => {
    expect(preview('```js\ngraph TD\n```').widgets.map((w) => w.kind)).toEqual(['copy']);
    expect(preview('```mermaid\n```').widgets).toEqual([]);
  });

  it('does not replace a diagram nested in a quote', () => {
    const kinds = preview('> ```mermaid\n> graph TD\n> ```').widgets.map((w) => w.kind);
    expect(kinds).toEqual(['copy']);
  });
});

describe('tables', () => {
  const source = '| Name | Qty |\n|:-----|----:|\n| Pen | 2 |\n| Ink | |';

  it('replaces a table with a rendered one', () => {
    const result = preview(source, '^');
    expect(result.widgets).toEqual([
      {
        kind: 'table',
        replaces: source,
        table: {
          header: ['Name', 'Qty'],
          align: ['left', 'right'],
          rows: [
            ['Pen', '2'],
            ['Ink', '']
          ]
        }
      }
    ]);
    expect(result.items[0]).toMatchObject({ block: true });
  });

  it('shows the source while the cursor is inside', () => {
    const result = preview('| Name | Qty |\n|------|-----|\n| P^en | 2 |', '^');
    expect(result.widgets).toEqual([]);
    expect(result.lines.map(([cls]) => cls)).toEqual([
      'cm-md-table-source',
      'cm-md-table-source',
      'cm-md-table-source'
    ]);
  });

  it('still formats cell contents while the source is shown', () => {
    expect(preview('| *a*^ | b |\n|---|---|\n| 1 | 2 |', '^').hidden).toEqual([]);
    expect(preview('| *a* | b |\n|---|---|\n| 1 | ^2 |', '^').hidden).toEqual(['*', '*']);
    expect(preview('> | *a* | b |\n> |---|---|', '^').widgets).toEqual([]);
  });
});

describe('whole documents', () => {
  it('returns nothing for plain text or an empty document', () => {
    expect(preview('just words').items).toEqual([]);
    expect(preview('|').items).toEqual([]);
  });

  it('never produces an empty or backwards range', () => {
    const { items } = preview(
      '# H\n\n> q *e*\n\n- [x] t\n- b\n\n---\n\n[l](u) ![i](p.png) `c` <https://a.b>\n\n```\nx\n```'
    );
    for (const item of items) {
      if (item.type === 'hide' || item.type === 'mark') expect(item.to).toBeGreaterThan(item.from);
      if (item.type === 'widget') expect(item.to).toBeGreaterThanOrEqual(item.from);
    }
    expect(items.length).toBeGreaterThan(15);
  });
});

describe('toggleTaskMarker', () => {
  it('flips a marker', () => {
    expect(toggleTaskMarker('[ ]')).toBe('[x]');
    expect(toggleTaskMarker('[x]')).toBe('[ ]');
    expect(toggleTaskMarker('[X]')).toBe('[ ]');
  });

  it('refuses anything else', () => {
    expect(toggleTaskMarker('[y]')).toBeNull();
    expect(toggleTaskMarker('abc')).toBeNull();
    expect(toggleTaskMarker('[]')).toBeNull();
  });
});

describe('imageTargetRange', () => {
  const state = (doc: string) => EditorState.create({ doc, extensions: [markdownSupport()] });

  it('finds the target of the image drawn at a position', () => {
    const doc = 'See ![a](one.png) and ![b](two.png).';
    const first = doc.indexOf('![a]');
    const range = imageTargetRange(state(doc), first, 'one.png');
    expect(range && doc.slice(range.from, range.to)).toBe('one.png');
    // While the cursor is inside, the image is drawn after its Markdown.
    const end = doc.indexOf(' and');
    expect(imageTargetRange(state(doc), end, 'one.png')).toEqual(range);
  });

  it('gives up when the text there is no longer that image', () => {
    const doc = 'See ![a](one.png) and text.';
    const first = doc.indexOf('![a]');
    expect(imageTargetRange(state(doc), first, 'other.png')).toBeNull();
    expect(imageTargetRange(state(doc), first + 3, 'one.png')).toBeNull();
    expect(imageTargetRange(state(doc), doc.length, 'one.png')).toBeNull();
    expect(imageTargetRange(state('![a]'), 0, '')).toBeNull();
  });

  it('prefers the image that starts at the position', () => {
    const doc = '![a](x.png)![b](x.png)';
    const second = doc.lastIndexOf('![');
    expect(imageTargetRange(state(doc), second, 'x.png')?.from).toBe(doc.lastIndexOf('x.png'));
  });
});

describe('document links and tags', () => {
  it('shows the name of a document link and hides its brackets', () => {
    const { hidden, marks } = preview('See [[Plan]] now.');
    expect(marks).toContainEqual(['cm-md-link cm-md-wikilink', 'Plan']);
    expect(hidden).toEqual(['[[', ']]']);
  });

  it('shows the label instead of the name when there is one', () => {
    const { hidden, marks } = preview('See [[notes/Plan#Top|the plan]] now.', '^');
    expect(marks).toContainEqual(['cm-md-link cm-md-wikilink', 'the plan']);
    expect(hidden).toEqual(['[[notes/Plan#Top|', ']]']);
  });

  it('shows the source of the link the cursor is in', () => {
    const { hidden, marks } = preview('See [[Pl^an|the plan]] now.', '^');
    expect(hidden).toEqual([]);
    expect(marks).toContainEqual(['cm-md-link cm-md-wikilink', 'the plan']);
  });

  it('marks tags and leaves headings and code alone', () => {
    const { marks } = preview('# Title\n\n#draft and `#code` and #work/alpha.');
    expect(marks.filter(([cls]) => cls === 'cm-md-tag')).toEqual([
      ['cm-md-tag', '#draft'],
      ['cm-md-tag', '#work/alpha']
    ]);
  });
});

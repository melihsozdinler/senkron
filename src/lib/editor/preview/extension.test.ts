import { EditorSelection, EditorState } from '@codemirror/state';
import { ensureSyntaxTree } from '@codemirror/language';
import { EditorView, type DecorationSet } from '@codemirror/view';
import { markdownSupport } from './language';
import fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';
import { refreshPreview } from './refresh';
import { buildDecorations, livePreview } from './extension';
import {
  BulletWidget,
  CheckboxWidget,
  CopyWidget,
  ImageWidget,
  MathWidget,
  MermaidWidget,
  RuleWidget,
  TableWidget
} from './widgets';

const DOC =
  '# Title\n\n- [x] done\n- item\n\n---\n\n![alt](pic.png) and *text*\n\n$x^2$\n\n```mermaid\ngraph TD\n```\n\n| a |\n|---|\n| 1 |\n\nlast line';

function setup(resolveImage = vi.fn((target: string) => `asset://${target}`)) {
  const state = EditorState.create({
    doc: DOC,
    selection: { anchor: DOC.length },
    extensions: [markdownSupport(), livePreview({ resolveImage })]
  });
  return { state, resolveImage };
}

function describeSet(set: DecorationSet) {
  const found: { from: number; to: number; widget: unknown; class: unknown }[] = [];
  const cursor = set.iter();
  for (; cursor.value; cursor.next()) {
    found.push({
      from: cursor.from,
      to: cursor.to,
      widget: cursor.value.spec.widget,
      class: cursor.value.spec.class
    });
  }
  return found;
}

/** The decorations the field contributes to the editor. */
function decorations(state: EditorState): DecorationSet {
  const sets = state.facet(EditorView.decorations).filter((s) => typeof s !== 'function');
  return sets[sets.length - 1] as DecorationSet;
}

describe('buildDecorations', () => {
  it('turns preview items into sorted decorations of every kind', () => {
    const { state, resolveImage } = setup();
    const found = describeSet(buildDecorations(state, { resolveImage }));

    expect(found.map((d) => d.from)).toEqual([...found.map((d) => d.from)].sort((a, b) => a - b));
    expect(found.some((d) => d.class === 'cm-md-h1')).toBe(true);
    expect(found.some((d) => d.class === 'cm-md-task-done')).toBe(true);
    expect(found.some((d) => d.widget instanceof CheckboxWidget)).toBe(true);
    expect(found.some((d) => d.widget instanceof BulletWidget)).toBe(true);
    expect(found.some((d) => d.widget instanceof RuleWidget)).toBe(true);
    expect(found.some((d) => d.widget instanceof MathWidget)).toBe(true);
    expect(found.some((d) => d.widget instanceof MermaidWidget)).toBe(true);
    expect(found.some((d) => d.widget instanceof TableWidget)).toBe(true);

    const image = found.find((d) => d.widget instanceof ImageWidget);
    expect(image?.widget).toMatchObject({ url: 'asset://pic.png', alt: 'alt' });
    expect(DOC.slice(image?.from, image?.to)).toBe('![alt](pic.png)');
    expect(resolveImage).toHaveBeenCalledWith('pic.png');
  });

  it('puts a copy button on code blocks only when the text can be copied', () => {
    const doc = 'text\n\n```js\nlet a = 1;\n```';
    const state = EditorState.create({ doc, extensions: [markdownSupport()] });
    const resolveImage = () => null;
    const copyText = vi.fn(async () => {});

    const found = describeSet(buildDecorations(state, { resolveImage, copyText }));
    const button = found.find((d) => d.widget instanceof CopyWidget);
    expect(button).toMatchObject({ from: 11, to: 11, widget: { code: 'let a = 1;' } });

    const without = describeSet(buildDecorations(state, { resolveImage }));
    expect(without.some((d) => d.widget instanceof CopyWidget)).toBe(false);
    expect(without).toHaveLength(found.length - 1);
  });

  it('places the image after its source while the cursor is on it', () => {
    const { resolveImage } = setup();
    const at = DOC.indexOf('![alt]') + 3;
    const state = EditorState.create({
      doc: DOC,
      selection: { anchor: at },
      extensions: [markdownSupport()]
    });
    const image = describeSet(buildDecorations(state, { resolveImage })).find(
      (d) => d.widget instanceof ImageWidget
    );
    expect(image?.from).toBe(image?.to);
    expect(image?.from).toBe(DOC.indexOf(' and *text*'));
  });
});

describe('livePreview', () => {
  it('provides decorations to the editor', () => {
    const { state } = setup();
    expect(decorations(state).size).toBeGreaterThan(5);
  });

  it('rebuilds when the selection or the document changes', () => {
    const { state } = setup();
    const before = decorations(state);

    const moved = state.update({ selection: { anchor: 3 } }).state;
    expect(decorations(moved)).not.toBe(before);
    // The heading marker is no longer hidden once the cursor is on its line.
    expect(describeSet(decorations(moved)).some((d) => d.from === 0 && d.to === 2)).toBe(false);
    expect(describeSet(before).some((d) => d.from === 0 && d.to === 2)).toBe(true);

    const edited = state.update({ changes: { from: 0, insert: 'x' } }).state;
    expect(decorations(edited)).not.toBe(before);
  });

  it('keeps the same decorations for unrelated transactions', () => {
    const { state } = setup();
    const next = state.update({ scrollIntoView: true }).state;
    expect(decorations(next)).toBe(decorations(state));
  });
});

describe('widget equality', () => {
  it('lets the editor reuse unchanged widgets', () => {
    expect(new ImageWidget('a', 'x').eq(new ImageWidget('a', 'x'))).toBe(true);
    expect(new ImageWidget('a', 'x').eq(new ImageWidget('b', 'x'))).toBe(false);
    expect(new CheckboxWidget(true).eq(new CheckboxWidget(false))).toBe(false);
    expect(new BulletWidget().eq()).toBe(true);
    expect(new RuleWidget().eq()).toBe(true);
    expect(new MathWidget('x', false).eq(new MathWidget('x', false))).toBe(true);
    expect(new MathWidget('x', false).eq(new MathWidget('x', true))).toBe(false);
    expect(new MermaidWidget('a').eq(new MermaidWidget('b'))).toBe(false);
    const table = { header: ['a'], align: [null], rows: [['1']] };
    expect(new TableWidget(table).eq(new TableWidget({ ...table }))).toBe(true);
    expect(new TableWidget(table).eq(new TableWidget({ ...table, rows: [] }))).toBe(false);
  });
});

describe('moving the selection', () => {
  const context = { resolveImage: (target: string) => `asset://${target}` };
  const field = (state: EditorState) => state.facet(EditorView.decorations);
  /** The decorations a state shows, in a form two states can be compared by. */
  function shown(state: EditorState) {
    const sets = field(state).map((set) => (typeof set === 'function' ? null : set));
    return sets.flatMap((set) =>
      set
        ? describeSet(set).map((item) => ({
            from: item.from,
            to: item.to,
            class: item.class,
            widget: (item.widget as object | undefined)?.constructor.name
          }))
        : []
    );
  }
  const create = (doc: string, anchor: number, head = anchor) =>
    EditorState.create({
      doc,
      selection: { anchor, head },
      extensions: [markdownSupport(), livePreview(context)]
    });

  // The preview gives the parser 50 ms; on a machine busy with other tests that can
  // run out for one of the two states compared here, so the test gets another go.
  it(
    'shows the same as drawing everything again, wherever the selection goes',
    { retry: 3 },
    () => {
      const blocks = [
        '# Title',
        'Plain *emphasis* and **strong** with `code`.',
        'A [link](https://example.com) and ![pic](a.png)',
        '- one\n- [ ] two\n  - nested *item*',
        '> quoted *text*\n> more',
        '---',
        'Setext\n======',
        '```js\nconst a = 1;\n```',
        '```mermaid\ngraph TD\n```',
        '| a | b |\n|---|---|\n| 1 | 2 |',
        '$$\nx^2\n$$',
        'Inline $x$ math',
        '1. first\n2. second',
        ''
      ];
      const document = fc.array(fc.constantFrom(...blocks), { minLength: 1, maxLength: 8 });
      const places = fc.array(
        fc.tuple(
          fc.double({ min: 0, max: 1, noNaN: true }),
          fc.double({ min: 0, max: 1, noNaN: true })
        ),
        {
          minLength: 1,
          maxLength: 6
        }
      );
      fc.assert(
        fc.property(document, fc.constantFrom('\n\n', '\n'), places, (parts, joint, moves) => {
          const doc = parts.join(joint);
          let state = create(doc, 0);
          for (const [a, b] of moves) {
            const anchor = Math.round(a * doc.length);
            const head = Math.round(b * doc.length);
            state = state.update({ selection: { anchor, head } }).state;
            expect(shown(state)).toEqual(shown(create(doc, anchor, head)));
          }
        }),
        { numRuns: 300 }
      );
    }
  );

  it('handles several cursors', () => {
    const doc = '# One\n\n*two*\n\n- three\n\n**four**';
    const ranges = [doc.indexOf('two'), doc.indexOf('four')];
    const moved = create(doc, 0).update({ selection: { anchor: ranges[0] } }).state;
    const multi = EditorState.create({
      doc,
      extensions: [
        markdownSupport(),
        livePreview(context),
        EditorState.allowMultipleSelections.of(true)
      ]
    });
    const both = multi.update({
      selection: EditorSelection.create([
        EditorSelection.cursor(ranges[0]),
        EditorSelection.cursor(ranges[1])
      ])
    }).state;
    const fresh = EditorState.create({
      doc,
      selection: both.selection,
      extensions: [
        markdownSupport(),
        livePreview(context),
        EditorState.allowMultipleSelections.of(true)
      ]
    });
    expect(shown(both)).toEqual(shown(fresh));
    expect(shown(moved).length).toBeGreaterThan(0);
  });

  it('leaves the decorations alone when nothing relevant changed, and redraws on request', () => {
    const state = create('# A\n\n![p](https://example.com/a.png)\n\nend', 0);
    const set = field(state)[0];
    expect(field(state.update({}).state)[0]).toBe(set);
    const refreshed = state.update({ effects: refreshPreview.of(null) }).state;
    expect(field(refreshed)[0]).not.toBe(set);
    expect(shown(refreshed)).toEqual(shown(state));
  });

  it('works out only the blocks around the selection in a long document', () => {
    const doc = Array.from({ length: 2000 }, (_, i) => `Paragraph ${i} with *emphasis*.`).join(
      '\n\n'
    );
    // Let the parser finish first: on a slow run it would otherwise stop
    // part-way, and the two sides would be working from different trees.
    const parsed = (state: EditorState) => {
      ensureSyntaxTree(state, doc.length, 30_000);
      return state;
    };
    let state = parsed(create(doc, 0));
    const positions = Array.from({ length: 200 }, (_, i) => (i * 997) % doc.length);

    let started = performance.now();
    for (const anchor of positions) state = state.update({ selection: { anchor } }).state;
    const moving = performance.now() - started;

    started = performance.now();
    for (const anchor of positions.slice(0, 20)) {
      buildDecorations(state.update({ selection: { anchor } }).state, context);
    }
    const redrawing = ((performance.now() - started) / 20) * positions.length;

    // Compared with each other, so a busy machine slows both alike.
    expect(moving).toBeLessThan(redrawing / 5);
    const fresh = parsed(create(doc, state.selection.main.head));
    expect(describeSet(field(state)[0] as DecorationSet)).toHaveLength(
      describeSet(buildDecorations(fresh, context)).length
    );
  });
});

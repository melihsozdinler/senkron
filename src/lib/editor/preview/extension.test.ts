import { EditorState } from '@codemirror/state';
import { EditorView, type DecorationSet } from '@codemirror/view';
import { markdownSupport } from './language';
import { describe, expect, it, vi } from 'vitest';
import { buildDecorations, livePreview } from './extension';
import {
  BulletWidget,
  CheckboxWidget,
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

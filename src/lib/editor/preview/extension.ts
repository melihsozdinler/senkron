import { syntaxTree } from '@codemirror/language';
import { StateField, type EditorState, type Extension, type Range } from '@codemirror/state';
import { Decoration, EditorView, type DecorationSet } from '@codemirror/view';
import { computePreview, type PreviewItem } from './compute';
import { BulletWidget, CheckboxWidget, ImageWidget, RuleWidget } from './widgets';

export interface PreviewContext {
  /** Turns the target of `![alt](target)` into a loadable URL, or null. */
  resolveImage: (target: string) => string | null;
}

const hidden = Decoration.replace({});

function toDecoration(item: PreviewItem, context: PreviewContext): Range<Decoration> {
  switch (item.type) {
    case 'hide':
      return hidden.range(item.from, item.to);
    case 'line':
      return Decoration.line({ class: item.class }).range(item.pos);
    case 'mark':
      return Decoration.mark({ class: item.class }).range(item.from, item.to);
    case 'widget': {
      const spec = item.widget;
      const widget =
        spec.kind === 'image'
          ? new ImageWidget(context.resolveImage(spec.target), spec.alt)
          : spec.kind === 'checkbox'
            ? new CheckboxWidget(spec.checked)
            : spec.kind === 'bullet'
              ? new BulletWidget()
              : new RuleWidget();
      return item.from === item.to
        ? Decoration.widget({ widget, side: 1 }).range(item.to)
        : Decoration.replace({ widget }).range(item.from, item.to);
    }
  }
}

export function buildDecorations(state: EditorState, context: PreviewContext): DecorationSet {
  return Decoration.set(
    computePreview(state).map((item) => toDecoration(item, context)),
    true
  );
}

/** Renders Markdown in place while leaving the document text untouched. */
export function livePreview(context: PreviewContext): Extension {
  return StateField.define<DecorationSet>({
    create: (state) => buildDecorations(state, context),
    update(decorations, transaction) {
      const changed =
        transaction.docChanged ||
        transaction.selection !== undefined ||
        syntaxTree(transaction.startState) !== syntaxTree(transaction.state);
      return changed ? buildDecorations(transaction.state, context) : decorations;
    },
    provide: (field) => EditorView.decorations.from(field)
  });
}

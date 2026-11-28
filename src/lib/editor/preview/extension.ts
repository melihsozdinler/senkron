import { syntaxTree } from '@codemirror/language';
import { StateField, type EditorState, type Extension, type Range } from '@codemirror/state';
import { Decoration, EditorView, type DecorationSet, type WidgetType } from '@codemirror/view';
import { computePreview, type PreviewItem, type PreviewWidget } from './compute';
import {
  BulletWidget,
  CheckboxWidget,
  ImageWidget,
  MathWidget,
  MermaidWidget,
  RuleWidget,
  TableWidget
} from './widgets';

export interface PreviewContext {
  /** Turns the target of `![alt](target)` into a loadable URL, or null. */
  resolveImage: (target: string) => string | null;
}

const hidden = Decoration.replace({});

function toWidget(spec: PreviewWidget, context: PreviewContext): WidgetType {
  switch (spec.kind) {
    case 'image':
      return new ImageWidget(context.resolveImage(spec.target), spec.alt);
    case 'checkbox':
      return new CheckboxWidget(spec.checked);
    case 'bullet':
      return new BulletWidget();
    case 'rule':
      return new RuleWidget();
    case 'math':
      return new MathWidget(spec.tex, spec.display);
    case 'mermaid':
      return new MermaidWidget(spec.code);
    case 'table':
      return new TableWidget(spec.table);
  }
}

function toDecoration(item: PreviewItem, context: PreviewContext): Range<Decoration> {
  switch (item.type) {
    case 'hide':
      return hidden.range(item.from, item.to);
    case 'line':
      return Decoration.line({ class: item.class }).range(item.pos);
    case 'mark':
      return Decoration.mark({ class: item.class }).range(item.from, item.to);
    case 'widget': {
      const widget = toWidget(item.widget, context);
      return item.from === item.to
        ? Decoration.widget({ widget, side: 1 }).range(item.to)
        : Decoration.replace({ widget, block: item.block }).range(item.from, item.to);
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
